import assert from 'node:assert/strict';
import {DatabaseSync} from 'node:sqlite';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
const sql=new DatabaseSync(':memory:');sql.exec('PRAGMA foreign_keys=ON');
const journal=JSON.parse(readFileSync('drizzle/meta/_journal.json','utf8'));
for(const row of journal.entries)sql.exec(readFileSync('drizzle/'+row.tag+'.sql','utf8'));
function prepare(query,values=[]){return {query,values,bind(...v){return prepare(query,v);},async first(){return sql.prepare(query).get(...values)??null;},async all(){return {results:sql.prepare(query).all(...values)};},async run(){return {meta:{changes:Number(sql.prepare(query).run(...values).changes)}};}};}
globalThis.evaluationTestEnv={DB:{prepare,async batch(items){sql.exec('BEGIN');try{const rows=[];for(const item of items)rows.push(await item.run());sql.exec('COMMIT');return rows;}catch(e){sql.exec('ROLLBACK');throw e;}}},SESSION_SECRET:'evaluation-fixture-key',TEACHER_PASSWORD:'fixture-teacher'};
const bundle=await build({stdin:{contents:`export * as overall from './lib/overall-feedback';export * as prepared from './lib/prepared-feedback';export * as feedback from './app/api/feedback/route';export * as metrics from './lib/result-metrics';export * as regrade from './app/api/admin/regrade/route';export * as files from './app/api/assessment-files/route';export * as evidence from './app/api/assessment-evidence/route';export * as overview from './app/api/admin/overview/route';export * as sessions from './app/api/admin/session/route';export * as admin from './app/api/admin/evaluations/route';export * as status from './app/api/diagnosis/status/route';export * as diagnosis from './app/api/diagnosis/route';export * as learning from './app/api/learning/route';export * as auth from './app/api/_lib';export * as models from './lib/evaluations';export * as data from './app/api/learning/data';export * as forms from './app/api/_evaluations';export * as scan from './lib/scan-answers';export * as examples from './lib/evaluation-examples';`,resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',external:['pdfjs-dist','tesseract.js'],plugins:[{name:'test-env',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const env=globalThis.evaluationTestEnv;export function waitUntil(){}'}));}}]});
// Scan imports stay lazy. None of the tests use OCR or make external requests.
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
globalThis.fetch=()=>{throw new Error('Unexpected network access');};
const old=api.models.templateEvaluation(2);for(const item of old.items)item.answers=[item.type==='choice'?'1':'5'];
sql.prepare('INSERT INTO diagnosis_keys (grade,answers,version,updated_at) VALUES (?,?,?,?)').run(2,JSON.stringify(Object.fromEntries(old.items.map(i=>[i.id,i.answers]))),'legacy-key-version','2026-10-15T01:00:00Z');
for(const [id,grade]of [['student-a',1],['student-b',2]])sql.prepare('INSERT INTO students (id,name,grade,classroom) VALUES (?,?,?,?)').run(id,'검증 학생',grade,'1');
const teacher=await api.auth.createTeacherSession('fixture-teacher'),student=await api.auth.createStudentSession('student-a');
const origin='https://evaluations.test';
function request(path,method='GET',body,role='teacher',site=origin){return new Request(origin+path,{method,headers:{Origin:site,'Content-Type':'application/json',...(role==='teacher'?{Cookie:'teacher_session='+teacher}:role==='student'?{Cookie:'student_session='+student}:{})},...(body?{body:JSON.stringify(body)}:{})});}
const detail=async r=>{const d=await r.json();assert.ok(r.ok,JSON.stringify(d));return d;};
assert.equal((await api.admin.GET(request('/api/admin/evaluations','GET',null,'guest'))).status,401);
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',{},'student'))).status,401);
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',{},'teacher','https://other.test'))).status,403);
const seeded=(await detail(await api.admin.GET(request('/api/admin/evaluations')))).evaluations;assert.equal(seeded.length,3);assert.equal(seeded.find(f=>f.grade===2).version,'legacy-key-version');assert.equal(seeded.find(f=>f.grade===2).status,'active');assert.equal(seeded.find(f=>f.grade===1).status,'draft');
const bothSessions=new Request(origin+'/api/diagnosis/status?formId=legacy-g2',{headers:{Cookie:'teacher_session='+teacher+'; student_session='+student}});assert.equal((await detail(await api.status.GET(bothSessions))).evaluations[0].grade,2);
const definition={title:'1차 진단',code:'A형',grade:1,items:[{id:'q1',number:1,topic:'수의 합',domain:'수와 연산',type:'short',choiceCount:4,answers:['2'],guidance:'수를 차례로 세어 보세요.'},{id:'q2',number:2,topic:'다섯 번째 보기',domain:'도형과 측정',type:'choice',choiceCount:5,answers:['5'],guidance:''}]};
const publish=(def)=>({definition:def,status:'active',confirmed:true});
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',{...publish(definition),confirmed:false}))).status,400);
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',publish({...definition,items:[{...definition.items[0],answers:[]}]})))).status,400);
const A=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish(definition))))).evaluation;
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',publish(definition)))).status,409);
const B=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish({...definition,title:'2차 진단',code:'B형',items:definition.items.map(i=>({...i,answers:[i.id==='q1'?'9':'2']}))}))))).evaluation;
let publicData=await detail(await api.status.GET(request('/api/diagnosis/status','GET',null,'student')));assert.equal(publicData.evaluations.length,2);assert.ok(publicData.evaluations.every(f=>f.grade===1));
for(const forbidden of ['answers','accepted','guidance','practice','standardId'])assert.ok(!JSON.stringify(publicData).includes('"'+forbidden+'"'));
const submit=(form,answers={q1:'2',q2:'⑤'})=>api.diagnosis.POST(request('/api/diagnosis','POST',{formId:form.id,keyVersion:form.version,method:'manual',answers},'student'));
const resultA=await detail(await submit(A));assert.equal(resultA.result.totalScore,100);assert.equal(resultA.result.evaluationCode,'A형');
const resultB=await detail(await submit(B));assert.equal(resultB.result.totalScore,0);
assert.equal((await submit({...B,version:A.version})).status,409);
const grade2=seeded.find(f=>f.grade===2);assert.equal((await submit(grade2)).status,409);
assert.equal((await api.diagnosis.POST(request('/api/diagnosis','POST',{keyVersion:A.version,method:'manual',answers:{q1:'2',q2:'5'}},'student'))).status,409);
// Editing A creates a new immutable revision; the previously graded A remains unchanged.
const changed={...definition,title:'수정한 A형',items:definition.items.map(i=>({...i,answers:[i.id==='q1'?'9':'2']}))};
const editResponse=await detail(await api.admin.PUT(request('/api/admin/evaluations','PUT',{...publish(changed),id:A.id,expectedVersion:A.version})));const edited=editResponse.evaluation;
const job=await detail(await api.regrade.POST(request('/api/admin/regrade','POST',{jobId:editResponse.jobId})));assert.equal(job.job.state,'complete');assert.equal(job.job.changed,1);assert.equal(sql.prepare('SELECT COUNT(*) n FROM regrade_history').get().n,1);await detail(await api.regrade.POST(request('/api/admin/regrade','POST',{jobId:editResponse.jobId})));assert.equal(sql.prepare('SELECT COUNT(*) n FROM regrade_history').get().n,1);
assert.notEqual(edited.version,A.version);assert.equal((await submit(A)).status,409);assert.equal((await api.admin.PUT(request('/api/admin/evaluations','PUT',{...publish(changed),id:A.id,expectedVersion:A.version}))).status,409);
const history=await api.data.readLearning('student-a',false);assert.equal(history.results.find(r=>r.id===resultA.result.id).totalScore,0);assert.equal(history.results.find(r=>r.id===resultA.result.id).evaluationTitle,'수정한 A형');assert.equal(history.results.find(r=>r.id===resultB.result.id).evaluationCode,'B형');
assert.equal(history.results.find(r=>r.id===resultB.result.id).feedback[0].custom,true);assert.equal(history.results.find(r=>r.id===resultB.result.id).feedback[0].skill,undefined);
assert.equal((await api.learning.POST(request('/api/learning','POST',{assessmentId:resultB.result.id,questionId:'q1',answer:'2'},'student'))).status,409);
// Custom practice keeps its own answer/hint/explanation and must not expose answers before an attempt.
const C=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish({...definition,code:'C형',items:[{...definition.items[0],practice:{prompt:'3+3은?',accepted:['6'],hint:'3을 두 번 더해요.',explanation:'3+3=6',version:1}}]}))))).evaluation;
const resultC=await detail(await submit(C,{q1:'1'}));
const before=(await api.data.readLearning('student-a',false)).results.find(r=>r.id===resultC.result.id);assert.deepEqual(before.feedback[0].practice.accepted,[]);
const practiced=await detail(await api.learning.POST(request('/api/learning','POST',{assessmentId:resultC.result.id,questionId:'q1',answer:'6'},'student')));assert.equal(practiced.results.find(r=>r.id===resultC.result.id).progress[0].correct,true);
const archived=(await detail(await api.admin.PUT(request('/api/admin/evaluations','PUT',{definition:edited,id:edited.id,expectedVersion:edited.version,status:'archived'})))).evaluation;assert.equal((await submit(archived)).status,409);
publicData=await detail(await api.status.GET(request('/api/diagnosis/status','GET',null,'student')));assert.ok(!publicData.evaluations.some(f=>f.id===A.id));assert.ok((await api.data.readLearning('student-a',true)).results.some(r=>r.id===resultA.result.id));
// Dynamic scan parser follows the selected form's item IDs and supports 5 choices.
assert.deepEqual(api.scan.parseNumberedAnswers('1: 2\n2: ⑤',1,A.items).answers,{q1:'2',q2:'5'});
assert.equal(Object.keys(api.scan.parseNumberedAnswers('1: 2\n1: 3',1,A.items).answers).length,0);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM evaluation_revisions WHERE form_id=?').get(A.id).n,3);
sql.exec(readFileSync('drizzle/0008_evaluation_versions.sql','utf8'));assert.equal(sql.prepare('SELECT COUNT(*) n FROM assessments').get().n,3);

