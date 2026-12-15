"use client";
import { useEffect, useRef, useState } from 'react';
import { ArrowRight, ClipboardList, FileUp, ScanLine } from 'lucide-react';
import { GRADES, questionBlueprints, type Grade } from '@/lib/diagnosis-blueprint';
import type { DiagnosisResult, StudentProfile } from '@/lib/diagnosis-model';
import { readAnswerFiles, type ScanResult } from '@/lib/scan-answers';
import type { PortalPage } from './student-portal';
import {PaperPicker,AnswerProgress} from './answer-navigation';
import AnswerDraft,{draftKey} from './answer-draft';
import LearningJourney from './learning-journey';
import NotebookHeading from './notebook-heading';
import { evaluationLabel,itemTypeLabel, type PublicEvaluation } from '@/lib/evaluations';
import MatchingAnswer from './matching-answer';
import ScanAnswerReview from './scan-answer-review';
import {confirmScanAnswers,isScanAnswerReviewed,scanReviewSummary,type ReviewedAnswers} from '@/lib/scan-review';

export default function Diagnosis({ student, initialGrade, sessionLoading, onNavigate }: { student: StudentProfile | null; initialGrade: Grade; sessionLoading: boolean; onNavigate: (page: PortalPage) => void }) {
  const [previewGrade, setPreviewGrade] = useState(initialGrade);
  const grade = student?.grade ?? previewGrade;
  const [method, setMethod] = useState<'manual' | 'scan' | null>(null);
  const [answers, setAnswers] = useState<Record<string, string>>({});
  const [forms,setForms]=useState<PublicEvaluation[]>([]),[formId,setFormId]=useState(''),[refresh,setRefresh]=useState(0),[loadingForms,setLoadingForms]=useState(false);
  const chosen=forms.find(form=>form.id===formId);
  const status=chosen?{ready:true,keyVersion:chosen.version}:null;
  const [error, setError] = useState(''), [busy, setBusy] = useState(false), [submitting, setSubmitting] = useState(false);
  const [progress, setProgress] = useState(''), [scan, setScan] = useState<ScanResult | null>(null);
  const [files, setFiles] = useState<File[]>([]), [confirmed, setConfirmed] = useState(false);
  const [reviewed,setReviewed]=useState<ReviewedAnswers>({});
  const [result, setResult] = useState<DiagnosisResult | null>(null);
  const scanAudit=useRef<{initialAnswers:Record<string,string>;edits:{id:string;before:string;after:string;at:string}[]}>({initialAnswers:{},edits:[]});
  const [archiveNotice,setArchiveNotice]=useState('');
  const abortRef = useRef<AbortController | null>(null), postingRef = useRef(false);
  const items = student ? chosen?.items ?? [] : questionBlueprints[grade];
  const count=items.length;
  const answered = items.filter(item => answers[item.id]?.trim()).length;
  const reviewSummary=scanReviewSummary(items,answers,reviewed);
  useEffect(() => {
    let active=true;setForms([]);setFormId('');setAnswers({});setMethod(null);setScan(null);setConfirmed(false);setReviewed({});setFiles([]);setError('');
    if(student){setLoadingForms(true);fetch('/api/diagnosis/status',{cache:'no-store'}).then(async response=>{
      const data=await response.json() as {evaluations:PublicEvaluation[];error?:string};
      if(!response.ok)throw new Error(data.error||'평가 목록을 불러오지 못했습니다.');
      if(active){setForms(data.evaluations);if(data.evaluations.length===1)setFormId(data.evaluations[0].id);}
    }).catch(e=>{if(active)setError(e.message);}).finally(()=>{if(active)setLoadingForms(false);});}
    return()=>{active=false;};
  },[student?.id,refresh]);
  function chooseForm(id:string){if(answered&&!window.confirm('평가를 바꾸면 입력한 답안이 지워집니다. 바꿀까요?'))return;abortRef.current?.abort();setFormId(id);setAnswers({});setMethod(null);setScan(null);setConfirmed(false);setReviewed({});setFiles([]);setError('');}
  function chooseMethod(next:'manual'|'scan'){
    if(method===next)return;
    if(answered&&!window.confirm('입력 방법을 바꾸면 현재 답안과 확인 표시가 지워집니다. 바꿀까요?'))return;
    setMethod(next);setAnswers({});setScan(null);setReviewed({});setConfirmed(false);setFiles([]);setError('');
  }
  function changeAnswer(id:string,value:string){
    scanAudit.current.edits.push({id,before:answers[id]??'',after:value,at:new Date().toISOString()});
    setAnswers(previous=>({...previous,[id]:value}));setReviewed(previous=>{const next={...previous};delete next[id];return next;});setConfirmed(false);
  }
  function reviewAnswer(id:string,blank:boolean){
    const item=items.find(item=>item.id===id);if(!item)return;
    const done=isScanAnswerReviewed(item,answers,reviewed);
    setReviewed(previous=>{const next={...previous};if(done)delete next[id];else next[id]={value:answers[id]??'',blank};return next;});setConfirmed(false);
  }
  useEffect(() => () => abortRef.current?.abort(), []);
  useEffect(() => {
    if (!answered || result) return;
    const warn = (event: BeforeUnloadEvent) => { event.preventDefault(); event.returnValue = ''; };
    window.addEventListener('beforeunload', warn); return () => window.removeEventListener('beforeunload', warn);
  }, [answered, result]);
  async function recognize() {
    if (busy) return;
    if(scan&&answered&&!window.confirm('다시 인식하면 수정한 답과 확인 표시가 지워집니다. 다시 읽을까요?'))return;
    setError(''); setBusy(true); setConfirmed(false); setScan(null);setAnswers({});setReviewed({});
    const controller = new AbortController(); abortRef.current = controller;
    try {
      const data = await readAnswerFiles(files, grade, setProgress, controller.signal, items);
      if (!controller.signal.aborted) { scanAudit.current={initialAnswers:{...data.answers},edits:[]};setScan(data); setAnswers(data.answers); }
    } catch (error) { if (!controller.signal.aborted) setError(error instanceof Error ? error.message : '답안을 읽지 못했어요. 수동 입력을 이용해 주세요.'); }
    finally { if (abortRef.current === controller) { setBusy(false); setProgress(''); abortRef.current = null; } }
  }
  async function submit() {
    if (postingRef.current) return;
    if (!student) { onNavigate('login'); return; }
    if (!status?.ready || !status.keyVersion) { setError('참여할 평가 유형을 선택해 주세요.'); return; }
    if (method === 'scan' && (!scan || !reviewSummary.ready || !confirmed)) { setError('모든 문항을 원본과 비교하고, 빈칸도 확인한 뒤 최종 확인해 주세요.'); return; }
    postingRef.current = true; setSubmitting(true); setError('');
    try {
      const response = await fetch('/api/diagnosis', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ evidence:method==='scan'?{...scanAudit.current,text:scan?.text,reviewed,files:files.map(f=>({name:f.name,size:f.size,type:f.type}))}:undefined,answers: Object.fromEntries(items.map(item => [item.id, answers[item.id] ?? ''])), method, formId: chosen?.id, keyVersion: status.keyVersion }) });
      const data = await response.json() as { result: DiagnosisResult; error?: string }; if (!response.ok) throw new Error(data.error || '결과를 저장하지 못했어요.');
      if(method==='scan'){const eligible=files.filter(f=>f.size<=2*1024*1024);const excluded=files.length-eligible.length;if(eligible.length){try{const form=new FormData();for(const file of eligible)form.append('files',file);const archive=await fetch('/api/assessment-files?assessmentId='+encodeURIComponent(data.result.id),{method:'POST',body:form});const saved=await archive.json() as {error?:string};if(!archive.ok)throw new Error(saved.error);setArchiveNotice(`원본 ${eligible.length}개를 보관했습니다.${excluded?' 2MB를 넘는 '+excluded+'개 파일은 보관되지 않았습니다. 원본을 별도로 보관하세요.':''}`);}catch(e){setArchiveNotice('채점은 저장됐지만 원본 보관에 실패했습니다. 원본을 별도로 보관하세요. '+(e instanceof Error?e.message:''));}}else setArchiveNotice('채점과 수정 이력은 저장됐습니다. 원본은 파일당 2MB 한도를 넘어 보관되지 않았습니다. 별도로 보관하세요.');}try{localStorage.removeItem(draftKey(student.id,chosen!.id,chosen!.version));}catch{}setResult(data.result);
    } catch (error) { setError(error instanceof Error ? error.message : '결과를 저장하지 못했어요.'); }
    finally { postingRef.current = false; setSubmitting(false); }
  }
  if (sessionLoading) return <section className="container diagnosis-content"><p role="status">가입한 학년을 확인하고 있어요.</p></section>;
  if (result && student) return <section className="container diagnosis-content"><p className="success-message" role="status">채점과 저장이 완료됐어요. {archiveNotice} 오답과 무응답을 구분해서 확인해 보세요.</p><LearningJourney student={student} initialResultId={result.id} onDiagnose={() => { setResult(null); setAnswers({}); setMethod(null); setScan(null); setReviewed({}); setConfirmed(false); setFiles([]); setRefresh(value=>value+1); }}/></section>;
  return <section className="container diagnosis-content">
    <NotebookHeading eyebrow="수학 탐험 · 진단하기" title={student ? `${student.name}님의 ${grade}학년 진단` : '우리 학년의 진단을 시작해요.'} description={student ? '종이 검사지와 같은 이름을 찾고 답을 입력해요.' : '회원가입 또는 로그인하면 가입한 학년으로 진단할 수 있어요.'}/>
    {!student && <><div className="button-row"><button className="button button-primary" onClick={() => onNavigate('login')}>로그인</button><button className="button button-outline" onClick={() => onNavigate('signup')}>회원가입</button></div><fieldset className="grade-grid"><legend>학년별 답안 미리보기</legend>{GRADES.map(value => <label key={value} className={`grade-card ${grade === value ? 'selected' : ''}`}><input type="radio" name="preview-grade" checked={grade === value} onChange={() => { setPreviewGrade(value); setAnswers({}); setScan(null); }}/><strong>{value}학년</strong></label>)}</fieldset></>}
    {student && <p className="muted">{student.schoolName ?? "학교 미지정 · 선생님께 학교 배정을 요청해 주세요."} {student.schoolRegion}</p>}
    {student && <PaperPicker forms={forms} selected={formId} disabled={busy||submitting} loading={loadingForms}
      choose={chooseForm} reload={()=>{if(!answered||window.confirm('입력한 답안이 지워집니다. 목록을 다시 불러올까요?'))setRefresh(n=>n+1);}}/>}
    {student&&chosen&&<AnswerDraft key={student.id+chosen.id+chosen.version} studentId={student.id} formId={chosen.id} version={chosen.version} answers={answers} active={method==="manual"} completed={!!result} restore={saved=>{setAnswers(Object.fromEntries(chosen.items.filter(i=>typeof saved[i.id]==="string").map(i=>[i.id,saved[i.id]])));setMethod("manual");setError("");}}/>}
    {(!student||chosen)&&<><div className="diagnosis-status"><span className="badge">{grade}학년{count>0?' · 총 '+count+'문항':''}</span>{chosen&&<strong>{chosen.code==="기본검사"?chosen.title:evaluationLabel(chosen)}</strong>}{(!student||chosen)&&<a className="text-button" href={'/answer-sheet?grade='+grade+(chosen?'&formId='+encodeURIComponent(chosen.id):'')} target="_blank" rel="noreferrer">이 평가 답안지 인쇄</a>}</div>
    <div className="submission-methods" aria-label="답안 제출 방법">
      <button disabled={busy || submitting || !!student && !chosen} className={`panel method-card ${method === 'manual' ? 'selected' : ''}`} aria-pressed={method === 'manual'} onClick={() => chooseMethod('manual')}><ClipboardList size={30}/><small>방법 1</small><h2>직접 답안 입력</h2><p>보기 번호를 누르거나 답을 써요.</p></button>
      <button disabled={busy || submitting || !!student && !chosen} className={`panel method-card ${method === 'scan' ? 'selected' : ''}`} aria-pressed={method === 'scan'} onClick={() => chooseMethod('scan')}><ScanLine size={30}/><small>방법 2</small><h2>파일로 답안 인식</h2><p>PDF나 사진을 올리고 읽어 낸 답을 확인해요.</p></button>
    </div>
    </>}
    {method==='scan'&&<div className="panel scan-panel">
      <p className="eyebrow">1단계 · 파일을 읽어요</p><h2>답안지 파일을 선택해요.</h2>
      <p>문항 번호와 답이 한 줄씩 적힌 답안지를 사용하세요. 예: <b>1: ②</b>, <b>2: 15</b>. 인식한 답을 임시로 채운 뒤, 학생이나 선생님이 원본을 보며 고쳐요.</p>
      <p>손글씨는 틀리게 읽거나 다른 문항에 입력될 수 있어요. 다음 단계에서 모든 문항을 원본과 비교해요.</p>
      <label className="file-picker"><FileUp size={27}/><span>PDF · JPG · PNG 선택</span><input aria-label="답안지 파일 선택" type="file" multiple accept="application/pdf,image/jpeg,image/png,.pdf,.jpg,.jpeg,.png" disabled={busy||submitting} onChange={event=>{setFiles(Array.from(event.target.files??[]));setScan(null);setAnswers({});setReviewed({});setConfirmed(false);setError('');}}/></label>
      <small>총 20MB 이하 · 최대 8개 파일 / 8쪽 · 무료 OCR · API 키 없이 기기 안에서 인식해요. 제출 후 원본은 파일당 2MB·제출별 8MB 한도 내 보관해요. 초과 파일은 별도 보관하세요.</small>
      <p>{files.map(file=>file.name).join(', ')}</p><div className="button-row"><button className="button button-primary" disabled={!files.length||busy||submitting} onClick={()=>void recognize()}>{busy?'답안 인식 중…':scan?'파일 다시 인식하기':'파일 읽고 답안칸 채우기'}</button>{busy&&<button className="button button-outline" onClick={()=>abortRef.current?.abort()}>인식 취소</button>}</div>
      {progress&&<p role="status">{progress}</p>}{scan&&<p className="form-note" role="status">{scan.pages}쪽을 읽고 {Object.keys(scan.answers).length}/{count}문항에 임시 답을 채웠어요. 아래에서 모든 문항을 원본과 비교해 주세요.</p>}
    </div>}
    {method==='scan'&&scan&&<ScanAnswerReview key={formId} scan={scan} items={items} answers={answers} reviewed={reviewed} disabled={busy||submitting} onChange={changeAnswer} onReview={reviewAnswer} onReviewMany={ids=>{setReviewed(previous=>confirmScanAnswers(items,answers,previous,ids));setConfirmed(false);}}/>}
    {method&&(method==='manual'||scan)&&<div className="panel numbered-answer-panel">
      <div className="section-heading"><h2>{method==='scan'?'3단계 · 최종 확인 후 채점해요.':'문항 번호에 맞게 답을 입력해요.'}</h2>{method==='scan'&&<span>{answered} / {count} 입력</span>}</div>
      {method==='manual'&&<><p className="muted">고른 번호를 다시 누르면 지워져요. 답이 여러 개면 쉼표로 나눠 써요.</p><AnswerProgress items={items} answers={answers} disabled={busy||submitting}/><div className="numbered-answers">{items.map((item,index) => <div id={"answer-row-"+index} className={`numbered-answer-item ${item.type==='matching'?'is-matching':''}`} key={item.id}><span><b>{item.number}번</b><small>{itemTypeLabel(item.type)}</small>{'answerInstructions' in item&&item.answerInstructions&&<small>{String(item.answerInstructions)}</small>}</span>{item.type==='matching'?<MatchingAnswer number={item.number} leftOptions={item.leftOptions} rightOptions={item.rightOptions} value={answers[item.id]??''} disabled={busy||submitting} onChange={value=>{setAnswers(previous=>({...previous,[item.id]:value}));setConfirmed(false);}}/>:item.type === 'choice' && !('multiple' in item&&item.multiple) ? <div role="group" aria-label={item.number+'번 답'} className="quick-choice">{Array.from({length:'choiceCount' in item ? item.choiceCount : 4},(_,i)=>String(i+1)).map(value=>
          <button key={value} type="button" aria-label={item.number+'번 답 '+value+'번'} aria-pressed={answers[item.id]===value} disabled={busy||submitting}
            onClick={()=>setAnswers(previous=>({...previous,[item.id]:previous[item.id]===value?'':value}))}>{value}</button>)}</div> : <input aria-label={`${item.number}번 답`} maxLength={100} value={answers[item.id] ?? ''} disabled={busy || submitting} placeholder="답 입력" onChange={event => { setAnswers(previous => ({ ...previous, [item.id]: event.target.value })); setConfirmed(false); }}/>}</div>)}</div></>}
      {method==='scan'&&<><label className="check-note"><input type="checkbox" checked={confirmed} disabled={!scan||busy||submitting||!reviewSummary.ready} onChange={event=>setConfirmed(event.target.checked)}/>학생 또는 선생님이 {count}문항을 원본과 비교하고 수정했어요. 확인한 답으로 채점할게요.</label>{!reviewSummary.ready&&<p className="form-note" role="status">아직 {reviewSummary.remaining}문항을 확인하지 않았어요. 위에서 답을 확인하거나, 원본도 빈칸인지 표시해 주세요.</p>}</>}
      {method==="scan"&&answered<count&&<p className="form-note">아직 답을 입력하지 않은 문항이 {count-answered}개 있어요.</p>}
      <button className="button button-primary button-block" disabled={busy||submitting||(student?!status?.ready:false)||(method==='scan'&&(!scan||!reviewSummary.ready||!confirmed))} onClick={()=>void submit()}>{submitting?'채점하고 저장하는 중…':student?'제출하고 자동 채점하기':'로그인하고 제출하기'} <ArrowRight size={18}/></button>
    </div>}
    {error && <p className="alert" role="alert">{error}</p>}
  </section>;
}
