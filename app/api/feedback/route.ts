import {db,jsonError,privateJson,sameOrigin,studentSessionId} from '../_lib';
import {administrator,canAssessment} from '../_tenancy';
import {readLearning} from '../learning/data';
import {preparedFeedback} from '@/lib/prepared-feedback';
import {sameEvaluationCriteria} from '@/lib/evaluation-comparison';
async function respond(request:Request,id:unknown){
 if(typeof id!=='string'||!id||id.length>100)return jsonError('진단을 선택해 주세요.');
 const actor=await administrator(request),student=await studentSessionId(request);
 const row=await db().prepare('SELECT student_id FROM assessments WHERE id=?').bind(id).first<{student_id:string}>();
 if(!row||(actor?!await canAssessment(actor,id):student!==row.student_id))return jsonError('기록을 찾지 못했습니다.',404);
 try{const {results}=await readLearning(row.student_id,Boolean(actor),actor??undefined),result=results.find(r=>r.id===id);if(!result)return jsonError('기록을 찾지 못했습니다.',404);const previous=results.find(r=>r.completedAt<result.completedAt&&sameEvaluationCriteria(r,result));return privateJson({status:'ready',source:'prepared',content:preparedFeedback(result,previous)});}catch{return jsonError('저장된 학습 안내를 불러오지 못했습니다. 다시 눌러 주세요.',503);}
}
export function GET(request:Request){return respond(request,new URL(request.url).searchParams.get('assessmentId'));}
export async function POST(request:Request){if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);try{const body=await request.json() as {assessmentId?:unknown};return respond(request,body.assessmentId);}catch{return jsonError('진단을 선택해 주세요.');}}
export function PATCH(){return jsonError('저장된 자료로 즉시 제공하는 피드백은 교사 승인이 필요하지 않습니다.',410);}