// Deletion is recoverable, removes student access, and never rewrites historical grading.
assert.equal((await api.admin.DELETE(request('/api/admin/evaluations','DELETE',{id:B.id,expectedVersion:B.version},'student'))).status,401);
assert.equal((await api.admin.DELETE(request('/api/admin/evaluations','DELETE',{id:B.id,expectedVersion:'old-version'}))).status,409);
await detail(await api.admin.DELETE(request('/api/admin/evaluations','DELETE',{id:B.id,expectedVersion:B.version})));
assert.equal((await api.forms.getEvaluation(B.id)).trashed,true);
assert.equal((await submit(B)).status,409);
assert.ok(!(await detail(await api.status.GET(request('/api/diagnosis/status','GET',null,'student')))).evaluations.some(f=>f.id===B.id));
assert.equal((await api.data.readLearning('student-a',false)).results.find(r=>r.id===resultB.result.id).totalScore,0);
assert.ok((await detail(await api.admin.GET(request('/api/admin/evaluations')))).evaluations.find(f=>f.id===B.id).trashed);
assert.equal((await api.admin.PUT(request('/api/admin/evaluations','PUT',{...publish(B),id:B.id,expectedVersion:B.version}))).status,409);
await detail(await api.admin.PATCH(request('/api/admin/evaluations','PATCH',{id:B.id,expectedVersion:B.version})));
const restored=await api.forms.getEvaluation(B.id);assert.equal(restored.trashed,false);assert.equal(restored.status,'draft');assert.notEqual(restored.version,B.version);
assert.equal((await submit(B)).status,409);
// Matching keys are bijections, order-independent, and cannot reveal their mapping in the public form.
const matching={...definition,title:'연결형 검증',code:'연결 연습',items:[{...definition.items[0],type:'matching',leftOptions:['1+1','2+2','3+3'],rightOptions:['6','2','4'],answers:['1-나,2-다,3-가']}]};
const matched=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish(matching))))).evaluation;
assert.equal((await detail(await submit(matched,{q1:'3-가,1-나,2-다'}))).result.totalScore,100);
assert.equal((await detail(await submit(matched,{q1:'1-나,2-나,3-가'}))).result.totalScore,0);
assert.equal((await detail(await submit(matched,{q1:'1-나'}))).result.totalScore,0);
assert.equal((await api.admin.POST(request('/api/admin/evaluations','POST',publish({...matching,code:'잘못된 연결',items:[{...matching.items[0],answers:['1-나,2-나,3-가']}]})))).status,400);
const matchingPublic=(await detail(await api.status.GET(request('/api/diagnosis/status','GET',null,'student')))).evaluations.find(f=>f.id===matched.id);
assert.deepEqual(matchingPublic.items[0].leftOptions,['1+1','2+2','3+3']);assert.ok(!JSON.stringify(matchingPublic).includes('1-나'));
assert.equal(api.scan.parseNumberedAnswers('1: 3-가,1-나,2-다',1,matched.items).answers.q1,'1-나,2-다,3-가');
// Check examples against independent arithmetic and ensure known test items are never guessed.
for(const grade of [1,2,3])for(const type of ['short','choice','matching'])for(let i=0;i<10;i++){
  const base={id:'sample',number:1,topic:'',domain:'수와 연산',type,choiceCount:i%2?2:5,answers:[],guidance:''};
  const item=api.examples.exampleItem(grade,base,i);api.models.validateEvaluation({title:'예시',code:'예시',grade,items:[item]},true);
  if(type==='matching'){const connections=new Map(item.answers[0].split(',').map(s=>s.split('-')));for(let n=0;n<item.leftOptions.length;n++){const [a,b]=item.leftOptions[n].split('+').map(Number);const right=api.models.MATCH_LABELS.indexOf(connections.get(String(n+1)));assert.equal(Number(item.rightOptions[right]),a+b);}}
  else{const [,a,b]=item.topic.match(/(\d+)\+(\d+)/);const expected=Number(a)+Number(b);if(type==='short')assert.equal(Number(item.answers[0]),expected);else{const number=Number(item.answers[0]);const found=item.topic.match(new RegExp(number+'\\) (-?\\d+)'));assert.equal(Number(found[1]),expected);}}
  const [,p,q]=item.practice.prompt.match(/(\d+)\+(\d+)/);assert.equal(Number(item.practice.accepted[0]),Number(p)+Number(q));
}
const known={...definition.items[0],answers:[]},blank={...known,id:'blank',number:2,topic:'',guidance:'',standardId:undefined};
const fill=api.examples.fillBlankExamples({title:'',code:'',grade:1,items:[known,blank]});assert.equal(fill.filled,1);assert.deepEqual(fill.definition.items[0],known);assert.equal(fill.definition.items[1].example,true);assert.ok(fill.definition.title&&fill.definition.code);
sql.exec(readFileSync('drizzle/0009_evaluation_trash.sql','utf8'));

