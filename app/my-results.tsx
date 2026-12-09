"use client";
import type { StudentProfile } from '@/lib/diagnosis-model';
import type { PortalPage } from './student-portal';
import LearningJourney from './learning-journey';
import NotebookHeading from './notebook-heading';
export default function MyResults({ student, onNavigate }: { student: StudentProfile | null; onNavigate: (page: PortalPage) => void }) {
  return <section className="container results-content">{student ? <LearningJourney key={student.id} student={student} onDiagnose={() => onNavigate('diagnosis')}/> : <NotebookHeading eyebrow="나의 학습" title="나의 배움 기록을 펼쳐 봐요." description="로그인하면 진단 결과와 연습 기록을 이어 볼 수 있어요." animal="owl"><button className="button button-primary" onClick={() => onNavigate('login')}>로그인</button></NotebookHeading>}</section>;
}
