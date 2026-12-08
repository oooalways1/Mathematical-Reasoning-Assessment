import {db} from './_lib';
import {getEvaluation} from './_evaluations';
import {scoreEvaluation,evaluationFeedback,type EvaluationDefinition} from '@/lib/evaluations';
import {compatibleRegrade} from '@/lib/result-metrics';

export async function processRegrade(id:string){
 const database=db(),token=crypto.randomUUID(),now=new Date().toISOString();
 const claim=await database.prepare("UPDATE regrade_jobs SET lock_token=?,locked_until=?,updated_at=? WHERE id=? AND state IN ('pending','running') AND locked_until<? RETURNING *").bind(token,Date.now()+60000,now,id,Date.now()).first<{form_id:string;target_version:string;actor_id:string;cursor:string}>();
 if(!claim)return database.prepare('SELECT * FROM regrade_jobs WHERE id=?').bind(id).first();
 const form=await getEvaluation(claim.form_id);
 if(!form||form.version!==claim.target_version){await database.prepare("UPDATE regrade_jobs SET state='superseded',locked_until=0 WHERE id=? AND lock_token=?").bind(id,token).run();return {id,state:'superseded'};}
 try{
 const rows=await database.prepare('SELECT a.*,COALESCE((SELECT revision FROM grading_state WHERE assessment_id=a.id),1) AS grading_revision,e.definition FROM assessments a JOIN evaluation_revisions original ON original.version=a.key_version JOIN evaluation_revisions e ON e.version=COALESCE(a.graded_key_version,a.key_version) WHERE original.form_id=? AND a.id>? ORDER BY a.id LIMIT 2').bind(form.id,claim.cursor).all<{id:string;grading_revision:number;definition:string;answers:string;feedback:string|null;total_score:number;key_version:string;graded_key_version:string|null;submission_method:string}>();
 let skipped=0,cursor=claim.cursor;
 for(const row of rows.results){
  const before=JSON.parse(row.definition) as EvaluationDefinition;
  if(!compatibleRegrade(before,form)){skipped++;cursor=row.id;continue;}
  if(row.graded_key_version===form.version||row.key_version===form.version){cursor=row.id;continue;}
  await database.prepare('INSERT OR IGNORE INTO grading_state(assessment_id) VALUES(?)').bind(row.id).run();
  const old=await database.prepare('SELECT * FROM grading_reviews WHERE assessment_id=?').bind(row.id).all<{question_id:string;status:'correct'|'incorrect'|'review';reason:string}>();
  // Preserve individual teacher decisions for items whose answer criteria did not change.
  const criteria=(item:EvaluationDefinition['items'][number])=>JSON.stringify([item.answers,item.answerMode,item.orderMatters,item.multiple]);
  const same=new Set(form.items.filter(item=>criteria(item)===criteria(before.items.find(v=>v.id===item.id)!)).map(item=>item.id));
  const overrides=Object.fromEntries(old.results.filter(r=>same.has(r.question_id)&&r.reason!=='무응답').map(r=>[r.question_id,r.status]));
  const answers=JSON.parse(row.answers) as Record<string,string>,score=scoreEvaluation(form,answers,overrides);
  const feedback=evaluationFeedback(form,answers,{method:row.submission_method,seed:row.id}).map(item=>({...item,correct:score.correct[item.id],verdict:score.reviews[item.id].status}));
  const marker=crypto.randomUUID(),changedIds=form.items.filter(i=>!same.has(i.id)).map(i=>i.id);
  const tx=await database.batch([
   database.prepare('UPDATE grading_state SET revision=revision+1 WHERE assessment_id=? AND revision=? AND EXISTS(SELECT 1 FROM evaluation_forms WHERE id=? AND version=?)').bind(row.id,row.grading_revision,form.id,form.version),
   database.prepare('INSERT INTO regrade_history(id,job_id,assessment_id,before_version,after_version,before_score,after_score,before_feedback,before_reviews,actor_id,created_at) SELECT ?,?,?,?,?,?,?,?,?,?,? WHERE changes()=1').bind(marker,id,row.id,row.graded_key_version??row.key_version,form.version,row.total_score,score.totalScore,row.feedback,JSON.stringify(old.results),claim.actor_id,now),
   database.prepare('UPDATE assessments SET total_score=?,domains=?,feedback=?,graded_key_version=? WHERE id=? AND EXISTS(SELECT 1 FROM regrade_history WHERE id=?)').bind(score.totalScore,JSON.stringify(score.domains),JSON.stringify(feedback),form.version,row.id,marker),
   database.prepare("INSERT INTO grading_reviews(assessment_id,question_id,raw_answer,normalized_answer,status,reason,response_state) SELECT ?,json_extract(value,'$.id'),json_extract(value,'$.raw'),json_extract(value,'$.normalized'),CASE WHEN json_extract(value,'$.status')='unanswered' THEN 'incorrect' ELSE json_extract(value,'$.status') END,json_extract(value,'$.reason'),CASE WHEN json_extract(value,'$.status')='unanswered' THEN 'unanswered' ELSE 'answered' END FROM json_each(?) WHERE EXISTS(SELECT 1 FROM regrade_history WHERE id=?) ON CONFLICT(assessment_id,question_id) DO UPDATE SET status=excluded.status,reason=excluded.reason,normalized_answer=excluded.normalized_answer,response_state=excluded.response_state,revision=grading_reviews.revision+1").bind(row.id,JSON.stringify(form.items.map(item=>({id:item.id,raw:answers[item.id]??'',...score.reviews[item.id]}))),marker),
   database.prepare("UPDATE ai_feedback SET status='stale',teacher_content=NULL,revision=revision+1,updated_at=? WHERE assessment_id=? AND EXISTS(SELECT 1 FROM regrade_history WHERE id=?)").bind(now,row.id,marker),
   // Old teacher material is retained in audit_log before invalidation, never reused with a changed key.
   database.prepare("INSERT INTO audit_log(id,actor_id,action,target_id,details,created_at) SELECT ?,?,'regrade.materials',?,COALESCE(json_group_array(json_object('questionId',question_id,'practice',practice,'note',roadmap_note)),'[]'),? FROM learning_overrides WHERE assessment_id=? AND question_id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM regrade_history WHERE id=?)").bind(crypto.randomUUID(),claim.actor_id,row.id,now,row.id,JSON.stringify(changedIds),marker),
   database.prepare('DELETE FROM learning_overrides WHERE assessment_id=? AND question_id IN (SELECT value FROM json_each(?)) AND EXISTS(SELECT 1 FROM regrade_history WHERE id=?)').bind(row.id,JSON.stringify(changedIds),marker),
  ]);
  if(tx[0].meta.changes!==1)throw new Error('동시에 채점 기준이 변경됐습니다. 재채점을 다시 실행해 주세요.');
  cursor=row.id;
 }
 await database.prepare('UPDATE regrade_jobs SET state=?,cursor=?,processed=processed+?,changed=(SELECT COUNT(*) FROM regrade_history WHERE job_id=?),skipped=skipped+?,locked_until=0,updated_at=? WHERE id=? AND lock_token=?').bind(rows.results.length<2?'complete':'running',cursor,rows.results.length,id,skipped,now,id,token).run();
 return database.prepare('SELECT * FROM regrade_jobs WHERE id=?').bind(id).first();
 }catch(error){await database.prepare('UPDATE regrade_jobs SET locked_until=0 WHERE id=? AND lock_token=?').bind(id,token).run();throw error;}
}
