import {db,jsonError,privateJson,sameOrigin} from '../../_lib';
import {administrator,canManageSchool} from '../../_tenancy';
import {getEvaluation} from '../../_evaluations';
import {processRegrade} from '../../_regrade';
export async function POST(request:Request){
 if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);const actor=await administrator(request);if(!actor)return jsonError('인증이 필요합니다.',401);
 try{const b=await request.json() as {jobId?:string};const job=await db().prepare('SELECT form_id FROM regrade_jobs WHERE id=?').bind(String(b.jobId??'')).first<{form_id:string}>();const form=job?await getEvaluation(job.form_id):null;if(!form||!canManageSchool(actor,form.schoolId??null))return jsonError('기록을 찾지 못했습니다.',404);return privateJson({job:await processRegrade(String(b.jobId))});}catch{return jsonError('재채점을 완료하지 못했습니다. 정답 설정에서 다시 실행해 주세요.',503);}
}
