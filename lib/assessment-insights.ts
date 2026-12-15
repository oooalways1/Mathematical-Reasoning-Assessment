import type {DashboardStudent,DashboardResult} from '@/lib/admin-dashboard';
export function assessmentInsights(roster:DashboardStudent[],latest:Map<string,DashboardResult>){
 const rooms=new Map<string,{school:string;grade:number;room:string;total:number;submitted:number;pending:number}>();
 for(const s of roster){const key=JSON.stringify([s.schoolId,s.grade,s.classroom]);const row=rooms.get(key)??{school:s.schoolName??'학교 미지정',grade:s.grade,room:s.classroom||'반 미지정',total:0,submitted:0,pending:0};row.total++;const r=latest.get(s.id);if(r){row.submitted++;if(r.pending)row.pending++;}rooms.set(key,row);}
 const items=new Map<string,{id:string;number:number;topic:string;total:number;correct:number;blank:number;pending:number}>();
 for(const r of latest.values())for(const i of r.itemResults??[]){const v=items.get(i.id)??{id:i.id,number:i.number,topic:i.topic,total:0,correct:0,blank:0,pending:0};v.total++;v.correct+=Number(i.correct&&!i.pending);v.blank+=Number(i.blank);v.pending+=Number(i.pending);items.set(i.id,v);}
 return {rooms:[...rooms.values()].sort((a,b)=>a.school.localeCompare(b.school,'ko')||a.grade-b.grade||a.room.localeCompare(b.room,'ko',{numeric:true})),items:[...items.values()].sort((a,b)=>a.number-b.number)};
}
