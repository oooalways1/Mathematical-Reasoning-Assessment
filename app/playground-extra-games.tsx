"use client";
import {useState} from 'react';
import {ArrowLeft,ArrowRight,Check,ChevronRight,Circle,Lightbulb,RotateCcw,Square,Star,Triangle} from 'lucide-react';
import {clockHands,clockLabel,clockMissions,patternForRound,patternLabel,type PatternValue} from '@/lib/playground-games';

export function ClockGame(){
 const [hour,setHour]=useState(1),[minute,setMinute]=useState(0),[mission,setMission]=useState(0),[free,setFree]=useState(false),[checked,setChecked]=useState(false),[solved,setSolved]=useState(false);
 const target=clockMissions[mission%clockMissions.length],hands=clockHands(hour,minute),correct=hour===target.hour&&minute===target.minute;
 function move(change:()=>void){change();setChecked(false);}
 function next(){setMission(m=>m+1);setChecked(false);setSolved(false);}
 return <><div className="playground-game-heading"><span className="playground-game-tag">시간 탐험</span><h2>째깍째깍, 몇 시일까요?</h2><p>{free?'바늘을 움직이며 시간이 어떻게 달라지는지 살펴봐요.':<><strong>{clockLabel(target.hour,target.minute)}</strong>가 되도록 두 바늘을 움직여 보세요.</>}</p></div>
  <div className="playground-mode" aria-label="시계 놀이 방법"><button type="button" aria-pressed={!free} onClick={()=>{setFree(false);setChecked(false);}}>시간 맞추기</button><button type="button" aria-pressed={free} onClick={()=>{setFree(true);setChecked(false);}}>자유롭게 돌리기</button></div>
  <div className="clock-game-layout"><div className="playground-clock"><svg viewBox="0 0 320 320" role="img" aria-label={`시계 ${clockLabel(hour,minute)}`}><circle cx="160" cy="160" r="150" fill="#f1f7ff"/><circle cx="160" cy="160" r="135" fill="#fff" stroke="#9abbe9" strokeWidth="3"/>{Array.from({length:60},(_,i)=><line key={i} x1="160" y1={i%5===0?31:32} x2="160" y2={i%5===0?44:37} transform={`rotate(${i*6} 160 160)`} stroke={i%5===0?'#335c96':'#aec3df'} strokeWidth={i%5===0?3:1}/>)}{Array.from({length:12},(_,i)=>{const value=i+1,radians=value*Math.PI/6;return <text key={value} x={160+Math.sin(radians)*100} y={168-Math.cos(radians)*100} textAnchor="middle" fontSize="23" fontWeight="700" fill="#244571">{value}</text>;})}<line x1="160" y1="160" x2="160" y2="95" transform={`rotate(${hands.hour} 160 160)`} stroke="#db7531" strokeWidth="10" strokeLinecap="round"/><line x1="160" y1="160" x2="160" y2="63" transform={`rotate(${hands.minute} 160 160)`} stroke="#3475d4" strokeWidth="6" strokeLinecap="round"/><circle cx="160" cy="160" r="9" fill="#254d85"/></svg><output className="clock-digital" aria-live="polite">{clockLabel(hour,minute)}</output></div>
  <div className="clock-game-controls"><label className="playground-slider clock-hour">짧은 바늘 · 시 <strong>{hour}시</strong><input aria-label="시계 시" type="range" min="1" max="12" value={hour} onChange={e=>move(()=>setHour(Number(e.target.value)))}/></label><label className="playground-slider">긴 바늘 · 분 <strong>{minute}분</strong><input aria-label="시계 분" type="range" min="0" max="55" step="5" value={minute} onChange={e=>move(()=>setMinute(Number(e.target.value)))}/></label><div className="playground-tip">긴 바늘이 숫자에서 다음 숫자로 가면 5분!<br/>30분은 긴 바늘이 6을 가리켜요.</div></div></div>
  {!free&&<><div className="playground-actions"><button type="button" className="button button-primary" onClick={()=>{setChecked(true);if(correct)setSolved(true);}}><Check size={18}/>시간 확인</button><button type="button" className="button button-outline" onClick={next}>다음 시간<ChevronRight size={18}/></button></div><p className={`playground-game-message${checked&&correct?' success':''}`} role="status">{checked?(correct?'딱 맞았어요! 시계 읽기 성공!':`다시 살펴봐요. ${hour!==target.hour?'짧은 바늘의 시':'긴 바늘의 분'}를 바꿔 보세요.`):solved?'멋져요! 바늘을 더 움직여 보거나 다음 시간에 도전해요.':'시와 분을 맞춘 뒤 시간 확인을 눌러요.'}</p></>}
 </>;
}

