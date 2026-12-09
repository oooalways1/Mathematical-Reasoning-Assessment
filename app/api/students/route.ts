import {classroomKey} from '@/lib/teacher-scope';
import { createAccessCode, db, isTeacher, jsonError, privateJson, sameOrigin, studentSessionId } from "../_lib";
import { activeSchool, schoolAssignment, withSchools } from '../_schools';
import {administrator,canSchool,canStudent,requestedSchool,studentAccessFilter,assessmentAccessFilter,audit} from '../_tenancy';
import {activeStudentSql} from '../_student-trash';

export async function GET(request: Request) {
  const actor=await administrator(request);const teacher=Boolean(actor);
  const studentId = teacher ? null : await studentSessionId(request);
  if (!teacher && !studentId) return privateJson({ students: [], role: "guest" });
  try {
    const database = db();
    if (!teacher) {
      const student = await database.prepare(`SELECT s.id, s.name, s.grade, s.classroom, s.created_at AS createdAt,
        (SELECT a.total_score FROM assessments a WHERE a.student_id=s.id ORDER BY a.completed_at DESC LIMIT 1) AS latestScore,
        (SELECT COUNT(*) FROM assessments a WHERE a.student_id=s.id) AS assessmentCount
        FROM students s WHERE s.id=?`).bind(studentId).first<{id:string}>();
      return privateJson({ students: student ? await withSchools([student]) : [], role: student ? "student" : "guest" });
    }
    const filter=studentAccessFilter(actor!,requestedSchool(request,actor!));
    const scopeAssessment=assessmentAccessFilter(actor!,requestedSchool(request,actor!));
    const [studentRows, statsRow] = await Promise.all([
      database.prepare(`
      SELECT s.id, s.name, s.grade, s.classroom, s.access_code AS accessCode, s.created_at AS createdAt,
        (SELECT a.total_score FROM assessments a WHERE a.student_id=s.id AND ${scopeAssessment.sql} ORDER BY a.completed_at DESC LIMIT 1) AS latestScore,
        (SELECT COUNT(*) FROM assessments a WHERE a.student_id=s.id AND ${scopeAssessment.sql}) AS assessmentCount
      FROM students s WHERE ${filter.sql} ORDER BY s.name COLLATE NOCASE ASC
    `).bind(...scopeAssessment.values,...scopeAssessment.values,...filter.values).all<Record<string, unknown>>(),
      database.prepare(`SELECT COUNT(*) AS assessments, COALESCE(ROUND(AVG(a.total_score)),0) AS average FROM assessments a WHERE ${scopeAssessment.sql}`).bind(...scopeAssessment.values).first<{ assessments: number; average: number }>(),
    ]);
    return privateJson({ students: await withSchools(studentRows.results.map(row => ({...row,id:String(row.id)}))), role: "teacher", stats: { students: studentRows.results.length, assessments: statsRow?.assessments ?? 0, average: null, growth: 0 } });
  } catch (error) {
    if(error instanceof Error&&error.message==='FORBIDDEN')return jsonError('담당 학교만 조회할 수 있습니다.',403);
    console.error("Could not read students", error);
    return jsonError("학생 정보를 불러오지 못했습니다.", 503);
  }
}

export async function POST(request: Request) {
  if (!sameOrigin(request)) return jsonError("잘못된 요청입니다.", 403);
  const actor=await administrator(request);if(!actor)return jsonError('교사 인증이 필요합니다.',401);
  let body: { name?: unknown; grade?: unknown; classroom?: unknown; schoolId?: unknown };
  try { body = await request.json() as typeof body; } catch { return jsonError("학생 정보를 확인해 주세요."); }
  const name = typeof body.name === "string" ? body.name.trim().slice(0, 40) : "";
  const grade = Number(body.grade);
  const classroom = typeof body.classroom === "string" ? body.classroom.trim().slice(0, 30) : "";
  if (!name || !Number.isInteger(grade) || grade < 1 || grade > 3) return jsonError("이름과 1~3학년 정보를 입력해 주세요.");
  const id = crypto.randomUUID();
  const accessCode = createAccessCode();
  try {
    const school = await activeSchool(body.schoolId);
    if (!school) return jsonError('목록에서 가입 가능한 학교를 선택해 주세요.');
    if(!canSchool(actor,school.id)||(actor.role!=='super'&&actor.scopeMode==='class'&&!actor.classes?.some(c=>c.schoolId===school.id&&c.grade===grade&&c.classroom===classroomKey(classroom))))return jsonError('담당 학교만 등록할 수 있습니다.',403);
    await db().batch([
      db().prepare("INSERT INTO students (id, name, grade, classroom, access_code) VALUES (?, ?, ?, ?, ?)").bind(id, name, grade, classroom, accessCode),
      schoolAssignment(id,school.id),
    ]);
    await audit(actor,'student.create',id,school.id);return privateJson({ student: { id, name, grade, classroom, schoolId:school.id,schoolName:school.name,schoolRegion:school.region, accessCode, createdAt: new Date().toISOString(), latestScore: null, assessmentCount: 0 } }, { status: 201 });
  } catch (error) {
    console.error("Could not create student", error);
    return jsonError("학생을 등록하지 못했습니다.", 503);
  }
}

