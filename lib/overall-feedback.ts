import type {DiagnosisResult} from './diagnosis-model';
import {responseMetrics} from './result-metrics';
import {sameEvaluationCriteria} from './evaluation-comparison';
import {mathematicalText} from './grading';

// Each opening describes recorded outcomes, never a guessed cause or learner trait.
export const overallCases={
 'all-correct':['이번 평가에서 모든 문제를 잘 해결했어요. 답을 찾은 방법을 자기 말로 설명하면 배운 내용을 더 오래 기억할 수 있어요.','이번에 쓴 답이 모두 정답과 맞았어요. 이제는 같은 문제를 다른 방법으로도 풀어 보며 생각을 넓혀 봐요.','문제마다 알맞은 답을 찾아냈어요. 잘 해결한 문제 하나를 골라, 왜 그 답이 되는지 차근차근 이야기해 볼까요?'],
 'all-blank':['이번에는 적힌 답이 없어 어떤 문제를 해결할 수 있는지 아직 살펴보기 어려워요. 바로 답을 쓰기 어렵다면, 익숙한 문제 하나에서 알려 준 수와 묻는 것을 찾아보는 것부터 시작해요.','답안의 빈칸을 한 번에 다 채우려고 하지 않아도 괜찮아요. 먼저 풀어 볼 수 있는 문제 하나를 골라 그림이나 말로 생각을 나타내 봐요.','아직 답을 적지 않은 문제들이 있어요. 원래 답안지에 쓴 내용이 있는지 확인한 뒤, 시작할 수 있는 한 문제부터 함께 살펴봐요.'],
 'pending':['잘 해결한 답과 함께, 표현을 한 번 더 확인할 답이 있어요. 먼저 답안의 숫자와 기호가 생각한 내용대로 적혔는지 살펴보면 다음 연습을 정하기 쉬워져요.','이번 답안에는 채점을 확정하기 전에 함께 살펴볼 부분이 있어요. 이미 확인된 풀이를 돌아보면서, 확인이 필요한 답은 선생님과 뜻을 짚어 봐요.','답을 적어 준 내용 중에 조금 더 확인해야 할 표현이 있어요. 맞고 틀림을 서둘러 정하기보다, 어떤 뜻으로 썼는지 설명해 보는 시간을 가져요.'],
 'improving':['같은 평가 기준으로 살펴보니 지난번보다 더 많은 문제를 해결했어요. 새로 맞힌 문제의 풀이를 기억해 두고, 남은 문제에도 그 방법을 연결해 봐요.','지난 기록과 비교하면 정답으로 이어진 풀이가 늘었어요. 달라진 답을 다시 읽어 보고, 이번에도 헷갈린 문제 한 개를 다음 연습으로 골라 봐요.','이전보다 해결한 문제가 늘어난 것이 보여요. 잘 풀린 과정은 자기 말로 정리하고, 아직 다른 답이 나온 부분은 한 단계씩 비교해 봐요.'],
 'declining':['지난번에 해결했던 문제 중 이번에는 답이 달라진 부분이 있어요. 한 번의 결과만으로 배운 것을 판단할 필요는 없으니, 두 답안을 나란히 놓고 풀이가 달라진 지점을 찾아봐요.','이전 기록보다 이번에 맞힌 문제가 적지만, 다시 확인할 출발점은 분명해요. 전에 맞힌 문제 하나를 골라 그때와 지금의 풀이 순서를 비교해 봐요.','같은 기준의 지난 답안과 다른 결과가 나온 문제들이 있어요. 점수만 보기보다, 다시 풀었을 때 바뀌는 답과 그대로인 답을 나누어 살펴보면 좋아요.'],
 'recovered':['지난번에 다시 살펴볼 필요가 있었던 문제를 이번에는 해결했어요. 정답으로 바뀐 풀이를 발판 삼아, 아직 남은 문제도 하나씩 이어 가요.','전에 다른 답을 적었던 문항에서 이번에는 정답을 찾았어요. 어떤 방법으로 바뀌었는지 설명해 보면 다음 문제를 풀 때도 도움이 돼요.','이전에는 어려웠던 문항 중 새롭게 해결한 부분이 보여요. 이번에 찾은 방법을 기억하고, 비슷한 문제에 적용해 보는 연습을 해 봐요.'],
 'many-blanks':['답을 적어 본 문제와 아직 빈칸으로 남은 문제가 함께 있어요. 모두 한꺼번에 해결하기보다, 이미 맞힌 문제와 비슷한 것부터 골라 생각을 적어 봐요.','아직 답이 없는 문항이 여러 개라서, 다음에는 한 문제씩 시작해 보는 연습이 도움이 되겠어요. 정답을 바로 몰라도 문제에서 알 수 있는 내용을 먼저 표시해 봐요.','이번 답안에는 다시 펼쳐 볼 빈칸이 여러 개 있어요. 답안에 옮기지 못한 것인지 확인하고, 풀어 볼 수 있는 문항부터 순서대로 이어 가요.'],
 'repeat-blank':['지난번과 이번에 모두 답이 비어 있는 문항이 있어요. 그중 한 문제를 골라 무엇을 묻는지 말로 설명하고, 첫 단계만이라도 적어 보는 연습을 해 봐요.','같은 문제에서 빈칸이 이어진 부분을 먼저 함께 살펴보면 좋겠어요. 답을 바로 찾기보다 필요한 수나 조건을 표시하는 것부터 시작해요.','이전 답안에서도 남아 있던 빈칸이 다시 보여요. 이번에는 한 문항을 정해, 혼자 시작할 수 있는 단계와 도움이 필요한 단계를 나누어 봐요.'],
 'same-answer':['이전과 같은 답을 적었는데 다시 살펴봐야 하는 문항이 있어요. 답만 바꾸기보다, 처음 생각한 과정과 등록된 풀이가 어디에서 달라지는지 찾아봐요.','같은 문항에서 비슷한 결과가 이어지고 있어요. 익숙한 방법을 잠시 멈추고, 문제의 조건을 표시한 뒤 한 단계씩 다시 나타내 보는 연습을 해 봐요.','지난번과 같은 답이 남아 있는 문제를 이번 연습의 출발점으로 삼아 봐요. 풀이를 소리 내어 설명하면서 확인할 부분을 찾아보면 좋아요.'],
 'nearly-correct':['대부분의 문제에서 알맞은 답을 찾았어요. 남은 몇 문제는 풀이를 처음부터 크게 바꾸기보다, 조건과 계산을 한 단계씩 대조하며 마무리해 봐요.','이번 평가에서 잘 해결한 문제가 많아요. 다시 볼 문항만 골라 어떤 답을 구해야 했는지 확인하고, 마지막 답까지 연결해 보는 연습을 해요.','정답으로 이어진 풀이가 많이 보여요. 아직 남은 문제를 한 개씩 다시 풀고, 처음 답과 달라진 이유를 자기 말로 정리해 봐요.'],
 'solid-progress':['여러 문제에서 배운 내용을 답으로 잘 연결했어요. 이미 해결한 방법을 바탕으로, 다른 답이 나온 문제도 천천히 풀어 가면 좋아요.','잘 해결한 문제들이 든든한 출발점이 되어 주고 있어요. 다시 살펴볼 문항에서는 조건을 표시하고 풀이 순서를 하나씩 확인해 봐요.','배운 내용을 활용해 해결한 부분이 여럿 보여요. 다음에는 맞힌 문제와 비슷한 오답을 짝지어 풀면서 풀이 방법을 연결해 봐요.'],
 'balanced':['잘 해결한 문제와 다시 연습할 문제가 함께 보이는 답안이에요. 맞힌 문제에서 사용한 방법을 떠올리고, 헷갈린 문제 하나에 적용해 보는 것부터 시작해요.','이번 답안에서 이미 해결할 수 있는 내용과 다음에 살펴볼 내용이 드러났어요. 한꺼번에 고치기보다, 잘한 부분을 발판 삼아 한 문항씩 이어 가요.','알맞은 답을 찾은 문제들이 있어요. 그 풀이를 바탕으로 아직 답이 다른 문제를 나란히 비교하면, 다음에 연습할 지점을 찾기 쉬워져요.'],
 'starting':['이번에 맞힌 문제부터 다시 읽어 보며 사용할 수 있는 풀이 방법을 찾아봐요. 아직 다른 답이 나온 문제는 한 번에 많이 풀기보다, 비슷한 것 한 개를 골라 차근차근 연습해요.','이미 해결한 부분을 출발점으로 삼으면 좋아요. 다음 문제에서는 알려 준 것과 구해야 할 것을 나누어 표시하고, 한 단계씩 답으로 이어 가 봐요.','맞힌 문제의 풀이를 말로 설명해 보는 것부터 시작해 볼까요? 그 방법을 떠올리며 비슷한 문제 하나를 다시 풀어 보면 다음 배움으로 이어질 수 있어요.'],
 'no-correct':['이번에는 정답과 다른 답들이 적혀 있어요. 답안에 적은 생각을 출발점으로 삼아, 한 문제의 조건과 풀이를 차근차근 연결해 보는 연습부터 해 봐요.','아직 정답으로 이어지지 않았더라도, 적어 둔 답을 함께 살펴보면 다음 연습을 찾을 수 있어요. 가장 익숙한 문제 하나를 골라 첫 단계부터 다시 나타내 봐요.','이번 답안은 한 문제씩 다시 풀어 볼 좋은 출발 자료가 되어 줄 거예요. 정답을 외우기보다, 왜 그 답이 나오는지 그림이나 말로 설명하며 함께 확인해요.'],
};
export function overallFeedback(result:DiagnosisResult,previous?:DiagnosisResult){
 const items=result.feedback??[],m=responseMetrics(items),old=previous&&!previous.pending&&sameEvaluationCriteria(result,previous)?previous:undefined;
 const prior=old?.feedback??[],priorMetrics=responseMetrics(prior);
 const repeated=items.filter(i=>!i.correct&&!i.blank&&prior.some(p=>p.id===i.id&&!p.correct&&!p.blank&&mathematicalText(p.given)===mathematicalText(i.given))).length;
 const recovered=items.some(i=>i.correct&&prior.some(p=>p.id===i.id&&!p.correct));
 const repeatBlank=items.filter(i=>i.blank&&prior.some(p=>p.id===i.id&&p.blank)).length;
 const rate=m.total?m.correct/m.total:0;
 const caseId: keyof typeof overallCases=m.unanswered===m.total?'all-blank':m.pending?'pending':m.correct===m.total?'all-correct':old&&m.correct>priorMetrics.correct?'improving':old&&m.correct<priorMetrics.correct?'declining':recovered?'recovered':m.unanswered>=m.total/2?'many-blanks':repeatBlank>=2?'repeat-blank':repeated>=2?'same-answer':rate>=.85?'nearly-correct':rate>=.65?'solid-progress':rate>=.4?'balanced':m.correct?'starting':'no-correct';
 const strength=Object.entries(m.domainMetrics).filter(([,d])=>d.correct>=2).sort((a,b)=>b[1].correct-a[1].correct)[0]?.[0];
 const target=items.find(i=>!i.correct&&!i.blank&&i.verdict!=='review')??items.find(i=>i.blank);
 const focus=target?`${target.number}번의 문제 조건과 풀이를 나란히 놓고, 다음 한 걸음을 찾아봐요.`:'';
 const alternatives=overallCases[caseId].map((opening,index)=>[opening, strength&&caseId!=='all-correct'?index===1?`이번에 「${strength}」에서 맞힌 문제의 방법도 함께 떠올려 보세요.`:`특히 「${strength}」에서 잘 해결한 문제들이 다음 연습의 발판이 되어 줄 거예요.`:'',focus].filter(Boolean).join(' '));
 return {caseId,alternatives,summary:alternatives[0]};
}