console.log('PASS old regressions + regrade: evaluation versions, recoverable deletion and restoration, preserved history, matching grading and privacy, dynamic scan parsing, independently checked examples, non-destructive blank filling');

// Explicit unanswered state, small domains, OCR trail, originals and privacy.
const evidenceForm=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish({...definition,code:'evidence',items:[...definition.items,{...definition.items[0],id:'q3',number:3}]}))))).evaluation;
const scanAnswers={q1:'2',q2:'',q3:'8'};
const scanSubmit=await detail(await api.diagnosis.POST(request('/api/diagnosis','POST',{formId:evidenceForm.id,keyVersion:evidenceForm.version,method:'scan',answers:scanAnswers,evidence:{initialAnswers:{q1:'7',q2:'',q3:'8'},edits:[{id:'q1',before:'7',after:'2',at:'2026-12-08T01:00:00Z'}],text:'1:7\n3:8',files:[{name:'test.pdf',size:100,type:'application/pdf'}],reviewed:{q1:{value:'2',blank:false},q2:{value:'',blank:true},q3:{value:'8',blank:false}}}},'student')));
const scanId=scanSubmit.result.id;
assert.equal(scanSubmit.result.unanswered,1);assert.equal(scanSubmit.result.incorrect,1);assert.equal(scanSubmit.result.correct,1);assert.deepEqual(scanSubmit.result.domains,{'수와 연산':50,'도형과 측정':0});
assert.equal(sql.prepare('SELECT response_state FROM grading_reviews WHERE assessment_id=? AND question_id=?').get(scanId,'q2').response_state,'unanswered');
const studentView=(await api.data.readLearning('student-a',false)).results.find(r=>r.id===scanId);assert.equal(studentView.feedback.find(i=>i.id==='q2').verdict,'unanswered');assert.equal(studentView.unanswered,1);
const audit=await detail(await api.evidence.GET(request('/api/assessment-evidence?assessmentId='+scanId,'GET',null,'student')));assert.equal(audit.evidence.edits.length,1);assert.equal(audit.evidence.finalAnswers.q1,'2');
assert.equal((await api.evidence.GET(request('/api/assessment-evidence?assessmentId='+scanId,'GET',null,'guest'))).status,404);
const bytes=new TextEncoder().encode('%PDF-1.4\nfixture original bytes');const upload=new FormData();upload.append('files',new File([bytes],'original.pdf',{type:'application/pdf'}));
const uploadRequest=()=>new Request(origin+'/api/assessment-files?assessmentId='+scanId,{method:'POST',headers:{Origin:origin,Cookie:'student_session='+student},body:upload});
await detail(await api.files.POST(uploadRequest()));const originals=await detail(await api.files.GET(request('/api/assessment-files?assessmentId='+scanId,'GET',null,'student')));assert.equal(originals.files.length,1);
const fileUrl='/api/assessment-files?assessmentId='+scanId+'&fileId='+originals.files[0].id;
assert.deepEqual(new Uint8Array(await (await api.files.GET(request(fileUrl,'GET',null,'student'))).arrayBuffer()),bytes);
assert.equal((await api.files.GET(request(fileUrl,'GET',null,'guest'))).status,404);
const another=await api.auth.createStudentSession('student-b');const foreign=new Request(origin+fileUrl,{headers:{Cookie:'student_session='+another}});assert.equal((await api.files.GET(foreign)).status,404);
sql.prepare('UPDATE original_storage_usage SET used_bytes=209715200 WHERE id=1').run();assert.equal((await api.files.POST(uploadRequest())).status,413);assert.equal(sql.prepare('SELECT COUNT(*) n FROM original_uploads').get().n,1);
const sessionResponse=await api.sessions.POST(request('/api/admin/session','POST',{password:'fixture-teacher'}));assert.equal(sessionResponse.status,200);assert.ok(sessionResponse.headers.getSetCookie().some(s=>s.includes('student_session=;')&&s.includes('Max-Age=0')));
const overview=await detail(await api.overview.GET(request('/api/admin/overview')));assert.equal(overview.stats.average,null);assert.ok(overview.assessments.every(r=>r.comparisonGroup));assert.notEqual(overview.assessments.find(r=>r.id===resultA.result.id).comparisonGroup,overview.assessments.find(r=>r.id===resultB.result.id).comparisonGroup);
// Reject a forged/missing edit chain instead of claiming it is complete.
assert.equal((await api.diagnosis.POST(request('/api/diagnosis','POST',{formId:evidenceForm.id,keyVersion:evidenceForm.version,method:'scan',answers:scanAnswers,evidence:{initialAnswers:{q1:'7'},edits:[],reviewed:{}}},'student'))).status,400);
console.log('PASS: regrade history/idempotency, isolated forms, unanswered persistence, small-domain percentages, OCR edits, exact-byte archive, owner/teacher access, guest/other-student denial, quota atomicity, role cookies, cohort statistics');

