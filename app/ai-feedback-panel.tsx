"use client";
import {useEffect,useRef,useState} from 'react';
import type {ItemFeedback} from '@/lib/diagnosis-model';
import {RETRYABLE_AI_STATUSES,type GeneratedFeedback} from '@/lib/ai-feedback';

type Props={feedback?:ItemFeedback[]|null;assessmentId:string;teacher:boolean;numbers?:Record<string,number>;compact?:boolean};
type FeedbackState={status:string;content?:GeneratedFeedback;revision?:number};
const canGenerate=(status:string)=>status==='not-generated'||RETRYABLE_AI_STATUSES.includes(status);
function statusMessage(status:string){
  switch(status){
    case 'pending': return 'AI가 피드백을 준비하고 있어요. 잠시 기다려 주세요.';
    case 'review': return 'AI 피드백 생성은 완료됐고, 교사 승인을 기다리고 있어요. 교사가 검토를 완료하면 여기에서 볼 수 있어요. 아래 기본 풀이는 지금 볼 수 있어요.';
    case 'failed': return '지금은 피드백을 만들지 못했어요. 잠시 후 다시 요청해 주세요. 문항별 풀이도 볼 수 있어요.';
    case 'quota': return '오늘 무료로 받을 수 있는 피드백을 모두 사용했어요. 다음 날 다시 요청해 주세요.';
    case 'disabled': return '지금은 AI 피드백을 준비 중이에요. 아래 문항별 풀이를 먼저 살펴봐요.';
    case 'grading-review': return '선생님이 채점을 확인하고 있어요. 채점이 끝나면 다시 요청해 주세요.';
    case 'not-needed': return 'AI 오답 피드백 대상 문항이 없어요! 아래 풀이를 살펴보고 배운 내용을 설명해 보세요.';
    case 'input-limit':
    case 'too-many-items': return '이번 진단은 선생님과 문항별 풀이를 살펴봐 주세요.';
    default: return '버튼을 누르면 이번 진단의 답안을 바탕으로 피드백을 요청해요.';
  }
}

export default function AiFeedbackPanel(props:Props){
  return <FeedbackPanel key={`${props.assessmentId}:${props.teacher}`} {...props}/>;
}

