import type {DiagnosisResult} from './diagnosis-model';
import {questionBlueprints} from './diagnosis-blueprint';
import {getSkillGuide} from './skill-guides';
import {diagnosticCoaching} from './adaptive-feedback';
import {feedbackCatalogStats} from './feedback-applicability';
import {responseMetrics} from './result-metrics';
export type PreparedFeedback={source:'prepared';catalog:typeof feedbackCatalogStats;summary:string;nextSteps:string[];items:{questionId:string;number:number;topic:string;outcome:'correct'|'incorrect'|'unanswered'|'review';caseId:string;message:string;explanation:string;hint:string;steps:string[]}[]};
/** Select stored guidance only; no network, model, approval, or usage reservation. */
export function preparedFeedback(result:DiagnosisResult,previous?:DiagnosisResult):PreparedFeedback{
 const feedback=result.feedback??[],m=responseMetrics(feedback);
 if(!feedback.length)return {source:'prepared',catalog:feedbackCatalogStats,summary:'이전 진단에는 문항별 채점 정보가 없어 맞춤 풀이를 만들 수 없어요.',nextSteps:['원래 검사지와 결과를 선생님과 함께 확인해 주세요.'],items:[]};
 const nextSteps=[...(m.unanswered?['무응답 문항은 원래 답안에 답이 있는지 먼저 확인해요.']:[]),...(m.incorrect?['다시 풀 문항의 안내를 읽고 관련 연습을 한 문제씩 해 봐요.']:[]),...(m.pending?['채점 확인이 필요한 답은 선생님과 함께 살펴봐요.']:[]),...(!m.incorrect&&!m.unanswered&&!m.pending?['잘 해결한 문제의 풀이를 말로 설명해 봐요.']:[])];
 return {source:'prepared',catalog:feedbackCatalogStats,summary:`${feedback.length}문항 중 정답 ${m.correct}개, 오답 ${m.incorrect}개, 무응답 ${m.unanswered}개${m.pending?`, 채점 확인 ${m.pending}개`:''}예요.`,nextSteps,items:feedback.map(item=>{
  // Match a trusted learning objective exactly. Never infer it from a custom question number.
  const blueprint=questionBlueprints[result.grade].find(candidate=>candidate.topic===item.topic&&candidate.domain===item.domain);
  const skill=blueprint?getSkillGuide(blueprint):!item.custom?item.skill:undefined;
  const coaching=skill?diagnosticCoaching({...item,id:blueprint?.id??item.id,skill},skill,{previous:previous?.feedback?.find(v=>v.id===item.id),method:result.submissionMethod,seed:`${result.id}:${item.id}`}):undefined;
  const outcome=item.blank?'unanswered':item.verdict==='review'?'review':item.correct?'correct':'incorrect';
  return {questionId:item.id,number:item.number,topic:item.topic,outcome,caseId:coaching?.caseId??`registered-${outcome}`,message:outcome==='review'?'답의 표현을 확인해야 해요. 채점이 확정되기 전에는 정답·오답을 단정하지 않아요.':coaching?.message??(outcome==='unanswered'?'답이 비어 있어요. 입력 누락인지, 아직 풀지 않은 문제인지 확인해요.':outcome==='correct'?'잘 해결했어요. 풀이 방법을 설명해 보세요.':'답이 등록된 정답과 달라요. 문제의 조건과 풀이를 다시 살펴봐요.'),explanation:item.teacherGuidance||item.guidance||'원래 문제의 조건과 등록된 정답을 함께 확인해 주세요.',hint:coaching?.nextStep??(item.practice.enabled!==false?item.practice.hint:'원래 검사지와 풀이 안내를 나란히 놓고 확인해요.'),steps:skill?.steps??[]};
 })};
}