export async function PATCH(request: Request) {
  if (!sameOrigin(request)) return jsonError('잘못된 요청입니다.',403);
  const actor=await administrator(request);if(!actor)return jsonError('교사 인증이 필요합니다.',401);if(actor.role!=='super')return jsonError('학교 이동은 총괄 관리자만 가능합니다.',403);
  let body: {studentId?:unknown;schoolId?:unknown};
  try { body = await request.json(); } catch { return jsonError('학생과 학교를 확인해 주세요.'); }
  if (typeof body.studentId !== 'string') return jsonError('학생을 선택해 주세요.');
  try {
    const school = await activeSchool(body.schoolId);
    if (!school) return jsonError('가입 가능한 학교를 선택해 주세요.');
    const student = await db().prepare('SELECT id FROM students s WHERE s.id=? AND '+activeStudentSql('s')).bind(body.studentId).first();
    if (!student) return jsonError('학생을 찾지 못했습니다.',404);
    await schoolAssignment(body.studentId,school.id).run();
    return privateJson({ok:true});
  } catch { return jsonError('학교 배정을 저장하지 못했습니다.',503); }
}

export async function DELETE(request:Request){
 if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);
 const actor=await administrator(request);if(!actor)return jsonError('관리자 로그인이 필요합니다.',401);
 try{
  const body=await request.json() as {studentId?:unknown;confirmName?:unknown;reason?:unknown};
  if(typeof body.studentId!=='string'||typeof body.confirmName!=='string'||!body.confirmName.trim())return jsonError('삭제할 학생 이름을 정확히 입력해 주세요.');
  if(!await canStudent(actor,body.studentId))return jsonError('학생을 찾지 못했습니다.',404);
  const scope=studentAccessFilter(actor,requestedSchool(request,actor)),database=db(),operation=crypto.randomUUID(),now=Date.now(),at=new Date(now).toISOString(),reason=typeof body.reason==='string'?body.reason.trim().slice(0,200):'';
  const result=await database.batch([
   database.prepare('INSERT OR IGNORE INTO student_trash(student_id,operation_id,deleted_at,actor_id,reason) SELECT s.id,?,?,?,? FROM students s WHERE s.id=? AND s.name=? AND '+scope.sql).bind(operation,at,actor.id,reason,body.studentId,body.confirmName.trim(),...scope.values),
   database.prepare("INSERT INTO admin_attempts(bucket,attempts,expires_at) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM student_trash WHERE operation_id=?) ON CONFLICT(bucket) DO UPDATE SET attempts=MAX(admin_attempts.attempts,excluded.attempts),expires_at=MAX(admin_attempts.expires_at,excluded.expires_at)").bind('student-revocation:'+body.studentId,now,now+7200000,operation),
   database.prepare("INSERT INTO audit_log(id,actor_id,action,school_id,target_id,details,created_at) SELECT ?,?,'student.delete-soft',(SELECT school_id FROM student_schools WHERE student_id=student_trash.student_id),student_id,?,? FROM student_trash WHERE operation_id=?").bind(crypto.randomUUID(),actor.id,JSON.stringify({reason}),at,operation),
  ]);
  if(result[0].meta.changes!==1)return jsonError('학생 이름이나 관리 범위가 달라졌습니다. 목록을 새로고침해 주세요.',409);
  return privateJson({ok:true,message:'학생을 삭제했습니다. 삭제한 학생 목록에서 복구할 수 있습니다.'});
 }catch(error){if(error instanceof Error&&error.message==='FORBIDDEN')return jsonError('담당 학교만 관리할 수 있습니다.',403);return jsonError('학생을 삭제하지 못했습니다. 다시 시도해 주세요.',503);}
}
