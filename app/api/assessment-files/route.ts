import {db,jsonError,privateJson,sameOrigin,studentSessionId} from '../_lib';
import {administrator,canAssessment} from '../_tenancy';
import {ensureEvaluations} from '../_evaluations';
export async function evidenceAccess(request:Request,id:string){
 await ensureEvaluations();const student=await studentSessionId(request);
 if(student&&await db().prepare('SELECT id FROM assessments WHERE id=? AND student_id=?').bind(id,student).first())return student;
 const actor=await administrator(request);return actor&&await canAssessment(actor,id)?actor.id:null;
}
export async function GET(request:Request){
 const url=new URL(request.url),id=url.searchParams.get('assessmentId')??'';
 if(!await evidenceAccess(request,id))return jsonError('기록을 찾지 못했습니다.',404);
 const fileId=url.searchParams.get('fileId');
 if(!fileId){const files=await db().prepare('SELECT id,name,size,content_type AS type,sha256,created_at AS createdAt FROM original_uploads WHERE assessment_id=? ORDER BY created_at,id').bind(id).all();const deleted=await db().prepare('SELECT name,deleted_at AS deletedAt FROM original_upload_deletions WHERE assessment_id=? ORDER BY deleted_at').bind(id).all();const admin=await administrator(request);return privateJson({files:files.results,deletedFiles:deleted.results,canDelete:Boolean(admin&&await canAssessment(admin,id)),limits:{fileBytes:2097152,assessmentBytes:8388608}});}
 const file=await db().prepare('SELECT name,size,content_type FROM original_uploads WHERE id=? AND assessment_id=?').bind(fileId,id).first<{name:string;size:number;content_type:string}>();if(!file)return jsonError('파일을 찾지 못했습니다.',404);
 const chunks=await db().prepare('SELECT bytes FROM original_upload_chunks WHERE file_id=? ORDER BY part').bind(fileId).all<{bytes:ArrayBuffer|number[]}>();
 const data=new Uint8Array(file.size);let offset=0;for(const row of chunks.results){const chunk=new Uint8Array(row.bytes);data.set(chunk,offset);offset+=chunk.length;}if(offset!==file.size)return jsonError('파일을 읽지 못했습니다.',503);
 return new Response(data,{headers:{'Content-Type':file.content_type,'Content-Disposition':"attachment; filename*=UTF-8''"+encodeURIComponent(file.name),'Cache-Control':'private, no-store','X-Content-Type-Options':'nosniff','Content-Security-Policy':"sandbox; default-src 'none'"}});
}
export async function DELETE(request:Request){
 if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);
 await ensureEvaluations();
 const admin=await administrator(request);if(!admin)return jsonError('관리자 로그인이 필요합니다.',401);
 const url=new URL(request.url),id=url.searchParams.get('assessmentId')??'',fileId=url.searchParams.get('fileId'),all=url.searchParams.get('all')==='1';
 if(!await canAssessment(admin,id))return jsonError('기록을 찾지 못했습니다.',404);
 if(!fileId&&!all)return jsonError('삭제할 원본 파일을 선택해 주세요.');
 const database=db(),where='assessment_id=? AND (?=1 OR id=?)',values=[id,Number(all),fileId??''];
 try{
  // All statements run in one transaction. Read the live rows before deleting so
  // duplicate requests cannot release quota twice. Keep answers and OCR history.
  const result=await database.batch([
   database.prepare('INSERT INTO original_upload_deletions(file_id,assessment_id,name,size,actor_id,deleted_at) SELECT id,assessment_id,name,size,?,? FROM original_uploads WHERE '+where).bind(admin.id,new Date().toISOString(),...values),
   database.prepare('UPDATE original_storage_usage SET used_bytes=MAX(0,used_bytes-(SELECT COALESCE(SUM(size),0) FROM original_uploads WHERE '+where+')) WHERE id=1').bind(...values),
   database.prepare('UPDATE original_upload_batches SET bytes=MAX(0,bytes-(SELECT COALESCE(SUM(size),0) FROM original_uploads WHERE batch_id=original_upload_batches.id AND '+where+')) WHERE assessment_id=?').bind(...values,id),
   database.prepare('DELETE FROM original_upload_chunks WHERE file_id IN (SELECT id FROM original_uploads WHERE '+where+')').bind(...values),
   database.prepare('DELETE FROM original_uploads WHERE '+where).bind(...values),
   database.prepare('DELETE FROM original_upload_batches WHERE assessment_id=? AND NOT EXISTS(SELECT 1 FROM original_uploads WHERE batch_id=original_upload_batches.id)').bind(id),
  ]);
  return privateJson({deleted:result[0].meta.changes,message:'관리자가 답안 파일을 삭제하였습니다'});
 }catch{return jsonError('원본 파일을 삭제하지 못했습니다. 다시 시도해 주세요.',503);}
}
export async function POST(request:Request){
 if(!sameOrigin(request))return jsonError('잘못된 요청입니다.',403);const id=new URL(request.url).searchParams.get('assessmentId')??'';
 const actor=await evidenceAccess(request,id);if(!actor)return jsonError('기록을 찾지 못했습니다.',404);
 if(Number(request.headers.get('Content-Length'))>8500000)return jsonError('원본은 제출별 총 8MB까지 보관합니다.',413);
 try{
 const form=await request.formData(),files=form.getAll('files');if(!files.length||files.length>8||files.some(f=>typeof f==='string'))return jsonError('최대 8개 파일을 선택하세요.');
 const entries=[];let total=0;for(const input of files){const file=input as File;if(!file.size||file.size>2097152)return jsonError('원본 보관은 파일당 2MB까지 가능합니다.',413);total+=file.size;const bytes=new Uint8Array(await file.arrayBuffer());
 const type=String.fromCharCode(...bytes.slice(0,5))==='%PDF-'?'application/pdf':bytes[0]===255&&bytes[1]===216&&bytes[2]===255?'image/jpeg':bytes[0]===137&&bytes[1]===80&&bytes[2]===78&&bytes[3]===71?'image/png':null;if(!type)return jsonError('PDF, JPG, PNG 원본만 보관합니다.');
 const sha256=Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256',bytes))).map(b=>b.toString(16).padStart(2,'0')).join('');entries.push({id:crypto.randomUUID(),name:file.name.replace(/[\u0000-\u001f]/g,'').slice(0,120),bytes,type,sha256});}
 if(total>8388608)return jsonError('제출별 원본 합계는 8MB까지 보관합니다.',413);
 const batch=crypto.randomUUID(),now=new Date().toISOString(),database=db();
 const statements=[database.prepare('UPDATE original_storage_usage SET used_bytes=used_bytes+? WHERE id=1 AND used_bytes+?<=209715200 AND (SELECT COALESCE(SUM(bytes),0) FROM original_upload_batches WHERE assessment_id=?)+?<=8388608').bind(total,total,id,total),database.prepare('INSERT INTO original_upload_batches(id,assessment_id,bytes,created_at) SELECT ?,?,?,? WHERE changes()=1').bind(batch,id,total,now)];
 for(const file of entries){statements.push(database.prepare('INSERT INTO original_uploads(id,assessment_id,batch_id,name,content_type,size,sha256,uploader_id,created_at) SELECT ?,?,?,?,?,?,?,?,? WHERE EXISTS(SELECT 1 FROM original_upload_batches WHERE id=?)').bind(file.id,id,batch,file.name,file.type,file.bytes.length,file.sha256,actor,now,batch));for(let start=0,part=0;start<file.bytes.length;start+=524288,part++)statements.push(database.prepare('INSERT INTO original_upload_chunks(file_id,part,bytes) SELECT ?,?,? WHERE EXISTS(SELECT 1 FROM original_uploads WHERE id=?)').bind(file.id,part,file.bytes.slice(start,start+524288),file.id));}
 const result=await database.batch(statements);if(result[0].meta.changes!==1)return jsonError('보관 한도에 도달했습니다. 원본을 별도로 보관하세요. 채점 결과는 유지됩니다.',413);
 return privateJson({saved:entries.length},{status:201});
 }catch{return jsonError('원본 보관에 실패했습니다. 채점 결과와 수정 이력은 유지됩니다.',503);}
}
