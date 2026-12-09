import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {build} from 'esbuild';
import {api as existing,sql,cookie,students,results,firebaseUsers,schoolA,schoolB} from './verify-teacher-approval.mjs';
const routes={students:'app/api/students/route',trash:'app/api/admin/student-trash/route',auth:'app/api/_lib',tenancy:'app/api/_tenancy',files:'app/api/assessment-files/route',login:'app/api/auth/login/route',session:'app/api/student/session/route',password:'app/api/_passwords',identities:'lib/student-login'};
const bundle=await build({stdin:{contents:Object.entries(routes).map(([name,path])=>`export * as ${name} from './${path}';`).join('\n'),resolveDir:process.cwd()},bundle:true,write:false,platform:'node',format:'esm',plugins:[{name:'test-env',setup(b){b.onResolve({filter:/^cloudflare:workers$/},()=>({path:'env',namespace:'test'}));b.onLoad({filter:/.*/,namespace:'test'},()=>({contents:'export const env=globalThis.integrationEnv;export function waitUntil(){}'}));}}]});
const api=await import('data:text/javascript;base64,'+Buffer.from(bundle.outputFiles[0].text).toString('base64'));
const origin='https://integration.test';
function req(path,method='GET',body,role='owner',extra={}){return new Request(origin+path,{method,headers:{Origin:origin,'Content-Type':'application/json',...(cookie[role]?{Cookie:cookie[role]}:{}),...extra},...(body!==undefined?{body:JSON.stringify(body)}:{})});}
async function ok(response){const r=await response,d=await r.json();assert.ok(r.ok,r.status+': '+JSON.stringify(d));return d;}
sql.prepare("INSERT INTO administrators(id,firebase_uid,login_id,role,active,session_version,created_at) VALUES('delete-class','delete-class-uid','delete-class','school',1,1,?)").run(new Date().toISOString());
sql.prepare('INSERT INTO administrator_schools VALUES(?,?)').run('delete-class',schoolA);sql.prepare('INSERT INTO administrator_access VALUES(?,?)').run('delete-class','class');sql.prepare('INSERT INTO administrator_classes VALUES(?,?,?,?)').run('delete-class',schoolA,3,'1');cookie.deleteClass='admin_session='+await api.tenancy.adminToken('delete-class',1);
const names=Object.fromEntries(Object.entries(students).map(([key,id])=>[key,sql.prepare('SELECT name FROM students WHERE id=?').get(id).name]));
const remove=(key,role='owner',extra={})=>api.students.DELETE(req('/api/students','DELETE',{studentId:students[key],confirmName:names[key],reason:'가상 삭제 검증'},role,extra));
assert.equal((await remove('alice','guest')).status,401);assert.equal((await remove('alice','alice')).status,401);assert.equal((await remove('alice','pending')).status,401);
assert.equal((await remove('alice','owner',{Origin:'https://foreign.test'})).status,403);
assert.equal((await api.students.DELETE(req('/api/students','DELETE',{studentId:students.alice,confirmName:'다른 이름'},'deleteClass'))).status,409);
for(const key of ['otherClass','otherGrade','bob'])assert.equal((await remove(key,'deleteClass')).status,404);
assert.equal((await remove('bob','full')).status,404);
assert.equal((await remove('alice','full',{Cookie:cookie.full+'; school_scope='+schoolB})).status,403);
assert.equal((await api.trash.GET(req('/api/admin/student-trash','GET',undefined,'guest'))).status,401);
// A real byte archive belongs to the synthetic student's existing assessment.
const bytes=new TextEncoder().encode('%PDF-1.4\nstudent deletion fixture'),upload=new FormData();upload.append('files',new File([bytes],'preserved.pdf',{type:'application/pdf'}));
await ok(api.files.POST(new Request(origin+'/api/assessment-files?assessmentId='+results.alice.id,{method:'POST',headers:{Origin:origin,Cookie:cookie.owner},body:upload})));
const beforeAssessment=sql.prepare('SELECT * FROM assessments WHERE id=?').get(results.alice.id),beforeUsage=sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes;
const code=sql.prepare('SELECT access_code FROM students WHERE id=?').get(students.alice).access_code;
const email=api.identities.usernameEmail('deleted-student');sql.prepare('UPDATE students SET firebase_uid=? WHERE id=?').run('deleted-student-uid',students.alice);firebaseUsers.set(email,{uid:'deleted-student-uid',password:await api.password.firebasePasswordValue('1234')});
cookie.oldAlice='student_session='+await api.auth.createStudentSession(students.alice);
await ok(remove('alice','deleteClass'));assert.equal(await api.auth.studentSessionId(req('/','GET',undefined,'oldAlice')),null);
assert.equal((await api.session.POST(req('/api/student/session','POST',{code},'guest'))).status,403);
assert.equal((await api.login.POST(req('/api/auth/login','POST',{username:'deleted-student',password:'1234'},'guest'))).status,403);
assert.equal((await existing.learning.GET(req('/api/learning?studentId='+students.alice,'GET',undefined,'owner'))).status,404);
assert.equal((await api.files.GET(req('/api/assessment-files?assessmentId='+results.alice.id))).status,404);
const visible=await ok(existing.overview.GET(req('/api/admin/overview')));assert.ok(!visible.students.some(s=>s.id===students.alice));assert.ok(!visible.assessments.some(r=>r.studentId===students.alice));
assert.ok(!(await ok(api.students.GET(req('/api/students')))).students.some(s=>s.id===students.alice));
assert.deepEqual(sql.prepare('SELECT * FROM assessments WHERE id=?').get(results.alice.id),beforeAssessment);assert.equal(sql.prepare('SELECT used_bytes FROM original_storage_usage WHERE id=1').get().used_bytes,beforeUsage);assert.ok(firebaseUsers.has(email));
assert.equal((await remove('alice','deleteClass')).status,404);assert.equal(sql.prepare("SELECT COUNT(*) n FROM audit_log WHERE target_id=? AND action='student.delete-soft'").get(students.alice).n,1);
// All three approved roles can manage their own scope, never another scope.
await ok(remove('otherClass','full'));await ok(remove('bob','owner'));
const deleted=await ok(api.trash.GET(req('/api/admin/student-trash','GET',undefined,'deleteClass')));assert.deepEqual(deleted.students.map(s=>s.id),[students.alice]);
const allDeleted=await ok(api.trash.GET(req('/api/admin/student-trash')));assert.equal(allDeleted.students.length,3);
const row=key=>allDeleted.students.find(s=>s.id===students[key]);
const restore=(key,role='owner',deletionId=row(key).deletionId)=>api.trash.POST(req('/api/admin/student-trash','POST',{studentId:students[key],deletionId},role));
assert.equal((await restore('bob','full')).status,404);assert.equal((await restore('otherClass','deleteClass')).status,404);
assert.equal((await api.trash.POST(req('/api/admin/student-trash','POST',{studentId:students.alice,deletionId:row('alice').deletionId},'owner',{Origin:'https://foreign.test'}))).status,403);
await ok(restore('alice','deleteClass'));await ok(restore('otherClass','full'));await ok(restore('bob','owner'));
assert.equal(await api.auth.studentSessionId(req('/','GET',undefined,'oldAlice')),null); // old sessions stay revoked after restoration
assert.equal((await restore('alice','deleteClass')).status,409);
await new Promise(resolve=>setTimeout(resolve,5));
const newLogin=await api.login.POST(req('/api/auth/login','POST',{username:'deleted-student',password:'1234'},'guest'));assert.equal(newLogin.status,200);const token=newLogin.headers.getSetCookie().find(v=>v.startsWith('student_session=')&&!v.includes('Max-Age=0')).split(';')[0];assert.equal(await api.auth.studentSessionId(new Request(origin,{headers:{Cookie:token}})),students.alice);
const files=await ok(api.files.GET(req('/api/assessment-files?assessmentId='+results.alice.id)));const saved=await api.files.GET(req('/api/assessment-files?assessmentId='+results.alice.id+'&fileId='+files.files[0].id));assert.deepEqual(new Uint8Array(await saved.arrayBuffer()),bytes);
// An old restore action cannot undo a newer deletion of the same student.
await ok(remove('alice','deleteClass'));assert.equal((await restore('alice','deleteClass')).status,409);const fresh=(await ok(api.trash.GET(req('/api/admin/student-trash','GET',undefined,'deleteClass')))).students[0];await ok(restore('alice','deleteClass',fresh.deletionId));
// Mid-transaction failure must not hide a student or revoke a session alone.
const oldBatch=globalThis.integrationEnv.DB.batch;globalThis.integrationEnv.DB.batch=items=>oldBatch([...items,globalThis.integrationEnv.DB.prepare('INSERT INTO missing_failure_table VALUES(1)')]);assert.equal((await remove('classmate','deleteClass')).status,503);globalThis.integrationEnv.DB.batch=oldBatch;
assert.equal(sql.prepare('SELECT COUNT(*) n FROM student_trash WHERE student_id=?').get(students.classmate).n,0);assert.equal(sql.prepare("SELECT COUNT(*) n FROM admin_attempts WHERE bucket=?").get('student-revocation:'+students.classmate).n,0);assert.equal(sql.prepare("SELECT COUNT(*) n FROM audit_log WHERE target_id=? AND action='student.delete-soft'").get(students.classmate).n,0);
sql.exec(readFileSync('drizzle/0013_student_trash.sql','utf8'));assert.equal(sql.prepare('PRAGMA foreign_key_check').all().length,0);assert.equal(sql.prepare('SELECT COUNT(*) n FROM student_trash').get().n,0);
console.log(JSON.stringify({pass:true,superSchoolClassDeletion:true,outsideScopeDenied:true,deletedLoginAndSessionsBlocked:true,restoredOldSessionsRevoked:true,recordsAndOriginalBytesPreserved:true,staleRestoreDenied:true,transactionRollback:true,firebaseAccountPreserved:true,productionWrites:0}));
