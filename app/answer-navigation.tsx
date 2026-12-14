"use client";

import { useState } from "react";
import { Check, ChevronDown, CircleCheck, RefreshCw, Search } from "lucide-react";
import type { PublicEvaluation } from "@/lib/evaluations";

export function PaperPicker({ forms, selected, disabled, loading, choose, reload }: {
  forms: PublicEvaluation[];
  selected: string;
  disabled: boolean;
  loading: boolean;
  choose: (id: string) => void;
  reload: () => void;
}) {
  const [query, setQuery] = useState("");
  const searchable = forms.length > 6;
  const papers = forms.filter(f => !searchable || (f.title + " " + f.code).toLowerCase().includes(query.trim().toLowerCase()))
    .sort((a,b) => Number(b.code === "기본검사") - Number(a.code === "기본검사"));
  return <section className="paper-shelf panel" aria-label="평가 고르기">
    <div className="shelf-title">
      <h2>검사지를 골라요</h2>
      <button type="button" disabled={disabled||loading} onClick={()=>{setQuery("");reload();}}>
        <RefreshCw size={16}/> 새로고침
      </button>
    </div>
    {searchable && <label className="paper-search"><Search size={18}/>
      <input type="search" placeholder="검사지 이름이나 이름표 검색" aria-label="검사지 검색" value={query} onChange={e=>setQuery(e.target.value)}/>
    </label>}
    {loading ? <p role="status">검사지를 불러오고 있어요.</p> : !forms.length ?
      <p>아직 공개된 검사가 없어요. 선생님께 물어보세요.</p> :
      !papers.length ? <p role="status">다른 이름으로 찾아보세요.</p> :
      <div className="paper-list">{papers.map(f=>{
        const active = f.id === selected;
        return <button key={f.id} type="button" disabled={disabled} aria-pressed={active}
          onClick={()=>{if(!active)choose(f.id);setQuery("");}}>
          <span><b>{f.code === "기본검사" ? "기본검사" : "선생님 검사"}</b> {f.items.length}문항</span>
          <strong>{f.title}</strong>
          {f.code !== "기본검사" && <small>이름표 · {f.code}</small>}
          {active && <CircleCheck size={23} aria-label="선택됨"/>}
        </button>
      })}</div>}
  </section>
}

export function AnswerProgress({items, answers, disabled}:{
  items: {id:string;number:number;type:string;leftOptions?:string[]}[];
  answers: Record<string,string>;
  disabled:boolean;
}) {
  const [expanded,setExpanded]=useState(false);
  const complete=items.map(q=>{
    const value=answers[q.id]?.trim();
    return !!value && (q.type!=="matching" || value.split(",").length===q.leftOptions?.length);
  });
  const done=complete.filter(Boolean).length;
  const blank=complete.indexOf(false);
  function jump(index:number){
    setExpanded(false);
    const row=document.getElementById("answer-row-"+index);
    const fields=Array.from(row?.querySelectorAll("select")??[]);
    const field=fields.find(f=>!f.value.trim())??row?.querySelector<HTMLElement>("input,select,button[aria-pressed=true]")??row?.querySelector("button");
    requestAnimationFrame(()=>{
      row?.scrollIntoView({block:"center"});
      field?.focus({preventScroll:true});
    });
  }
  return <div className="answer-compass" onKeyDown={e=>{if(e.key==="Escape")setExpanded(false);}}>
    <div className="compass-bar">
      <div><strong>{done} / {items.length}</strong> 입력
        <progress aria-label="답안 입력 진행률" value={done} max={items.length}/>
      </div>
      {blank>=0 ? <button type="button" disabled={disabled} onClick={()=>jump(blank)}>빈칸 찾기 · {items.length-done}</button>
        : <span><Check size={17}/> 모두 입력</span>}
      <button type="button" disabled={disabled} aria-expanded={expanded} onClick={()=>setExpanded(!expanded)}>문항 이동 <ChevronDown size={16}/></button>
    </div>
    {expanded && <div className="compass-grid">{items.map((q,i)=>
      <button key={q.id} type="button" disabled={disabled} data-done={complete[i]} aria-label={q.number+"번 "+(complete[i]?"입력함":"빈칸")} onClick={()=>jump(i)}>
        {q.number}{complete[i]&&<Check size={13}/>}
      </button>)}</div>}
  </div>
}
