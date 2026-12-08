"use client";
import {useRef,useState} from 'react';
import {preparedFeedback,type PreparedFeedback} from '@/lib/prepared-feedback';
import type {DiagnosisResult,ItemFeedback} from '@/lib/diagnosis-model';
type Props={previous?:DiagnosisResult;result?:DiagnosisResult;feedback?:ItemFeedback[]|null;assessmentId:string;teacher:boolean;numbers?:Record<string,number>;compact?:boolean};
const labels={correct:'잘 해결했어요',incorrect:'다시 풀어 봐요',unanswered:'답을 확인해요',review:'채점 확인 중'};
export default function FeedbackPanel(props:Props){return <PreparedPanel key={props.assessmentId+':'+(props.result?.keyVersion??'')+':'+JSON.stringify(props.result?.feedback?.map(i=>[i.id,i.correct,i.expected,i.teacherGuidance]))} {...props}/>;}
function PreparedPanel({assessmentId,result,previous,compact=false}:Props){
 const [data,setData]=useState<PreparedFeedback|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState(''),[variation,setVariation]=useState(0);const inFlight=useRef(false);
 async function show(){
  if(inFlight.current)return;setError('');
  if(result){setData(preparedFeedback(result,previous));return;}
  inFlight.current=true;setBusy(true);try{const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId})});const payload=await response.json() as {content?:PreparedFeedback;error?:string};if(!response.ok||!payload.content)throw new Error(payload.error||'다시 눌러 주세요.');setData(payload.content);}catch(e){setError(e instanceof Error?e.message:'학습 안내를 불러오지 못했습니다.');}finally{inFlight.current=false;setBusy(false);}
 }
 return <section className="panel prepared-feedback" aria-label="맞춤 학습 피드백"><div className="section-heading"><h3>맞춤 피드백</h3>{data&&!compact&&<button type="button" className="button button-outline" onClick={()=>setVariation(n=>n+1)}>다른 피드백 보기</button>}</div>{error&&<p className="alert" role="alert">{error}</p>}{!data?<button type="button" className="button button-primary" disabled={busy} onClick={()=>void show()}>{busy?'불러오는 중…':'맞춤 피드백 바로 보기'}</button>:<><div className="prepared-summary" role="status"><p className="overall-comment" aria-live="polite">{data.summaryAlternatives?.length?data.summaryAlternatives[variation%data.summaryAlternatives.length]:data.summary}</p></div>{!compact&&<div className="prepared-items">{data.items.map(item=><FeedbackItem key={item.questionId} item={item} variation={variation}/>)}</div>}<button type="button" className="button button-outline" onClick={()=>setData(null)}>피드백 접기</button></>}</section>;
}
function FeedbackItem({item,variation}:{item:PreparedFeedback['items'][number];variation:number}){
 const [index,setIndex]=useState(0),alternatives=item.alternatives?.length?item.alternatives:[{message:item.message,hint:item.hint}];
 const current=alternatives[(index+variation)%alternatives.length];
 return <details className={`prepared-item outcome-${item.outcome}`} open={item.outcome!=='correct'}><summary><span className="question-number">{item.number}번</span><strong>{item.topic}</strong><span className="badge">{labels[item.outcome]}</span></summary><div className="prepared-item-body"><p>{current.message}</p><div className="prepared-explanation"><b>풀이를 살펴봐요</b><p>{item.explanation}</p></div>{item.steps.length>0&&<ol className="thinking-steps">{item.steps.map((step,i)=><li key={i}><b>{i+1}</b><span>{step}</span></li>)}</ol>}<p className="coaching-next" aria-live="polite"><b>힌트</b> {current.hint}</p>{alternatives.length>1&&<button type="button" className="button button-outline other-hint" onClick={()=>setIndex(n=>n+1)}>다른 힌트 보기</button>}</div></details>;
}
