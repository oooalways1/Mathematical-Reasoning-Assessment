"use client";
import {useState} from 'react';
import {Ruler, Triangle, Sparkles, RotateCcw, Clock3, CircleDot, Shapes} from 'lucide-react';
import './math-playground.css';
import NotebookHeading from './notebook-heading';
import {ClockGame,SplitGame,PatternGame} from './playground-extra-games';

const targets=[30,60,90,120,150,45,135];
const pairs=[3,7,4,1,8,6,2,9,5];
export default function MathPlayground(){
 const [tab,setTab]=useState<'ruler'|'angle'|'ten'|'clock'|'split'|'pattern'>('ruler');
 const [length,setLength]=useState(5),[angle,setAngle]=useState(60),[mission,setMission]=useState(0),[round,setRound]=useState(0),[answer,setAnswer]=useState(''),[message,setMessage]=useState('');
 const point=(degrees:number,radius:number)=>({x:180+Math.cos(degrees*Math.PI/180)*radius,y:180-Math.sin(degrees*Math.PI/180)*radius});
 const end=point(angle,140),target=targets[mission%targets.length],number=pairs[round%pairs.length];
 function changeTab(next:typeof tab){setTab(next);setMessage('');}
 return <section className="container math-playground" aria-labelledby="playground-title">
  <NotebookHeading eyebrow="잠깐, 수학이랑 놀자!" title="수학 놀이터" id="playground-title" description="밀어 보고, 돌려 보고, 하나씩 맞혀 봐요."/>
  <div className="playground-tabs" aria-label="놀이 선택">{([['ruler','눈금 자',Ruler],['angle','빙글 각도기',Triangle],['ten','10 만들기',Sparkles],['clock','째깍 시계',Clock3],['split','구슬 나누기',CircleDot],['pattern','규칙 탐정',Shapes]] as const).map(([key,label,Icon])=><button type="button" key={key} aria-pressed={tab===key} onClick={()=>changeTab(key)}><Icon size={21}/>{label}</button>)}</div>
  <article className="playground-card">
   {tab==='clock'&&<ClockGame/>}
   {tab==='split'&&<SplitGame/>}
   {tab==='pattern'&&<PatternGame/>}
   {tab==='ruler'&&<><h2>연필은 몇 칸 길이일까요?</h2><p>손잡이를 움직이면 연필이 길어져요. 0부터 끝까지 눈금을 읽어 봐요.</p><div className="playground-drawing"><svg viewBox="0 0 600 190" role="img" aria-label={`연필 길이 ${length}칸`}><rect x="40" y="92" width="520" height="70" rx="8" fill="#fff3c2" stroke="#c99f32"/>{Array.from({length:51},(_,i)=><line key={i} x1={50+i*10} x2={50+i*10} y1="93" y2={i%5===0?117:105} stroke="#755d2a"/>)}{Array.from({length:11},(_,i)=><text key={i} x={50+i*50} y="143" textAnchor="middle" fill="#4b3d20" fontSize="18">{i}</text>)}<rect x="50" y="43" width={length*50-12} height="28" rx="4" fill="#6998f3"/><path d={`M${50+length*50-12} 43 L${50+length*50} 57 L${50+length*50-12} 71 Z`} fill="#d5b38a"/><line x1={50+length*50} x2={50+length*50} y1="73" y2="91" stroke="#3c68c0" strokeDasharray="3 3"/></svg></div><label className="playground-slider">연필 길이 <strong>{length}칸</strong><input aria-label="연필 길이" type="range" min="1" max="10" value={length} onChange={e=>setLength(Number(e.target.value))}/></label><div className="playground-tip">한 번 더! 연필을 7칸으로 늘렸다가, 3칸 줄여 보세요. 몇 칸이 남을까요?</div></>}
   {tab==='angle'&&<><h2>벌어진 만큼, 각도!</h2><p>파란 선을 돌려서 <strong>{target}°</strong>를 만들어 보세요.</p><div className="playground-drawing angle-drawing"><svg viewBox="0 0 360 220" role="img" aria-label={`현재 각도 ${angle}도, 목표 ${target}도`}><path d="M20 180 A160 160 0 0 1 340 180 Z" fill="#edf4ff" stroke="#9cb8e8"/>{Array.from({length:19},(_,i)=>{const a=point(i*10,160),b=point(i*10,148),t=point(i*10,130);return <g key={i}><line x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke="#647d9f"/>{i%3===0&&<text x={t.x} y={t.y+5} textAnchor="middle" fontSize="13" fill="#294569">{i*10}</text>}</g>;})}<line x1="180" y1="180" x2="340" y2="180" stroke="#2d6bd5" strokeWidth="4"/><line x1="180" y1="180" x2={end.x} y2={end.y} stroke="#2d6bd5" strokeWidth="5" strokeLinecap="round"/><circle cx={end.x} cy={end.y} r="7" fill="#2d6bd5"/><circle cx="180" cy="180" r="6" fill="#173d78"/><text x="180" y="212" textAnchor="middle" fill="#173d78" fontSize="22" fontWeight="700">{angle}°</text></svg></div><label className="playground-slider">각도<input aria-label="각도" type="range" min="0" max="180" value={angle} onChange={e=>setAngle(Number(e.target.value))}/></label><p className="playground-tip" role="status">{angle===target?'딱 맞았어요! 다음 각도에도 도전해 볼까요?':angle===90?'90°는 직각이에요. 목표 각도로 더 돌려 봐요.':angle<target?'조금 더 크게 벌려 보세요.':'조금 더 좁혀 보세요.'}</p><button className="button button-primary" onClick={()=>setMission(m=>m+1)}>다음 각도</button></>}
   {tab==='ten'&&<><h2>짝꿍 숫자를 찾아요</h2><p>두 수를 더해서 10을 만들어 보세요.</p><form onSubmit={e=>{e.preventDefault();setMessage(Number(answer)===10-number&&answer.trim()!==''?'정답! 두 수를 더하면 10이에요.':'다시 세어 볼까요? 10이 되려면 얼마나 더 필요할까요?');}}><div className="ten-equation"><strong>{number}</strong><span>+</span><input aria-label="10을 만드는 짝꿍 숫자" type="number" inputMode="numeric" min="0" max="10" required value={answer} onChange={e=>{setAnswer(e.target.value);setMessage('');}}/><span>=</span><strong>10</strong></div><div className="ten-dots" aria-label={`10개 중 ${number}개가 채워져 있어요`}>{Array.from({length:10},(_,i)=><span className={i<number?'filled':''} key={i}/>)}</div><div className="playground-actions"><button className="button button-primary" type="submit">맞혀 보기</button><button className="button button-outline" type="button" onClick={()=>{setRound(r=>r+1);setAnswer('');setMessage('');}}><RotateCcw size={17}/> 다음 문제</button></div></form><p className="playground-tip" role="status">{message||'빈 동그라미를 세면 짝꿍 숫자를 찾을 수 있어요.'}</p></>}
  </article>
 </section>;
}
