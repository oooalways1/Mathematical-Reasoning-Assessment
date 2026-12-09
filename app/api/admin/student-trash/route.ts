import {db,jsonError,privateJson,sameOrigin} from '../../_lib';
import {administrator,canStudent,requestedSchool,studentAccessFilter} from '../../_tenancy';
import {withSchools} from '../../_schools';
export async function GET(request:Request){
 const actor=await administrator(request);if(!actor)return jsonError('관리자 로그인이 필요합니다.',401);
 try{const scope=studentAccessFilter(actor,requestedSchool(request,actor),'s',true);const rows=await db().prepare('SELECT s.id,s.name,s.grade,s.classroom,s.created_at AS createdAt,t.operation_id AS deletionId,t.deleted_at AS deletedAt,t.reason FROM students s JOIN student_trash t ON t.student_id=s.id WHERE '+scope.sql+' ORDER BY t.deleted_at DESC,s.id').bind(...scope.values).all<{id:string}>();return privateJson({students:await withSchools(rows.results)});}catch(error){if(error instanceof Error&&error.message==='FORBIDDEN')return jsonError('담당 학교만 관리할 수 있습니다.',403);return jsonError('삭제한 학생 목록을 불러오지 못했습니다.',503);}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);
 const actor=await administrator(request);if(!actor)return jsonError('관리자 로그인이 필요합니다.',401);
 try{
  const body=await request.json() as {studentId?:unknown;deletionId?:unknown};
  if(typeof body.studentId!=='string'||typeof body.deletionId!=='string')return jsonError('복구할 학생을 선택해 주세요.');
  if(!await canStudent(actor,body.studentId,true))return jsonError('학생을 찾지 못했습니다.',404);
  const scope=studentAccessFilter(actor,requestedSchool(request,actor),'s',true),database=db(),now=new Date().toISOString();
  const result=await database.batch([
   database.prepare("INSERT INTO audit_log(id,actor_id,action,school_id,target_id,details,created_at) SELECT ?,?,'student.restore',(SELECT school_id FROM student_schools WHERE student_id=s.id),s.id,'{}',? FROM students s JOIN student_trash t ON t.student_id=s.id WHERE s.id=? AND t.operation_id=? AND "+scope.sql).bind(crypto.randomUUID(),actor.id,now,body.studentId,body.deletionId,...scope.values),
   database.prepare('DELETE FROM student_trash WHERE operation_id=? AND student_id IN (SELECT s.id FROM students s WHERE s.id=? AND '+scope.sql+')').bind(body.deletionId,body.studentId,...scope.values),
  ]);
  if(result[1].meta.changes!==1)return jsonError('이미 복구됐거나 삭제 상태가 달라졌습니다. 목록을 새로고침해 주세요.',409);
  return privateJson({ok:true,message:'학생과 누적 기록을 복구했습니다. 학생은 다시 로그인할 수 있습니다.'});
 }catch(error){if(error instanceof Error&&error.message==='FORBIDDEN')return jsonError('담당 학교만 관리할 수 있습니다.',403);return jsonError('학생을 복구하지 못했습니다.',503);}
}