export function SplitGame(){
 const [total,setTotal]=useState(10),[left,setLeft]=useState(5);
 const right=total-left;
 function choose(value:number){setTotal(value);setLeft(Math.floor(value/2));}
 return <><div className="playground-game-heading"><span className="playground-game-tag">수 감각 놀이</span><h2>구슬을 나누고 모아요</h2><p>구슬을 누르면 반대 바구니로 옮겨져요. 모두 몇 개인지 살펴봐요.</p></div><div className="playground-mode" aria-label="전체 구슬 수">{[5,10,20].map(value=><button type="button" aria-pressed={total===value} key={value} onClick={()=>choose(value)}>{value}개로 놀기</button>)}</div>
  <div className="split-equation" aria-live="polite"><strong className="split-blue">{left}</strong><span>+</span><strong className="split-coral">{right}</strong><span>=</span><strong>{total}</strong></div>
  <div className="split-baskets">{([{side:'왼쪽',count:left,other:'오른쪽',direction:-1},{side:'오른쪽',count:right,other:'왼쪽',direction:1}]).map(basket=><div className={`split-basket ${basket.direction<0?'blue':'coral'}`} key={basket.side}><h3>{basket.side} 바구니 <strong>{basket.count}개</strong></h3><div className="split-marbles" role="group" aria-label={`${basket.side} 바구니 구슬`}>{Array.from({length:basket.count},(_,i)=><button type="button" key={i} aria-label={`${basket.side} ${i+1}번째 구슬을 ${basket.other}으로 옮기기`} onClick={()=>setLeft(n=>Math.max(0,Math.min(total,n+basket.direction)))}><span/></button>)}{basket.count===0&&<p className="split-empty">여기는 비었어요.<br/>다른 쪽에서 구슬을 옮겨 봐요.</p>}</div></div>)}</div>
  <div className="playground-actions"><button type="button" className="button button-outline" disabled={right===0} onClick={()=>setLeft(n=>n+1)}><ArrowLeft size={19}/>왼쪽으로 1개</button><button type="button" className="button button-outline" disabled={left===0} onClick={()=>setLeft(n=>n-1)}>오른쪽으로 1개<ArrowRight size={19}/></button></div>
  <label className="playground-slider split-slider">손잡이로도 나눠 봐요<input aria-label="왼쪽 구슬 수" type="range" min="0" max={total} value={left} onChange={e=>setLeft(Number(e.target.value))}/></label><p className="playground-tip">옮겨도 전체 구슬은 {total}개예요. {total}을 만드는 다른 두 수도 찾아볼까요?</p>
 </>;
}

function PatternTile({value}:{value:PatternValue}){
 if(typeof value==='number')return <span>{value}</span>;
 const Icon={circle:Circle,triangle:Triangle,square:Square,star:Star}[value];
 return <Icon className={`pattern-shape ${value}`} size={34} fill="currentColor" aria-hidden="true"/>;
}
export function PatternGame(){
 const [round,setRound]=useState(0),[selected,setSelected]=useState<PatternValue|null>(null),[hint,setHint]=useState(false),[streak,setStreak]=useState(0),[solved,setSolved]=useState(false);
 const task=patternForRound(round),correct=selected===task.correct;
 function pick(value:PatternValue){setSelected(value);if(value===task.correct&&!solved){setStreak(n=>n+1);setSolved(true);}}
 function next(){setRound(n=>n+1);setSelected(null);setHint(false);setSolved(false);}
 return <><div className="playground-game-heading"><span className="playground-game-tag">규칙 탐정</span><h2>다음에는 무엇이 올까요?</h2><p>숫자와 모양이 이어지는 규칙을 찾아요.</p></div><div className="pattern-score"><Star size={18}/>찾아낸 규칙 <strong>{streak}개</strong></div>
  <div className="pattern-sequence" role="group" aria-label="규칙을 찾아볼 순서">{task.sequence.map((value,i)=><span className="pattern-tile" role="img" aria-label={`${i+1}번째 ${patternLabel(value)}`} key={i}><PatternTile value={value}/></span>)}<span className="pattern-tile mystery" aria-label="다음에 올 것">?</span></div>
  <div className="pattern-choices" aria-label="다음에 올 답 고르기">{task.choices.map(value=><button type="button" key={value} aria-label={`답 ${patternLabel(value)}`} aria-pressed={selected===value} className={selected===value?(correct?'correct':'retry'):''} onClick={()=>pick(value)}><PatternTile value={value}/>{typeof value!=='number'&&<small>{patternLabel(value)}</small>}</button>)}</div>
  <p className={`playground-game-message${correct?' success':''}`} role="status">{selected===null?'아래에서 이어질 숫자나 모양을 골라요.':correct?`찾았어요! ${task.explanation}`:'다시 살펴봐요. 바로 앞과 어떻게 달라지는지 비교해 볼까요?'}</p><div className="playground-actions"><button type="button" className="button button-outline" onClick={()=>setHint(h=>!h)} aria-expanded={hint}><Lightbulb size={18}/>{hint?'힌트 접기':'힌트 보기'}</button><button type="button" className="button button-primary" onClick={next}><RotateCcw size={18}/>다음 규칙</button></div>{hint&&<p className="playground-tip">{task.hint}</p>}
 </>;
}
