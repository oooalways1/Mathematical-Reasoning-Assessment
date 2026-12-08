import {mathematicalText} from './grading';
export const MIN_DOMAIN_RESPONSES=3;
export type DomainMetrics={total:number;answered:number;correct:number;incorrect:number;unanswered:number;pending:number;accuracy:number|null;reportable:boolean};
type Item={domain:string;given?:string;blank?:boolean;correct:boolean;verdict?:string};
export function responseMetrics(items:Item[]){
 const domains:Record<string,DomainMetrics>={};
 for(const item of items){
  const d=domains[item.domain]??={total:0,answered:0,correct:0,incorrect:0,unanswered:0,pending:0,accuracy:null,reportable:false};
  d.total++;
  if(item.blank||item.verdict==='unanswered'||item.given!==undefined&&!mathematicalText(item.given)){d.unanswered++;continue;}
  d.answered++;if(item.verdict==='review')d.pending++;else if(item.correct)d.correct++;else d.incorrect++;
 }
 for(const d of Object.values(domains)){d.accuracy=d.answered?Math.round(d.correct/d.answered*100):null;d.reportable=d.answered>=MIN_DOMAIN_RESPONSES&&d.pending===0;}
 const counts=Object.values(domains).reduce((a,d)=>({total:a.total+d.total,answered:a.answered+d.answered,correct:a.correct+d.correct,incorrect:a.incorrect+d.incorrect,unanswered:a.unanswered+d.unanswered,pending:a.pending+d.pending}),{total:0,answered:0,correct:0,incorrect:0,unanswered:0,pending:0});
 return {...counts,answeredAccuracy:counts.answered?Math.round(counts.correct/counts.answered*100):null,domainMetrics:domains,reportedDomains:Object.fromEntries(Object.entries(domains).filter(([,d])=>d.reportable).map(([name,d])=>[name,d.accuracy!]))};
}

export function compatibleRegrade(a:{grade:number;items:{id:string;number:number;type:string;topic:string;domain:string;subdomain?:string;choiceCount:number;leftOptions?:string[];rightOptions?:string[]}[]},b:typeof a){
 if(a.grade!==b.grade||a.items.length!==b.items.length)return false;
 const shape=(form:typeof a)=>form.items.map(({id,number,type,topic,domain,subdomain,choiceCount,leftOptions,rightOptions})=>({id,number,type,topic,domain,subdomain,choiceCount,leftOptions,rightOptions}));
 return JSON.stringify(shape(a))===JSON.stringify(shape(b));
}
