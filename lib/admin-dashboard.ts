import {domains} from './assessment';
import type {DomainMetrics} from './result-metrics';
export type DashboardStudent={id:string;name:string;grade:number;classroom:string;schoolId?:string|null;schoolName?:string|null;schoolRegion?:string|null;createdAt:string;latestScore?:number|null;assessmentCount?:number};
export type DashboardResult={itemResults?:{id:string;number:number;topic:string;correct:boolean;blank:boolean;pending:boolean}[];id:string;studentId:string;totalScore:number;maxScore:number;domains:Record<string,number>;completedAt:string;comparisonGroup?:string|null;grade?:number;domainMetrics?:Record<string,DomainMetrics>;keyVersion?:string|null;evaluationId?:string|null;evaluationSchoolId?:string|null;evaluationTitle?:string|null;evaluationCode?:string|null;pending?:number;unanswered?:number};
export function scorePercent(result:DashboardResult){return Number.isFinite(result.totalScore)&&Number.isFinite(result.maxScore)&&result.maxScore>0?Math.max(0,Math.min(100,Math.round(result.totalScore/result.maxScore*100))):null;}
export function pendingCount(result:DashboardResult){return result.pending??Object.values(result.domainMetrics??{}).reduce((sum,d)=>sum+d.pending,0);}
export function blankCount(result:DashboardResult){return result.unanswered??Object.values(result.domainMetrics??{}).reduce((sum,d)=>sum+d.unanswered,0);}
export function dashboardSnapshot(students:DashboardStudent[],results:DashboardResult[],group:string,grade='',classroom=''){
 const chosen=group?results.find(r=>r.comparisonGroup===group):undefined;
 const roster=students.filter(s=>(!grade||s.grade===Number(grade))&&(!classroom||s.classroom===classroom)&&(!chosen||s.grade===chosen.grade)&&(!chosen?.evaluationSchoolId||s.schoolId===chosen.evaluationSchoolId));
 const ids=new Set(roster.map(s=>s.id));
 const cohort=chosen?results.filter(r=>r.comparisonGroup===group&&ids.has(r.studentId)):[];
 const latest=new Map<string,DashboardResult>();for(const r of [...cohort].sort((a,b)=>a.completedAt.localeCompare(b.completedAt)||a.id.localeCompare(b.id)))latest.set(r.studentId,r);
 const records=[...latest.values()],finalized=records.filter(r=>pendingCount(r)===0&&scorePercent(r)!==null);
 const average=finalized.length?Math.round(finalized.reduce((sum,r)=>sum+r.totalScore/r.maxScore*100,0)/finalized.length):null;
 const pending=records.filter(r=>pendingCount(r)>0||scorePercent(r)===null),blanks=records.filter(r=>blankCount(r)>0),practice=finalized.filter(r=>(scorePercent(r)??100)<60);
 const distribution=[{label:'80점 이상',count:0,tone:'blue'},{label:'60~79점',count:0,tone:'teal'},{label:'60점 미만',count:0,tone:'amber'}];
 for(const r of finalized)distribution[(scorePercent(r)??0)>=80?0:(scorePercent(r)??0)>=60?1:2].count++;
 const areas=domains.map(name=>{const metrics=records.map(r=>r.domainMetrics?.[name]).filter((d):d is DomainMetrics=>!!d&&d.reportable);const total=metrics.reduce((sum,d)=>sum+d.total,0),correct=metrics.reduce((sum,d)=>sum+d.correct,0);return {name,total,students:metrics.length,value:total?Math.round(correct/total*100):null};});
 return {chosen,roster,latest,records,finalized,average,pending,blanks,practice,areas,distribution,submitted:records.length,notSubmitted:roster.length-records.length,participation:roster.length?Math.round(records.length/roster.length*100):0};
}