// Q20 response scope confirmed by the teacher: only the two rule-description blanks.
const q20={...definition.items[0],id:'q20',number:20,answers:['3, 3']};
assert.equal(api.models.scoreEvaluation({...definition,items:[q20]},{q20:'4, 9, 20, 15, 3, 3'}).totalScore,0);
assert.equal(api.models.scoreEvaluation({...definition,items:[q20]},{q20:'3, 3'}).totalScore,100);
assert.equal(api.models.scoreEvaluation({...definition,items:[q20]},{q20:''}).reviews.q20.status,'unanswered');

// A different question body must never silently regrade old submissions.
const modified={...evidenceForm,items:evidenceForm.items.map((i,n)=>n?i:{...i,topic:'전혀 다른 문항'})};
const incompatible=await detail(await api.admin.PUT(request('/api/admin/evaluations','PUT',{...publish(modified),id:evidenceForm.id,expectedVersion:evidenceForm.version})));
const skipped=await detail(await api.regrade.POST(request('/api/admin/regrade','POST',{jobId:incompatible.jobId})));assert.equal(skipped.job.skipped,1);assert.equal(skipped.job.changed,0);
assert.equal(sql.prepare('SELECT graded_key_version FROM assessments WHERE id=?').get(scanId).graded_key_version,null);
// Recover after a committed page item and simulate an interrupted client without duplicate grading.
const recoveryForm=(await detail(await api.admin.POST(request('/api/admin/evaluations','POST',publish({...definition,code:'recovery'}))))).evaluation;
const recoveryIds=[];for(let i=0;i<5;i++){const r=await detail(await submit(recoveryForm));recoveryIds.push(r.result.id);}
sql.prepare("INSERT INTO ai_feedback(assessment_id,status,model,teacher_content,updated_at) VALUES(?,'approved','fixture','old text','2026-12-08')").run(recoveryIds[0]);
const recoveryUpdate=await detail(await api.admin.PUT(request('/api/admin/evaluations','PUT',{...publish({...recoveryForm,items:recoveryForm.items.map(i=>({...i,answers:[i.id==='q1'?'9':'2']}))}),id:recoveryForm.id,expectedVersion:recoveryForm.version})));
const realBatch=globalThis.evaluationTestEnv.DB.batch;let interruptOnce=true;
globalThis.evaluationTestEnv.DB.batch=async items=>{const result=await realBatch(items);if(interruptOnce&&items.some(item=>item.query.startsWith('INSERT INTO regrade_history'))){interruptOnce=false;throw new Error('simulated interruption after commit');}return result;};
assert.equal((await api.regrade.POST(request('/api/admin/regrade','POST',{jobId:recoveryUpdate.jobId}))).status,503);
let recovered;do{recovered=(await detail(await api.regrade.POST(request('/api/admin/regrade','POST',{jobId:recoveryUpdate.jobId})))).job;}while(recovered.state!=='complete');
assert.equal(recovered.changed,5);assert.equal(recovered.processed,5);assert.equal(sql.prepare('SELECT COUNT(*) n FROM regrade_history WHERE job_id=?').get(recoveryUpdate.jobId).n,5);
assert.equal(sql.prepare('SELECT status FROM ai_feedback WHERE assessment_id=?').get(recoveryIds[0]).status,'stale');assert.equal(sql.prepare('SELECT teacher_content FROM ai_feedback WHERE assessment_id=?').get(recoveryIds[0]).teacher_content,null);
for(const id of recoveryIds)assert.equal(sql.prepare('SELECT total_score FROM assessments WHERE id=?').get(id).total_score,0);
assert.ok(api.auth.roleCookies('fixture-token',7200,'student_session').getSetCookie().filter(v=>v.includes('Max-Age=0')).length===2);
console.log('PASS: incompatible questions skipped, 5-record paginated regrade, committed-interruption recovery, no duplicate histories, stale AI invalidation and reciprocal role separation');

