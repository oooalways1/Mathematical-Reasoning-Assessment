"use client";
import {useRef,useState} from 'react';
import {preparedFeedback,type PreparedFeedback} from '@/lib/prepared-feedback';
import type {DiagnosisResult,ItemFeedback} from '@/lib/diagnosis-model';
type Props={previous?:DiagnosisResult;result?:DiagnosisResult;feedback?:ItemFeedback[]|null;assessmentId:string;teacher:boolean;numbers?:Record<string,number>;compact?:boolean};
const labels={correct:'잘 해결했어요',incorrect:'다시 풀어 봐요',unanswered:'답을 확인해요',review:'채점 확인 중'};
export default function FeedbackPanel(props:Props){return <PreparedPanel key={props.assessmentId} {...props}/>;}
function PreparedPanel({assessmentId,result,previous,compact=false}:Props){
 const [data,setData]=useState<PreparedFeedback|null>(null),[busy,setBusy]=useState(false),[error,setError]=useState('');const inFlight=useRef(false);
 async function show(){
  if(inFlight.current)return;setError('');
  if(result){setData(preparedFeedback(result,previous));return;}
  inFlight.current=true;setBusy(true);try{const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId})});const payload=await response.json() as {content?:PreparedFeedback;error?:string};if(!response.ok||!payload.content)throw new Error(payload.error||'다시 눌러 주세요.');setData(payload.content);}catch(e){setError(e instanceof Error?e.message:'학습 안내를 불러오지 못했습니다.');}finally{inFlight.current=false;setBusy(false);}
 }
 return <section className="panel prepared-feedback" aria-label="맞춤 학습 피드백"><div className="section-heading"><div><p className="eyebrow">답안에 맞춘 학습 안내</p><h3>다음 배움을 함께 찾아요</h3></div><span className="badge">저장된 자료로 바로 제공</span></div><p className="prepared-intro">틀린 문항과 무응답을 나누어, 지금 필요한 풀이와 연습 방법을 알려 드려요.</p>{error&&<p className="alert" role="alert">{error}</p>}{!data?<button type="button" className="button button-primary" disabled={busy} onClick={()=>void show()}>{busy?'불러오는 중…':'맞춤 피드백 바로 보기'}</button>:<><div className="prepared-summary" role="status"><strong>{data.summary}</strong><ol>{data.nextSteps.map((step,i)=><li key={i}>{step}</li>)}</ol></div><p className="form-note">학습 자료와 기록을 바탕으로 선택한 안내입니다. 답만으로 틀린 원인을 단정하지 않아요.</p>{!compact&&<div className="prepared-items">{data.items.map(item=><details key={item.questionId} className={`prepared-item outcome-${item.outcome}`} open={item.outcome!=='correct'}><summary><span className="question-number">{item.number}번</span><strong>{item.topic}</strong><span className="badge">{labels[item.outcome]}</span></summary><div className="prepared-item-body"><p>{item.message}</p><div className="prepared-explanation"><b>풀이를 살펴봐요</b><p>{item.explanation}</p></div>{item.steps.length>0&&<ol className="thinking-steps">{item.steps.map((step,i)=><li key={i}><b>{i+1}</b><span>{step}</span></li>)}</ol>}<p className="coaching-next"><b>다음 한 걸음</b> {item.hint}</p></div></details>)}</div>}<button type="button" className="button button-outline" onClick={()=>setData(null)}>피드백 접기</button></>}</section>;
}
