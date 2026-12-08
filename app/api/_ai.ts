import {env} from 'cloudflare:workers';
import {db} from './_lib';
import {ensureEvaluations} from './_evaluations';
import {AI_MODEL,AI_RESERVATION,RETRYABLE_AI_STATUSES,safeMath,validateGenerated,feedbackRequest,parseFeedbackResponse} from '@/lib/ai-feedback';
import type {EvaluationDefinition} from '@/lib/evaluations';
export async function generateFeedback(id:string){
 await ensureEvaluations();
 const prior=await db().prepare('SELECT status,content,teacher_content,revision FROM ai_feedback WHERE assessment_id=?').bind(id).first<{status:string;revision:number}>();
 if(prior&&!RETRYABLE_AI_STATUSES.includes(prior.status))return prior;
 if(prior&&env.AI_ENABLED!=='true')return prior;
 const row=await db().prepare('SELECT a.student_id,a.answers,a.total_score,a.domains,COALESCE(a.graded_key_version,a.key_version) AS key_version,e.form_id,e.grade,e.definition FROM assessments a JOIN evaluation_revisions e ON e.version=COALESCE(a.graded_key_version,a.key_version) WHERE a.id=?').bind(id).first<{student_id:string;answers:string;total_score:number;domains:string;key_version:string;form_id:string;grade:number;definition:string}>();if(!row)return null;
 const now=new Date().toISOString(),day=now.slice(0,10);
 let claimRevision=1;
 if(prior){const claimed=await db().prepare("UPDATE ai_feedback SET status='pending',content=NULL,teacher_content=NULL,model=?,revision=revision+1,updated_at=? WHERE assessment_id=? AND revision=? AND status=? RETURNING revision").bind(AI_MODEL,now,id,prior.revision,prior.status).first<{revision:number}>();if(!claimed)return {status:'pending'};claimRevision=claimed.revision;}
 else{const claimed=await db().prepare("INSERT OR IGNORE INTO ai_feedback(assessment_id,status,model,updated_at) VALUES(?,'pending',?,?)").bind(id,AI_MODEL,now).run();if(claimed.meta.changes!==1)return {status:'pending'};}
 const finish=async(status:string,content:string|null=null)=>{await db().prepare('UPDATE ai_feedback SET status=?,content=?,updated_at=? WHERE assessment_id=? AND status=\'pending\' AND revision=?').bind(status,content,new Date().toISOString(),id,claimRevision).run();return {status};};
 // Off until the account's Free plan and AI binding have been explicitly checked.
 if(env.AI_ENABLED!=='true'||env.AI_FREE_PLAN_CONFIRMED!=='true'||!env.AI)return finish('disabled');
 const reviews=await db().prepare('SELECT question_id,status FROM grading_reviews WHERE assessment_id=?').bind(id).all<{question_id:string;status:string}>();
 if(reviews.results.some(r=>r.status==='review'))return finish('grading-review');
 const form=JSON.parse(row.definition) as EvaluationDefinition,answers=JSON.parse(row.answers) as Record<string,string>;
 const wrong=form.items.filter(i=>reviews.results.find(r=>r.question_id===i.id)?.status==='incorrect'&&Boolean((answers[i.id]??'').trim()));
 if(!wrong.length)return finish('not-needed');
 if(wrong.length>20)return finish('too-many-items');
 const ids=new Map(wrong.map((item,index)=>['q'+(index+1),item.id]));
 const previous=await db().prepare("SELECT a.total_score FROM assessments a JOIN evaluation_revisions e ON e.version=COALESCE(a.graded_key_version,a.key_version) WHERE a.student_id=? AND e.form_id=? AND e.grade=? AND e.definition=? AND a.id<>? AND a.completed_at < (SELECT completed_at FROM assessments WHERE id=?) AND NOT EXISTS(SELECT 1 FROM grading_reviews g WHERE g.assessment_id=a.id AND g.status='review') ORDER BY a.completed_at DESC,a.id DESC LIMIT 1").bind(row.student_id,row.form_id,row.grade,row.definition,id,id).first<{total_score:number}>();
 const domains=Object.entries(form.items.reduce<Record<string,{total:number;correct:number;answered:number;unanswered:number}>>((all,item)=>{const group=all[item.domain]??={total:0,correct:0,answered:0,unanswered:0};group.total++;if((answers[item.id]??'').trim())group.answered++;else group.unanswered++;if(reviews.results.find(r=>r.question_id===item.id)?.status==='correct')group.correct++;return all;},{})).map(([name,value])=>({name,...value,accuracy:value.answered>=3?Math.round(value.correct/value.answered*100):null,evidenceLimited:value.answered<3}));
 const input={grade:form.grade,score:row.total_score,domains,previousComparableScore:previous?.total_score??null,growth:previous?row.total_score-previous.total_score:null,items:wrong.map((i,index)=>{const question=safeMath(i.topic);return {questionId:'q'+(index+1),domain:i.domain,question,given:safeMath(answers[i.id]??''),expected:i.answers.map(safeMath),evidenceLimited:question.startsWith('[')};})};
 const request=feedbackRequest(input,[...ids.keys()]);
 if(new TextEncoder().encode(request.messages[1].content).length>9000)return finish('input-limit');
 const reservation=AI_RESERVATION,requestId=crypto.randomUUID();
 const reserve=await db().prepare(`INSERT INTO ai_requests(id,assessment_id,student_id,day,status,reserved_neurons,created_at) SELECT ?,?,?,?,'reserved',?,? WHERE (SELECT COALESCE(SUM(reserved_neurons),0) FROM ai_requests WHERE day=?) + ? <=9000 AND (SELECT COUNT(*) FROM ai_requests WHERE student_id=? AND day=?)<3`).bind(requestId,id,row.student_id,day,reservation,now,day,reservation,row.student_id,day).run();
 if(reserve.meta.changes!==1)return finish('quota');
 try{
  const response=await env.AI.run(AI_MODEL,request);
  const content=validateGenerated(parseFeedbackResponse(response),[...ids.keys()]);content.items=content.items.map(i=>({...i,questionId:ids.get(i.questionId)!,...(input.items.find(item=>item.questionId===i.questionId)?.evidenceLimited?{explanation:'문제 지문이나 그림이 없어 틀린 이유를 확정할 수 없어요. 선생님과 문제의 조건을 확인해요.',hint:'원래 문제와 등록된 정답을 나란히 놓고 필요한 조건을 함께 찾아보세요.'}:{})}));
  await db().prepare("UPDATE ai_requests SET status='review' WHERE id=?").bind(requestId).run();return finish('review',JSON.stringify(content));
 }catch(error){const message=error instanceof Error?error.message:'';const reason=['invalid AI response','truncated AI response','invalid AI JSON','invalid AI schema'].includes(message)?message:'provider-error';console.error('AI feedback failed',{model:AI_MODEL,reason});await db().prepare("UPDATE ai_requests SET status='failed' WHERE id=?").bind(requestId).run();return finish('failed');}
}