const three=Array.from({length:3},()=>({domain:'small',given:'2',correct:true}));
assert.equal(api.metrics.responseMetrics(three).domainMetrics.small.reportable,true);
assert.equal(api.metrics.responseMetrics([...three,{domain:'small',given:'3',correct:false}]).domainMetrics.small.reportable,true);
assert.equal(api.metrics.responseMetrics([...three,{domain:'small',given:'',correct:false,blank:true}]).domainMetrics.small.reportable,true);
console.log('PASS: percentages include small domains whenever there is at least one finalized response.');

// Prepared feedback is available immediately, including when historical AI review is pending.
const aiBefore=sql.prepare('SELECT COUNT(*) n FROM ai_requests').get().n;
sql.prepare("INSERT OR REPLACE INTO ai_feedback(assessment_id,status,model,updated_at) VALUES(?,'review','historical','2026-12-08')").run(scanId);
for(let n=0;n<5;n++){
 const reply=await detail(await api.feedback.POST(request('/api/feedback','POST',{assessmentId:scanId},'student')));
 assert.equal(reply.status,'ready');assert.equal(reply.source,'prepared');assert.equal(reply.content.catalog.combinations,2580);
 assert.equal(reply.content.items.length,3);assert.equal(reply.content.items.find(i=>i.questionId==='q2').outcome,'unanswered');
}
assert.equal(sql.prepare('SELECT COUNT(*) n FROM ai_requests').get().n,aiBefore);
assert.equal(sql.prepare('SELECT status FROM ai_feedback WHERE assessment_id=?').get(scanId).status,'review');
assert.equal((await api.feedback.GET(request('/api/feedback?assessmentId='+scanId,'GET',null,'guest'))).status,404);
assert.equal((await api.feedback.PATCH()).status,410);
const preparedView=api.prepared.preparedFeedback(studentView);assert.equal(preparedView.items[0].explanation,studentView.feedback[0].teacherGuidance||studentView.feedback[0].guidance);
console.log('PASS: instant prepared feedback without approval or external requests, repeated access beyond 3 uses, 2580 combinations, preserved historical AI records and access control');

