import {criteriaFingerprint} from '../../_comparison';
import {responseMetrics} from '@/lib/result-metrics';
import { db, isTeacher, jsonError, privateJson } from "../../_lib";
import { withSchools } from '../../_schools';
import {ensureEvaluations} from '../../_evaluations';
import {administrator,requestedSchool,studentAccessFilter,assessmentAccessFilter} from '../../_tenancy';

export async function GET(request: Request) {
  const admin=await administrator(request);if(!admin)return jsonError('교사 인증이 필요합니다.',401);
  try {
    await ensureEvaluations();
    const selected=requestedSchool(request,admin),sf=studentAccessFilter(admin,selected),af=assessmentAccessFilter(admin,selected);
    const database = db();
    const [studentRows, assessmentRows, statsRow] = await Promise.all([
      database.prepare(`SELECT s.id, s.name, s.grade, s.classroom, s.access_code AS accessCode, s.created_at AS createdAt,
        (SELECT a.total_score FROM assessments a WHERE a.student_id=s.id AND ${af.sql} ORDER BY a.completed_at DESC LIMIT 1) AS latestScore,
        (SELECT COUNT(*) FROM assessments a WHERE a.student_id=s.id AND ${af.sql}) AS assessmentCount FROM students s WHERE ${sf.sql} ORDER BY s.name COLLATE NOCASE ASC`).bind(...af.values,...af.values,...sf.values).all<Record<string, unknown>>(),
      database.prepare(`SELECT a.id, a.student_id AS studentId, a.total_score AS totalScore, a.max_score AS maxScore, a.domains, a.completed_at AS completedAt,a.grade,a.feedback,e.definition AS criteriaDefinition,COALESCE(a.graded_key_version,a.key_version) AS keyVersion,e.form_id AS evaluationId,e.title AS evaluationTitle,e.code AS evaluationCode,f.school_id AS evaluationSchoolId FROM assessments a LEFT JOIN evaluation_revisions e ON e.version=COALESCE(a.graded_key_version,a.key_version) LEFT JOIN evaluation_forms f ON f.id=e.form_id WHERE ${af.sql} ORDER BY a.completed_at DESC`).bind(...af.values).all<Record<string, unknown>>(),
      database.prepare(`SELECT COUNT(*) AS assessmentCount, COALESCE(ROUND(AVG(total_score)),0) AS average FROM assessments a WHERE ${af.sql}`).bind(...af.values).first<{ assessmentCount: number; average: number }>(),
    ]);
    const assessments=await Promise.all(assessmentRows.results.map(async row=>{const {criteriaDefinition,feedback,...publicRow}=row;const fingerprint=await criteriaFingerprint(typeof criteriaDefinition==='string'?criteriaDefinition:undefined);const metrics=typeof feedback==='string'?responseMetrics(JSON.parse(feedback)):null;return {...publicRow,comparisonGroup:row.evaluationId&&fingerprint?`${row.evaluationId}:${row.grade}:${fingerprint}`:null,itemResults:typeof feedback==="string"?JSON.parse(feedback).map((i:{id:string;number:number;topic:string;correct:boolean;blank:boolean;verdict?:string})=>({id:i.id,number:i.number,topic:i.topic,correct:i.correct,blank:i.blank,pending:i.verdict==="review"})):[],domains:metrics?.reportedDomains??{},...(metrics??{})};}));
    const students = await withSchools(studentRows.results.map(row => ({...row,id:String(row.id)})));
    return privateJson({ students, assessments, stats: { students: studentRows.results.length, assessments: statsRow?.assessmentCount ?? 0, average: null, growth:0 } });
  } catch (error) {
    if(error instanceof Error&&error.message==='FORBIDDEN')return jsonError('담당 학교만 조회할 수 있습니다.',403);
    console.error("Could not read admin overview", error);
    return jsonError("관리 데이터를 불러오지 못했습니다.", 503);
  }
}
