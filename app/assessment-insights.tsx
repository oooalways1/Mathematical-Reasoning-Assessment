"use client";
import {assessmentInsights} from '@/lib/assessment-insights';
import type {DashboardStudent,DashboardResult} from '@/lib/admin-dashboard';
export default function AssessmentInsights({roster,latest,selected}:{roster:DashboardStudent[];latest:Map<string,DashboardResult>;selected:boolean}){
 const data=assessmentInsights(roster,latest);
 return <section className="panel assessment-insights"><h2>학급별 응시 · 문항 분석</h2>{!selected?<p>위에서 살펴볼 평가를 선택해 주세요.</p>:<><p>선택한 평가와 현재 학년·반 조건의 최신 제출을 집계합니다.</p><div className="table-scroll"><table className="data-table"><thead><tr><th>학교 · 학급</th><th>대상</th><th>제출</th><th>미응시</th><th>채점 확인</th></tr></thead><tbody>{data.rooms.map((r,i)=><tr key={i}><td>{r.school} · {r.grade}학년 {r.room}</td><td>{r.total}명</td><td>{r.submitted}명</td><td>{r.total-r.submitted}명</td><td>{r.pending}명</td></tr>)}</tbody></table></div><h3>문항별 정답률</h3><p>무응답을 포함한 제출 수가 기준입니다. 채점 확인 중인 문항은 정답률을 확정하지 않습니다.</p>{!data.items.length?<p>아직 문항별 제출 기록이 없습니다.</p>:<div className="table-scroll"><table className="data-table"><thead><tr><th>문항</th><th>학습 내용</th><th>제출</th><th>정답</th><th>무응답</th><th>정답률</th></tr></thead><tbody>{data.items.map(i=><tr key={i.id}><td>{i.number}번</td><td>{i.topic}</td><td>{i.total}</td><td>{i.correct}</td><td>{i.blank}</td><td>{i.pending?'채점 확인 중':Math.round(i.correct/i.total*100)+'%'}</td></tr>)}</tbody></table></div>}</>}</section>;
}