for(const item of preparedView.items){assert.ok(item.alternatives.length>1);assert.equal(new Set(item.alternatives.map(a=>a.hint)).size,item.alternatives.length);assert.equal(item.alternatives[0].hint,item.hint);}
console.log('PASS: prepared hints have distinct alternatives while registered explanations remain unchanged');

// Blank answers contribute zero to the full-domain denominator, without erasing their audit state.
const two=api.metrics.responseMetrics([{domain:'자료와 가능성',given:'4',correct:true},{domain:'자료와 가능성',given:'',blank:true,correct:false}]);
assert.equal(two.domainMetrics['자료와 가능성'].accuracy,50);assert.equal(two.reportedDomains['자료와 가능성'],50);assert.equal(two.unanswered,1);
assert.equal(api.metrics.responseMetrics([{domain:'allBlank',given:'',blank:true,correct:false}]).reportedDomains.allBlank,0);
assert.equal(api.metrics.responseMetrics([...three,{domain:'small',given:'',correct:false,blank:true}]).domainMetrics.small.accuracy,75);
const overall=api.overall.overallFeedback(studentView);assert.ok(overall.alternatives.length>=3);assert.equal(new Set(overall.alternatives).size,overall.alternatives.length);assert.ok(!overall.summary.startsWith('3문항 중'));
const emptyResult={...studentView,feedback:studentView.feedback.map(i=>({...i,given:'',correct:false,blank:true,verdict:'unanswered'}))};assert.equal(api.overall.overallFeedback(emptyResult).caseId,'all-blank');
const perfect={...studentView,feedback:studentView.feedback.map(i=>({...i,given:'2',correct:true,blank:false,verdict:'correct'}))};assert.equal(api.overall.overallFeedback(perfect).caseId,'all-correct');
assert.ok(Object.keys(api.overall.overallCases).length>=12);
console.log('PASS: blank answers count as zero over all domain items; distinct supportive overall scenarios replace numeric summaries');

