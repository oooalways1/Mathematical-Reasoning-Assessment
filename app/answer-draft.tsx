"use client";
import {useEffect,useState} from 'react';
type Draft={answers:Record<string,string>;savedAt:string};
export function draftKey(student:string,form:string,version:string){return ['math-draft-v1',student,form,version].map(encodeURIComponent).join(':');}
export default function AnswerDraft({studentId,formId,version,answers,active,completed,restore}:{studentId:string;formId:string;version:string;answers:Record<string,string>;active:boolean;completed:boolean;restore:(answers:Record<string,string>)=>void}){
 const key=draftKey(studentId,formId,version);
 const [draft,setDraft]=useState<Draft|null>(null),[checked,setChecked]=useState(false),[message,setMessage]=useState('');
 useEffect(()=>{try{const raw=localStorage.getItem(key);if(raw){const d=JSON.parse(raw);if(d&&typeof d.savedAt==='string'&&d.answers&&typeof d.answers==='object'&&!Array.isArray(d.answers)&&Object.values(d.answers).every(v=>typeof v==='string')&&Date.now()-Date.parse(d.savedAt)<30*86400000)setDraft(d);else localStorage.removeItem(key);}}catch{setMessage('이 브라우저에서는 임시저장을 사용할 수 없어요.');}setChecked(true);},[key]);
 useEffect(()=>{
  if(completed){try{localStorage.removeItem(key);}catch{}return;}
  if(!checked||!active||draft)return;
  const timer=setTimeout(()=>{try{localStorage.setItem(key,JSON.stringify({answers,savedAt:new Date().toISOString()}));setMessage('이 기기에 답안을 임시저장했어요.');}catch{setMessage('임시저장 공간이 부족해요. 답안을 제출해 주세요.');}},400);
  return()=>clearTimeout(timer);
 },[key,answers,active,completed,checked,draft]);
 if(completed)return null;
 return <aside className="draft-notice" aria-label="답안 임시저장">{draft?<><strong>이어서 입력할 답안이 있어요.</strong><p>{new Date(draft.savedAt).toLocaleString('ko-KR')} · 이 기기에서 저장</p><div className="button-row"><button className="button button-primary" onClick={()=>{restore(draft.answers);setDraft(null);}}>이어서 입력</button><button className="button button-outline" onClick={()=>{try{localStorage.removeItem(key);}catch{}setDraft(null);setMessage('새 답안을 입력해요.');}}>새로 시작</button></div></>:<small role="status">{message||'직접 입력한 답안은 이 기기에 30일간 임시저장돼요.'}</small>}</aside>;
}