function FeedbackPanel({assessmentId,teacher,numbers={},compact=false,feedback}:Props){
  const label=(id:string)=>numbers[id]?numbers[id]+'번 문항':'이전 문항';
  const [busy,setBusy]=useState(false),[data,setData]=useState<FeedbackState|null>(null);
  const [draft,setDraft]=useState(''),[error,setError]=useState(''),[refresh,setRefresh]=useState(0);
  const [requested,setRequested]=useState(false);
  const inFlight=useRef(false);

  useEffect(()=>{
    let active=true,lastStatus='',polls=0;
    async function read(){
      try{
        const response=await fetch('/api/feedback?assessmentId='+encodeURIComponent(assessmentId),{cache:'no-store'});
        if(!response.ok)throw new Error('피드백 상태를 확인하지 못했어요. 다시 확인해 주세요.');
        const next=await response.json() as FeedbackState;
        if(!active)return;
        lastStatus=next.status;setData(next);setDraft(next.content?JSON.stringify(next.content):'');setError('');
      }catch(e){if(active)setError(e instanceof Error?e.message:'기본 학습 안내를 이용해 주세요.');}
    }
    void read();
    // Only poll opened student requests, for at most two minutes.
    const timer=!teacher&&requested?setInterval(()=>{
      if(++polls>=24){clearInterval(timer);return;}
      if(['pending','review'].includes(lastStatus))void read();
    },5000):undefined;
    return()=>{active=false;if(timer)clearInterval(timer);};
  },[assessmentId,teacher,refresh,requested]);

  async function generate(){
    if(inFlight.current||!data)return;
    setRequested(true);
    if(!canGenerate(data.status)){setRefresh(n=>n+1);return;}
    inFlight.current=true;setBusy(true);setError('');
    try{
      const response=await fetch('/api/feedback',{method:'POST',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId})});
      if(!response.ok)throw new Error('피드백 요청을 처리하지 못했어요. 잠시 후 다시 요청해 주세요.');
      setRefresh(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'기본 안내를 이용하세요.');}
    finally{inFlight.current=false;setBusy(false);}
  }
  async function approve(){
    if(inFlight.current)return;
    inFlight.current=true;setBusy(true);setError('');
    try{
      const content=JSON.parse(draft);
      const response=await fetch('/api/feedback',{method:'PATCH',headers:{'Content-Type':'application/json'},body:JSON.stringify({assessmentId,content,revision:data?.revision})});
      const result=await response.json() as {error?:string};
      if(!response.ok)throw new Error(result.error||'내용을 다시 확인해 주세요.');
      setRefresh(n=>n+1);
    }catch(e){setError(e instanceof Error?e.message:'내용 확인 필요');}
    finally{inFlight.current=false;setBusy(false);}
  }
  function edit(content:GeneratedFeedback){setData(current=>current?{...current,content}:current);setDraft(JSON.stringify(content));}
  const visible=(teacher||requested||data?.status==='approved')&&data?.content;
  const basics=(feedback??[]).filter(item=>!item.correct&&!item.blank&&item.verdict!=='review');
  return <section className="panel dashboard-panel" aria-label="AI 학습 피드백">
    <h3>맞춤 학습 피드백</h3>
    {error&&<p className="alert" role="alert">{error}</p>}
    {visible?<>
      <p>{visible.summary}</p><ol>{visible.nextSteps.map((step,index)=><li key={index}>{step}</li>)}</ol>
      {!compact&&visible.items.map(item=><article key={item.questionId}><strong>{label(item.questionId)} · {data.status==='approved'?'선생님 확인 완료':'교사 확인 필요'}</strong><p>{item.explanation}</p><p>힌트: {item.hint}</p></article>)}
    </>:<p role="status">{busy?'AI 피드백을 요청하고 있어요. 잠시 기다려 주세요.':!data?'피드백을 확인하고 있어요.':!teacher&&!requested&&canGenerate(data.status)?'AI 피드백을 받고 싶다면 아래 버튼을 눌러 주세요. 기본 풀이는 아래에서 바로 볼 수 있어요.':statusMessage(data.status)}</p>}
    {!teacher&&data&&canGenerate(data.status)&&<button type="button" className="button button-primary" disabled={busy||!data} onClick={()=>void generate()}>{busy?'AI 피드백 요청 중…':requested?'AI 피드백 다시 요청하기':'AI 피드백 받기'}</button>}
    {!teacher&&data&&['review','pending'].includes(data.status)&&!visible&&!busy&&<button type="button" className="button button-outline" onClick={()=>{setRequested(true);setRefresh(n=>n+1);}}>승인 상태 새로고침</button>}
    {teacher&&data?.status==='review'&&<p className="example-notice">학생은 아직 AI 피드백을 볼 수 없습니다. 아래 ‘AI 피드백 검토·수정’을 열어 확인하고 ‘검토 완료 · 학생에게 표시’를 눌러 주세요.</p>}
    {!visible&&feedback&&<details className="basic-feedback" open><summary>바로 보는 기본 풀이 · {basics.length}문항</summary><p className="form-note">등록된 정답표와 선생님 풀이를 바탕으로 바로 제공하는 안내입니다. AI 승인과 별도로 볼 수 있어요.</p>{basics.map(item=><article key={item.id}><strong>{item.number}번 · {item.topic}</strong><p>{item.teacherGuidance||item.guidance}</p></article>)}{!basics.length&&<p>답을 적었지만 틀린 문항은 없습니다. 무응답 문항은 원래 문제를 다시 확인해 주세요.</p>}</details>}
    {teacher&&data&&!visible&&<p className="form-note">기본 풀이와 추천 연습도 이용할 수 있어요.</p>}
    {teacher&&data&&canGenerate(data.status)&&<button type="button" className="button button-outline" disabled={busy} onClick={()=>void generate()}>{busy?'확인 중…':'맞춤 피드백 생성·다시 확인'}</button>}
    {teacher&&!compact&&data?.content&&<details>
      <summary>AI 피드백 검토·수정</summary>
      <p>문제 지문과 그림이 없는 설명은 원인을 확정하지 마세요. 내용 확인 후 승인하면 학생에게 표시됩니다.</p>
      <label>종합 피드백<textarea value={data.content.summary} maxLength={700} onChange={e=>edit({...data.content!,summary:e.target.value})}/></label>
      <label>다음 학습 안내 (한 줄에 하나씩)<textarea value={data.content.nextSteps.join('\n')} onChange={e=>edit({...data.content!,nextSteps:e.target.value.split('\n')})}/></label>
      {data.content.items.map((item,index)=><div key={item.questionId}>
        <label>{label(item.questionId)} 풀이 안내<textarea maxLength={350} value={item.explanation} onChange={e=>edit({...data.content!,items:data.content!.items.map((value,i)=>i===index?{...value,explanation:e.target.value}:value)})}/></label>
        <label>{label(item.questionId)} 풀이 힌트<textarea maxLength={200} value={item.hint} onChange={e=>edit({...data.content!,items:data.content!.items.map((value,i)=>i===index?{...value,hint:e.target.value}:value)})}/></label>
      </div>)}
      <button type="button" className="button button-primary" disabled={busy} onClick={()=>void approve()}>검토 완료 · 학생에게 표시</button>
    </details>}
  </section>;
}