const originalInputs=await detail(await api.evidence.GET(request('/api/assessment-evidence?assessmentId='+resultA.result.id,'GET',null,'student')));
assert.equal(originalInputs.answers.q1,'2');assert.equal(originalInputs.answers.q2,'⑤');assert.equal(originalInputs.evidence.audit_complete,0);
console.log('PASS: original submitted values remain available after regrading, including direct-entry records');

// Destructive original-file management is scoped to teachers. Release both
// global and submission quota atomically, preserving submitted values/history.
sql.prepare('UPDATE original_storage_usage SET used_bytes=? WHERE id=1').run(bytes.length);
assert.equal(originals.canDelete,false);
assert.equal((await detail(await api.files.GET(request('/api/assessment-files?assessmentId='+scanId)))).canDelete,true);
assert.equal((await api.files.DELETE(request(fileUrl,'DELETE',null,'student'))).status,401);
assert.equal((await api.files.DELETE(request(fileUrl,'DELETE',null,'guest'))).status,401);
assert.equal((await api.files.DELETE(request(fileUrl,'DELETE',null,'teacher','https://foreign.test'))).status,403);
assert.equal((await api.files.DELETE(request('/api/assessment-files?assessmentId=not-found&all=1','DELETE'))).status,404);
sql.prepare("INSERT INTO administrators(id,firebase_uid,login_id,role,active,session_version,created_at) VALUES('outside-teacher','outside-uid','outside','school',1,1,?)").run(new Date().toISOString());
const outsideValue='outside-teacher.1.'+(Date.now()+60000),outsideCookie=outsideValue+'.'+await api.auth.signSession('admin.'+outsideValue);
const outsideRequest=new Request(origin+fileUrl,{method:'DELETE',headers:{Origin:origin,Cookie:'admin_session='+outsideCookie}});
assert.equal((await api.files.DELETE(outsideRequest)).status,404);
const beforeDelete=await detail(await api.evidence.GET(request('/api/assessment-evidence?assessmentId='+scanId,'GET',null,'student')));
assert.equal((await detail(await api.files.DELETE(request(fileUrl,'DELETE')))).deleted,1);
assert.equal(sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes,0);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM original_upload_chunks').get().n,0);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM original_upload_batches').get().n,0);
assert.equal((await api.files.GET(request(fileUrl,'GET',null,'student'))).status,404);
const deletedView=await detail(await api.files.GET(request('/api/assessment-files?assessmentId='+scanId,'GET',null,'student')));
assert.equal(deletedView.files.length,0);assert.equal(deletedView.deletedFiles.length,1);assert.equal(deletedView.canDelete,false);
assert.deepEqual(await detail(await api.evidence.GET(request('/api/assessment-evidence?assessmentId='+scanId,'GET',null,'student'))),beforeDelete);
assert.equal((await detail(await api.files.DELETE(request(fileUrl,'DELETE')))).deleted,0);
assert.equal(sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes,0);
// Re-upload succeeds after quota is reclaimed, and deleting one file preserves
// the sibling in the same batch and its exact bytes/quota.
const multi=new FormData();for(const name of ['one.pdf','two.pdf'])multi.append('files',new File([bytes],name,{type:'application/pdf'}));
await detail(await api.files.POST(new Request(origin+'/api/assessment-files?assessmentId='+scanId,{method:'POST',headers:{Origin:origin,Cookie:'student_session='+student},body:multi})));
const siblings=await detail(await api.files.GET(request('/api/assessment-files?assessmentId='+scanId)));
await detail(await api.files.DELETE(request('/api/assessment-files?assessmentId='+scanId+'&fileId='+siblings.files[0].id,'DELETE')));
assert.equal(sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes,bytes.length);
assert.equal(sql.prepare('SELECT bytes FROM original_upload_batches WHERE assessment_id=?').get(scanId).bytes,bytes.length);
await detail(await api.files.DELETE(request('/api/assessment-files?assessmentId='+scanId+'&all=1','DELETE')));
assert.equal(sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes,0);
assert.equal(sql.prepare('SELECT COUNT(*) n FROM original_upload_deletions WHERE assessment_id=?').get(scanId).n,3);
console.log('PASS: teacher-only original deletion, CSRF protection, exact quota reclamation, repeat/bulk deletes, tombstones and answer/OCR preservation');
