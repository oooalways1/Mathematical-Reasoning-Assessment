export const clockMissions = [
  {hour:3,minute:0}, {hour:7,minute:30}, {hour:2,minute:15},
  {hour:9,minute:45}, {hour:12,minute:0}, {hour:4,minute:10},
  {hour:6,minute:50}, {hour:11,minute:5},
] as const;

export function clockLabel(hour:number,minute:number){
  return `${hour}시${minute ? ` ${minute}분` : ' 정각'}`;
}
export function clockHands(hour:number,minute:number){
  return {hour:(hour%12)*30+minute/2,minute:minute*6};
}

export type PatternValue = number|'circle'|'triangle'|'square'|'star';
export type PatternRound = {sequence:PatternValue[];choices:PatternValue[];correct:PatternValue;hint:string;explanation:string};
export function patternLabel(value:PatternValue){
  return typeof value==='number'?String(value):{circle:'동그라미',triangle:'세모',square:'네모',star:'별'}[value];
}
export function patternForRound(round:number):PatternRound{
  const index=round%8,group=Math.floor(round/8)%5;
  let sequence:PatternValue[],correct:PatternValue,hint:string,explanation:string;
  if(index<4){
    const step=[2,5,-1,10][index],start=[1+group,5+group*5,9+group,10+group*10][index];
    sequence=Array.from({length:4},(_,i)=>start+i*step);correct=start+4*step;
    hint=step>0?`옆 수로 갈 때 ${step}씩 더해 보세요.`:'하나씩 작아지는 수를 살펴보세요.';
    explanation=`${sequence.join(' → ')} 다음은 ${correct}이에요. ${step>0?`${step}씩 커지는`:'1씩 작아지는'} 규칙이에요.`;
  }else{
    const units:PatternValue[][]=[['circle','triangle'],['circle','circle','triangle'],['square','triangle','star'],['star','square','square']];
    const unit=units[index-4];sequence=Array.from({length:5},(_,i)=>unit[i%unit.length]);correct=unit[5%unit.length];
    hint=`${unit.map(patternLabel).join(' · ')}가 한 묶음이에요.`;
    explanation=`${unit.map(patternLabel).join(' → ')}가 되풀이돼요. 다음 모양은 ${patternLabel(correct)}예요.`;
  }
  const options:PatternValue[]=typeof correct==='number'?[correct,correct+1,correct+2,correct-1]:['circle','triangle','square','star'];
  const shift=round%4;
  return {sequence,correct,choices:[...options.slice(shift),...options.slice(0,shift)],hint,explanation};
}
