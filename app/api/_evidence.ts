export function captureEvidence(input:unknown,answers:Record<string,string>,method:string):[string|null,string,string,string|null,string,string,number]{
 const final=JSON.stringify(answers);if(method!=='scan'||!input)return [null,final,'[]',null,'[]','{}',0];
 if(typeof input!=='object'||Array.isArray(input))throw new Error('Invalid evidence');
 const value=input as Record<string,unknown>,initial=value.initialAnswers,edits=value.edits;
 if(!initial||typeof initial!=='object'||Array.isArray(initial)||!Array.isArray(edits)||edits.length>1000)throw new Error('Invalid evidence');
 const chain:Record<string,string>={};for(const id of Object.keys(answers)){const raw=(initial as Record<string,unknown>)[id]??'';if(typeof raw!=='string'||raw.length>100)throw new Error('Invalid evidence');chain[id]=raw;}
 for(const raw of edits){if(!raw||typeof raw!=='object')throw new Error('Invalid edit');const e=raw as Record<string,unknown>;if(typeof e.id!=='string'||!Object.hasOwn(chain,e.id)||e.before!==chain[e.id]||typeof e.after!=='string'||e.after.length>100||typeof e.at!=='string'||e.at.length>40)throw new Error('Invalid edit chain');chain[e.id]=e.after;}
 if(Object.keys(answers).some(id=>chain[id]!==answers[id]))throw new Error('Edit trail does not match final answers');
 const reviewed=value.reviewed as Record<string,{value?:unknown;blank?:unknown}>;if(!reviewed||Object.keys(answers).some(id=>reviewed[id]?.value!==answers[id]||Boolean(reviewed[id]?.blank)!==!answers[id].trim()))throw new Error('Review not confirmed');
 const files=Array.isArray(value.files)?value.files:[];if(files.length>8)throw new Error('Invalid sources');
 const sources=files.map((f:{name?:unknown;size?:unknown;type?:unknown})=>({name:String(f.name??'').slice(0,120),size:Number(f.size)||0,type:String(f.type??'').slice(0,80)}));
 return [JSON.stringify(initial),final,JSON.stringify(edits),String(value.text??'').slice(0,30000),JSON.stringify(sources),JSON.stringify(reviewed),1];
}
