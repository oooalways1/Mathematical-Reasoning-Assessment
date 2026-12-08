import {db,jsonError,privateJson} from '../_lib';
import {evidenceAccess} from '../assessment-files/route';
export async function GET(request:Request){
 const id=new URL(request.url).searchParams.get('assessmentId')??'';if(!await evidenceAccess(request,id))return jsonError('기록을 찾지 못했습니다.',404);
 const evidence=await db().prepare('SELECT * FROM response_evidence WHERE assessment_id=?').bind(id).first<{initial_answers:string|null;final_answers:string;edits:string;source_files:string;reviewed:string;audit_complete:number;submitted_at:string}>();
 const assessment=await db().prepare('SELECT answers,submission_method,completed_at FROM assessments WHERE id=?').bind(id).first<{answers:string;submission_method:string;completed_at:string}>();
 const history=await db().prepare('SELECT before_version,after_version,before_score,after_score,created_at FROM regrade_history WHERE assessment_id=? ORDER BY created_at DESC').bind(id).all();
 return privateJson({answers:assessment?JSON.parse(assessment.answers):{},submissionMethod:assessment?.submission_method,submittedAt:assessment?.completed_at,evidence:evidence?{...evidence,initialAnswers:evidence.initial_answers?JSON.parse(evidence.initial_answers):null,finalAnswers:JSON.parse(evidence.final_answers),edits:JSON.parse(evidence.edits),files:JSON.parse(evidence.source_files),reviewed:JSON.parse(evidence.reviewed)}:null,regrades:history.results});
}
