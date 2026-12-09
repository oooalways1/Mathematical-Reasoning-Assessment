"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { ArrowRight, BarChart3, BookOpenCheck, ClipboardList, Download, GraduationCap, House, LogOut, NotebookPen, Plus, Search, Settings2, Shapes, ShieldCheck, Trash2, RotateCcw, Users, X } from "lucide-react";
import { domains, domainScore, hasLegacyDomains } from "@/lib/assessment";
import { GRADES, isGrade, type Grade } from "@/lib/diagnosis-blueprint";
import StudentPortal, { type PortalPage } from "./student-portal";
import {NotebookMascot} from "./notebook-heading";
import AdminOverview from "./admin-overview";
import type {DashboardStudent,DashboardResult} from "@/lib/admin-dashboard";
import type { StudentProfile } from '@/lib/diagnosis-model';
import AnswerKeyEditor from './answer-key-editor';
import TeacherSignup from './teacher-signup';
import AdminManagement,{AdminScope} from './admin-management';
import LearningJourney from './learning-journey';
import FeedbackLibrary from './feedback-library';
import StudentDeleteForm from "./student-delete-form";
import StudentTrashPanel from "./student-trash-panel";
import StudentAccountEditor from './student-account-editor';
import SchoolSelect from './school-select';
import SchoolManager, { StudentSchoolEditor } from './school-manager';

type Student = DashboardStudent;
type Result = DashboardResult;
const initialStats = { students: 0, assessments: 0, average: null as number|null, growth: 0 };

function downloadCsv(rows: unknown[][], filename: string) {
  const csvCell = (value: unknown) => {
    const text = String(value);
    const safe = /^[=+@\-\t\r]/.test(text) ? "'" + text : text;
    return '"' + safe.replaceAll('"', '""') + '"';
  };
  const content = "\uFEFF" + rows.map((row) => row.map(csvCell).join(",")).join("\n");
  const url = URL.createObjectURL(new Blob([content], { type: "text/csv;charset=utf-8" }));
  const link = document.createElement("a");
  link.href = url; link.download = filename; link.click(); URL.revokeObjectURL(url);
}

export default function Home() {
  const [page, setPage] = useState<PortalPage>("home");
  const [initialGrade, setInitialGrade] = useState<Grade>(1);
  const activeRole=useRef<'student'|'admin'|null>(null);
  const [studentProfile, setStudentProfile] = useState<StudentProfile | null>(null);
  const [sessionLoading, setSessionLoading] = useState(true);
  const [showAdmin, setShowAdmin] = useState(false);
  const [students, setStudents] = useState<Student[]>([]);
  const [results, setResults] = useState<Result[]>([]);
  const [stats, setStats] = useState(initialStats);
  const [error, setError] = useState("");
  const [adminNotice, setAdminNotice] = useState("");
  const [showTeacherSignup,setShowTeacherSignup]=useState(false);
  const [loginEntry,setLoginEntry]=useState<'teacher'|'admin'>('admin');
  const [showLogin, setShowLogin] = useState(false);
  const [admin, setAdmin] = useState(false);
  const [pin, setPin] = useState("");const [adminUsername,setAdminUsername]=useState(''),[scopeRevision,setScopeRevision]=useState(0);
  const [loginError, setLoginError] = useState("");
  const [loggingIn, setLoggingIn] = useState(false);
  const [newStudent, setNewStudent] = useState({ name: "", grade: "1", classroom: "", schoolId: "" });
  const [showAddStudent, setShowAddStudent] = useState(false);
  const [adding, setAdding] = useState(false);
  const [addError, setAddError] = useState("");

  function navigate(next: PortalPage) { setShowAdmin(false); setPage(next); setError(""); }
  function authenticated(student: StudentProfile) {activeRole.current='student'; setAdmin(false); setShowAdmin(false); setStudentProfile(student); setInitialGrade(student.grade); }
  async function studentLogout() {
    const response = await fetch('/api/student/session', { method: 'DELETE' });
    if (response.ok) { setStudentProfile(null); setInitialGrade(1); navigate('home'); }
  }
  useEffect(() => {
    let active = true;
    fetch('/api/student/session', { cache: 'no-store' }).then(async response => {
      if (!response.ok) throw new Error();
      const data = await response.json() as { student: StudentProfile | null };
      if (active && activeRole.current!=='admin' && data.student && isGrade(data.student.grade)) authenticated(data.student);
    }).catch(() => {}).finally(() => { if (active) setSessionLoading(false); });
    return () => { active = false; };
  }, []);
  async function loadAdmin() {
    setError("");
    try {
      const response = await fetch("/api/admin/overview", { cache: "no-store" });
      if (response.status === 401) { setAdmin(false); setStudents([]); setResults([]); setShowAdmin(false); setShowLogin(true); void checkTeacherAccount(); return; }
      if (!response.ok) throw new Error();
      const payload = await response.json() as { students: Student[]; assessments: Result[]; stats: typeof initialStats };
      setStudents(payload.students); setResults(payload.assessments); setStats(payload.stats);
    } catch { setError("관리 데이터를 불러오지 못했습니다."); }
  }

  useEffect(() => {
    if (new URLSearchParams(window.location.search).get("teacher") === "1") {
      setLoginEntry('teacher');setShowLogin(true); void checkTeacherAccount();
      window.history.replaceState(null, "", "/");
    }
  }, []);
  useEffect(() => {
    if (showAdmin && admin) void loadAdmin();
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [showAdmin, admin]);
  useEffect(() => { window.scrollTo({ top: 0, behavior: "instant" }); }, [page, showAdmin]);

  async function login(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (loggingIn) return;
    setLoginError(""); setLoggingIn(true);
    try {
      const response = await fetch("/api/admin/session", {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify({password:pin,...(adminUsername.trim()?{username:adminUsername.trim()}:{})}),
      });
      if (!response.ok) {
        const payload = await response.json() as { error?: string };
        setLoginError(payload.error || "비밀번호를 확인해 주세요.");
        return;
      }
      activeRole.current='admin'; setStudentProfile(null); setAdmin(true); setShowLogin(false); setPin(""); setError(""); setShowAdmin(true);
    } catch { setLoginError("로그인할 수 없습니다. 다시 시도해 주세요."); }
    finally { setLoggingIn(false); }
  }

  async function logout() {
    try {
      const response = await fetch("/api/admin/session", { method: "DELETE" });
      if (!response.ok) throw new Error();
      setAdmin(false); setStudents([]); setResults([]); setStats(initialStats); navigate("home");
    } catch { setError("로그아웃하지 못했습니다. 다시 시도해 주세요."); }
  }

  async function addStudent(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (adding) return;
    setAdding(true); setAddError("");
    try {
      const response = await fetch("/api/students", {
        method: "POST", headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...newStudent, grade: Number(newStudent.grade) }),
      });
      const payload = await response.json() as { student?: Student; error?: string };
      if (!response.ok || !payload.student) throw new Error(payload.error || "학생을 등록하지 못했습니다.");
      setStudents((current) => [payload.student!, ...current]);
      setAdminNotice(`${payload.student.name} 학생 정보를 등록했습니다. 학생은 아이디로 회원가입할 수 있습니다.`);
      setNewStudent({ name: "", grade: "1", classroom: "", schoolId: "" }); setShowAddStudent(false); void loadAdmin();
    } catch (e) { setAddError(e instanceof Error ? e.message : "학생 등록에 실패했습니다."); }
    finally { setAdding(false); }
  }

  function exportCsv() {
    const includeLegacy=results.some(result=>hasLegacyDomains(result.domains));
    const rows:unknown[][]=[["이름","학교","지역","학년","반","평가명","유형","정답표 버전","진단일","점수",...domains,...(includeLegacy?["이전 영역: 자료와 문제해결"]:[])]];
    for(const student of students){
      const own=results.filter(result=>result.studentId===student.id);
      for(const assessment of own.length?own:[null])rows.push([student.name,student.schoolName??"학교 미지정",student.schoolRegion??"",student.grade,student.classroom,assessment?.evaluationTitle??"이전 평가",assessment?.evaluationCode??"유형 미지정",assessment?.keyVersion??"",assessment?new Date(assessment.completedAt).toLocaleString("ko-KR"):"진단 전",assessment?`${assessment.totalScore}/${assessment.maxScore}`:"",...domains.map(domain=>assessment?domainScore(assessment.domains,domain)??"":""),
        ...(includeLegacy?[assessment?.domains["자료와 문제해결"]??""]:[])]);
    }
    downloadCsv(rows,"수리력_전체_평가_기록.csv");
  }

  async function checkTeacherAccount() {
    try {
      const response = await fetch("/api/admin/session", { cache: "no-store" });
      if (!response.ok) throw new Error();
      const payload = await response.json() as { authenticated: boolean };
      if (payload.authenticated) {await fetch('/api/student/session',{method:'DELETE'}); activeRole.current='admin'; setStudentProfile(null); setAdmin(true); setShowLogin(false); setShowAdmin(true); }
    } catch { setLoginError("관리페이지 연결을 확인하지 못했습니다. 다시 열어 주세요."); }
  }

  function openTeacher(signup=false) {setLoginEntry('teacher');setPin('');setLoginError('');setShowTeacherSignup(signup);setShowLogin(!signup);}
  function openAdmin() {
    setLoginEntry('admin');setShowTeacherSignup(false);
    if (admin) setShowAdmin(true);
    else { setPin(""); setLoginError(""); setShowLogin(true); void checkTeacherAccount(); }
  }

  return <main className="app-shell">
    <header className="site-header"><div className="container header-inner">
      <button onClick={() => navigate("home")} className="brand" aria-label="수리력 한걸음 홈"><span className="brand-icon"><BookOpenCheck size={25}/></span><span>수리력 한걸음</span></button>
      <nav className="portal-nav" aria-label="주 메뉴">{([["home", "홈",House], ["results", "나의 학습",NotebookPen], ["playground", "수학 놀이터",Shapes]] as const).map(([id, label,Icon]) => <button type="button" className={`portal-nav-button nav-${id}`} key={id} aria-current={!showAdmin && page === id ? "page" : undefined} onClick={() => navigate(id)}><span className="portal-nav-icon" aria-hidden="true"><Icon size={20}/></span><span>{label}</span></button>)}</nav>
      <div className="header-account">{showAdmin&&admin ? <><span className="signed-student">교사 · 관리자</span><button className="header-login" onClick={()=>void logout()}>관리 종료</button></> : studentProfile ? <><span className="signed-student">{studentProfile.schoolName ?? "학교 미지정"} · {studentProfile.name} · {studentProfile.grade}학년</span><button className="header-login" onClick={() => void studentLogout()}>로그아웃</button></> : <><button className="header-login" aria-current={!showAdmin && page === "login" ? "page" : undefined} onClick={() => navigate("login")}>로그인</button><button className="button button-primary" aria-current={!showAdmin && page === "signup" ? "page" : undefined} onClick={() => navigate("signup")}>회원가입</button></>}</div>
    </div></header>

    {!showAdmin && <StudentPortal page={page} initialGrade={initialGrade} onNavigate={navigate} onGradeChange={setInitialGrade} onAuthenticated={authenticated} onTeacherSignup={()=>openTeacher(true)} student={studentProfile} sessionLoading={sessionLoading}/>}
    {showAdmin && admin && <>{adminNotice && <p className="container admin-notice" role="status">{adminNotice}</p>}<AdminScope onChange={()=>{setStudents([]);setResults([]);setScopeRevision(n=>n+1);void loadAdmin();}}/><AdminPanel key={scopeRevision} students={students} results={results} stats={stats} error={error}
      onAdd={() => { setAddError(""); setShowAddStudent(true); }} onExport={exportCsv} onLogout={() => void logout()}
      onRefresh={() => void loadAdmin()}/></>}

    <footer className="site-footer"><div className="container">
      <nav className="footer-nav" aria-label="교사 관리"><button className="admin-tab" onClick={()=>openTeacher()}><GraduationCap size={19}/> 교사 로그인 / 가입 신청</button><button className={`admin-tab ${showAdmin ? "active" : ""}`} onClick={openAdmin}><Settings2 size={19}/> 관리페이지</button></nav>
    </div></footer>

    {(showLogin||showTeacherSignup)&&<Modal title={loginEntry==='teacher'?'교사 로그인 / 가입 신청':'관리페이지 로그인'} onClose={()=>{setShowLogin(false);setShowTeacherSignup(false);setPin('');setLoginError('');}}>
      {loginEntry==='teacher'&&<nav className="teacher-access-tabs" aria-label="교사 계정 메뉴"><button aria-current={!showTeacherSignup?'page':undefined} onClick={()=>{setShowTeacherSignup(false);setShowLogin(true);setLoginError('');}}>교사 로그인</button><button aria-current={showTeacherSignup?'page':undefined} onClick={()=>{setShowTeacherSignup(true);setShowLogin(false);setPin('');setLoginError('');}}>가입 신청</button></nav>}
      {showTeacherSignup&&loginEntry==='teacher'?<TeacherSignup onLogin={()=>{setShowTeacherSignup(false);setShowLogin(true);}}/>:<>
        <div className="teacher-welcome"><NotebookMascot animal="owl"/><div><p className="eyebrow">{loginEntry==='teacher'?'선생님의 수학 노트':'운영·학습 관리'}</p><h2>{loginEntry==='teacher'?'교사 로그인':'관리페이지'}</h2></div></div>
        <p className="muted">{loginEntry==='teacher'?'승인된 교사 아이디로 로그인해 주세요.':'관리자 아이디와 비밀번호로 로그인하세요. 이전 공용 로그인은 아이디를 비워 두세요.'}</p><form onSubmit={(event)=>void login(event)} className="form-stack">
          <label>{loginEntry==='teacher'?'교사 아이디':'관리자 아이디'}<input autoComplete="username" required={loginEntry==='teacher'} value={adminUsername} onChange={e=>setAdminUsername(e.target.value)} placeholder={loginEntry==='teacher'?'교사 아이디 입력':'이전 공용 로그인은 빈칸'}/></label><label htmlFor="teacher-pin">비밀번호<input id="teacher-pin" type="password" required autoComplete="current-password" autoFocus value={pin} onChange={event=>setPin(event.target.value)} placeholder="비밀번호 입력"/></label>
          <button className="button button-primary button-block" disabled={loggingIn}>{loggingIn?'확인 중…':loginEntry==='teacher'?'교사 로그인':'관리페이지 들어가기'} <ArrowRight size={19}/></button>
        </form>{loginError&&<p role="alert" className="alert">{loginError}</p>}
      </>}
    </Modal>}

    {showAddStudent && <Modal title="학생 정보 등록" onClose={() => setShowAddStudent(false)}>
      <span className="modal-icon"><GraduationCap size={28}/></span><h2>학생 정보 등록</h2><p className="muted">교사가 관리할 학생 정보를 등록해요. 학생은 아이디로 회원가입할 수 있습니다.</p>
      <form onSubmit={(event) => void addStudent(event)} className="form-stack">
        <SchoolSelect value={newStudent.schoolId} onChange={schoolId => setNewStudent(student=>({...student,schoolId}))}/>
        <label>학생 이름<input required maxLength={40} autoFocus value={newStudent.name} onChange={(event) => setNewStudent((student) => ({ ...student, name: event.target.value }))} placeholder="예: 김하늘"/></label>
        <div className="form-columns"><label>학년<select value={newStudent.grade} onChange={(event) => setNewStudent((student) => ({ ...student, grade: event.target.value }))}>{GRADES.map((grade) => <option key={grade} value={grade}>{grade}학년</option>)}</select></label><label>반<input maxLength={30} value={newStudent.classroom} onChange={(event) => setNewStudent((student) => ({ ...student, classroom: event.target.value }))} placeholder="예: 2반"/></label></div>
        {addError && <p role="alert" className="alert">{addError}</p>}
        <div className="button-row align-end"><button type="button" className="button button-quiet" onClick={() => setShowAddStudent(false)}>취소</button><button className="button button-primary" disabled={adding}><Plus size={19}/>{adding ? "등록 중…" : "학생 정보 등록"}</button></div>
      </form>
    </Modal>}
  </main>;
}

function SearchInput({ value, onChange, placeholder = "학생 검색" }: { value: string; onChange: (value: string) => void; placeholder?: string }) {
  return <label className="search-field"><Search size={20}/><span className="sr-only">{placeholder}</span><input value={value} onChange={(event) => onChange(event.target.value)} placeholder={placeholder}/></label>;
}

function Modal({ children, title, onClose }: { children: ReactNode; title: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => { const dialog = ref.current; dialog?.showModal(); return () => dialog?.close(); }, []);
  return <dialog ref={ref} className="modal" aria-label={title} onCancel={onClose} onClick={(event) => {
    if (event.target === event.currentTarget) {
      const rect = event.currentTarget.getBoundingClientRect();
      if (event.clientX < rect.left || event.clientX > rect.right || event.clientY < rect.top || event.clientY > rect.bottom) onClose();
    }
  }}><button type="button" className="modal-close" onClick={onClose} aria-label="닫기"><X size={23}/></button>{children}</dialog>;
}

function AdminPanel({ students, results, error, onAdd, onExport, onLogout, onRefresh }: {
  students: Student[]; results: Result[]; stats: typeof initialStats; error: string;
  onAdd: () => void; onExport: () => void; onLogout: () => void; onRefresh: () => void;
}) {
  const [actor,setActor]=useState<{role:string;scopeMode?:string}|null>(null);useEffect(()=>{fetch('/api/admin/session').then(r=>r.json() as Promise<{admin?:{role:string;scopeMode?:string}}>).then(d=>setActor(d.admin??null)).catch(()=>{});},[]);
  const [query, setQuery] = useState("");
  const [tab, setTab] = useState<"overview" | "students" | "records" | "keys" | "feedback" | "schools" | "administrators">("overview");
  const [selectedId, setSelectedId] = useState("");
  const [detail, setDetail] = useState<{ student: Student; resultId?: string } | null>(null);
  const [deleteStudent,setDeleteStudent]=useState<Student|null>(null),[showTrash,setShowTrash]=useState(false),[studentNotice,setStudentNotice]=useState('');
  function deleted(){setDeleteStudent(null);setDetail(null);setStudentNotice('학생을 삭제했습니다. 삭제한 학생에서 복구할 수 있습니다.');onRefresh();}
  const [accountStudent, setAccountStudent] = useState<Student | null>(null);
  const [schoolStudent,setSchoolStudent] = useState<Student | null>(null);
  const [schoolFilter,setSchoolFilter] = useState("");
  const schoolOptions = Array.from(new Map(students.filter(s=>s.schoolId).map(s=>[s.schoolId!, {id:s.schoolId!,label:s.schoolName + (s.schoolRegion ? ' ('+s.schoolRegion+')' : '')}])).values()).sort((a,b)=>a.label.localeCompare(b.label,'ko'));
  const matched = students.filter(student => (!schoolFilter || (schoolFilter === "unassigned" ? !student.schoolId : student.schoolId === schoolFilter)) && `${student.name} ${student.schoolName ?? ''} ${student.schoolRegion ?? ''} ${student.classroom} ${student.grade}`.includes(query.trim()));
  const [evaluationFilter,setEvaluationFilter]=useState('');
  const evaluationOptions=Array.from(new Map(results.filter(r=>r.evaluationId).map(r=>[r.evaluationId!,{id:r.evaluationId!,name:(r.evaluationTitle??'평가')+' · '+r.evaluationCode}])).values());
  const visibleResults=results.filter(result=>(!selectedId||result.studentId===selectedId)&&(!evaluationFilter||result.evaluationId===evaluationFilter));
  if (detail) return <div className="container admin-content"><div className="button-row"><button className="button button-outline student-back" onClick={() => setDetail(null)}>← 대시보드로 돌아가기</button><button className="button button-outline student-back" onClick={onLogout}><LogOut size={18}/> 관리 종료</button><button className="button button-danger-quiet" onClick={()=>setDeleteStudent(detail.student)}><Trash2 size={17}/> 학생 삭제</button></div>{deleteStudent&&<Modal title="학생 삭제" onClose={()=>setDeleteStudent(null)}><StudentDeleteForm student={deleteStudent} onDeleted={deleted} onCancel={()=>setDeleteStudent(null)}/></Modal>}<LearningJourney key={`${detail.student.id}-${detail.resultId ?? ''}`} student={detail.student} teacher initialResultId={detail.resultId}/><p className="admin-session-note"><ShieldCheck size={18}/> 공용 기기에서는 사용 후 관리 종료를 눌러 주세요.</p></div>;

  const menus=([["overview","학습 대시보드"],["students","학생 관리"],["records","진단 기록"],["keys","평가·정답 설정"],["feedback","피드백 자료"],["schools","학교 관리"],["administrators","관리자·운영 설정"]] as const).filter(([id])=>id==='administrators'||id==='schools'?actor?.role==='super':id==='keys'?Boolean(actor&&(actor.role==='super'||actor.scopeMode!=='class')):true);
  const activeMenu=menus.find(([id])=>id===tab)?.[1]??'학습 관리';
  return <div className="container admin-content admin-workspace">
    <aside className="admin-sidebar"><div className="admin-sidebar-title"><BookOpenCheck size={25}/><div><strong>선생님 관리실</strong><span>수리력 한걸음</span></div></div><nav className="admin-tabs admin-side-nav" aria-label="관리 메뉴">{menus.map(([id,label])=><button key={id} aria-current={tab===id?'page':undefined} className={tab===id?'active':''} onClick={()=>{setTab(id);setDetail(null);}}>{id==='overview'?<BarChart3 size={19}/>:id==='students'?<Users size={19}/>:id==='records'?<ClipboardList size={19}/>:id==='keys'?<BookOpenCheck size={19}/>:<Settings2 size={19}/>}<span>{label}</span></button>)}</nav><p className="admin-sidebar-help">학생 관리에서 학생을 선택하면 답안과 원본 파일을 볼 수 있습니다.</p></aside>
    <div className="admin-main"><header className="admin-page-heading"><div><p>{actor?.role==='super'?'최고관리자':actor?.scopeMode==='class'?'학급 관리자':'교사 관리'}</p><h1>{activeMenu}</h1><span>{tab==='overview'?'우리 학생들의 참여와 배움을 한눈에 살펴보세요.':'필요한 정보를 선택하고 관리하세요.'}</span></div><div className="button-row"><button className="button button-outline" onClick={onRefresh}>새로고침</button><button className="button button-outline" onClick={onLogout}><LogOut size={17}/> 관리 종료</button></div></header>
    {error&&<p role="alert" className="alert">{error}</p>}{studentNotice&&<p className="success-message" role="status">{studentNotice}</p>}
    {tab==='overview'&&<AdminOverview students={students} results={results} onStudent={(student,resultId)=>setDetail({student,resultId})} onStudents={()=>setTab('students')} onKeys={()=>setTab('keys')} onRecords={()=>setTab('records')} onExport={onExport} canEditKeys={Boolean(actor&&(actor.role==='super'||actor.scopeMode!=='class'))}/>}

    {!detail && tab === "students" && (showTrash?<StudentTrashPanel onBack={()=>setShowTrash(false)} onRestored={()=>{setStudentNotice('학생과 누적 기록을 복구했습니다.');onRefresh();}}/>:<section className="panel">
      <div className="panel-toolbar"><div><h2>학생 목록</h2><p className="muted">학교별 학생 정보와 학년을 확인하고, 기존 학생의 학교를 배정하세요.</p></div><div className="toolbar-controls"><select aria-label="학교별 학생 조회" value={schoolFilter} onChange={event=>setSchoolFilter(event.target.value)}><option value="">전체 학교</option><option value="unassigned">학교 미지정</option>{schoolOptions.map(s=><option key={s.id} value={s.id}>{s.label}</option>)}</select><SearchInput value={query} onChange={setQuery}/><button className="button button-outline" onClick={()=>setShowTrash(true)}><RotateCcw size={17}/> 삭제한 학생</button><button className="button button-primary" onClick={onAdd}><Plus size={19}/> 학생 추가</button></div></div>
      <div className="table-scroll"><table className="data-table"><thead><tr><th>이름</th><th>초등학교</th><th>학년·반</th><th>진단 횟수</th><th><span className="sr-only">진단</span></th></tr></thead><tbody>
        {matched.map((student) => <tr key={student.id}><td><strong>{student.name}</strong></td><td>{student.schoolName ?? "학교 미지정"}<small>{student.schoolRegion}</small></td><td>{student.grade}학년 {student.classroom}</td><td>{student.assessmentCount ?? 0}회</td><td><div className="button-row"><button className="button button-soft" onClick={() => setDetail({ student })}>학생 상세 <ArrowRight size={17}/></button><button className="button button-outline" onClick={() => setSchoolStudent(student)}>학교 배정</button><button className="button button-outline" onClick={() => setAccountStudent(student)}>로그인 관리</button><button className="button button-danger-quiet" onClick={()=>setDeleteStudent(student)}><Trash2 size={16}/> 학생 삭제</button></div></td></tr>)}
      </tbody></table></div>
      {!matched.length && <div className="empty-state"><Users size={32}/><h3>{students.length ? "검색 결과가 없어요" : "첫 학생을 등록해 주세요"}</h3><p>{students.length ? "다른 이름으로 검색해 주세요." : "위의 학생 추가 버튼으로 시작할 수 있어요."}</p></div>}
    </section>)}

    {!detail && tab === "records" && <section className="panel">
      <div className="panel-toolbar"><div><h2>진단 기록</h2><p className="muted">학생별 결과를 조회하고 내려받아요.</p></div><div className="toolbar-controls"><select aria-label="학생 선택" value={selectedId} onChange={(event) => setSelectedId(event.target.value)}><option value="">전체 학생</option>{students.map((student) => <option key={student.id} value={student.id}>{student.schoolName ?? "학교 미지정"} · {student.name} · {student.grade}학년 {student.classroom}</option>)}</select><select aria-label="평가별 기록 조회" value={evaluationFilter} onChange={e=>setEvaluationFilter(e.target.value)}><option value="">전체 평가</option>{evaluationOptions.map(form=><option key={form.id} value={form.id}>{form.name}</option>)}</select><button className="button button-outline" onClick={onExport}><Download size={19}/> CSV 다운로드</button></div></div>
      <div className="table-scroll"><table className="data-table records-table"><thead><tr><th>학생</th><th>진단일</th><th>영역별 점수</th><th>총점</th></tr></thead><tbody>
        {visibleResults.map((result) => {
          const student = students.find((item) => item.id === result.studentId);
          const legacy = hasLegacyDomains(result.domains);
          return <tr key={result.id}><td><strong>{student?.name ?? "학생"}</strong><small>{student?.schoolName ?? "학교 미지정"} · {student?.schoolRegion} · {student?.grade}학년 {student?.classroom}</small></td><td><strong>{result.evaluationTitle ?? "이전 평가"} · {result.evaluationCode ?? "유형 미지정"}</strong>{new Date(result.completedAt).toLocaleDateString("ko-KR")}<small>{new Date(result.completedAt).toLocaleTimeString("ko-KR", { hour: "2-digit", minute: "2-digit" })}</small></td><td><div className="record-domains">{(legacy ? Object.entries(result.domains) : Object.entries(result.domains)).map(([domain, score]) => <span key={domain}>{domain}<b>{score}%</b></span>)}</div>{legacy && <small>이전 영역 기준 진단</small>}</td><td><strong className="score-text">{result.totalScore}/{result.maxScore}점</strong>{student && <button className="text-button" onClick={() => setDetail({ student, resultId: result.id })}>답안·분석 보기</button>}</td></tr>;
        })}
      </tbody></table></div>
      {!visibleResults.length && <div className="empty-state"><ClipboardList size={32}/><p>조회할 진단 기록이 없어요.</p></div>}
    </section>}
    {!detail&&tab==='administrators'&&<><AdminManagement/><AiUsage/></>}{!detail && tab === 'schools' && <SchoolManager onChanged={onRefresh}/>}
    {schoolStudent && <Modal title="학생 학교 배정" onClose={()=>setSchoolStudent(null)}><StudentSchoolEditor student={schoolStudent} onSaved={()=>{setSchoolStudent(null);onRefresh();}}/></Modal>}
    {!detail && tab === 'keys' && <AnswerKeyEditor onSaved={onRefresh} schoolId={typeof document==='undefined'?'':document.cookie.split('; ').find(v=>v.startsWith('school_scope='))?.slice(13)??''}/>}
    {!detail && tab === 'feedback' && <FeedbackLibrary/>}
    {deleteStudent&&<Modal title="학생 삭제" onClose={()=>setDeleteStudent(null)}><StudentDeleteForm student={deleteStudent} onDeleted={deleted} onCancel={()=>setDeleteStudent(null)}/></Modal>}
    {accountStudent && <Modal title="학생 로그인 관리" onClose={() => setAccountStudent(null)}><StudentAccountEditor key={accountStudent.id} student={accountStudent}/></Modal>}
    <p className="admin-session-note"><ShieldCheck size={18}/> 공용 기기에서는 사용 후 관리 종료를 눌러 주세요.</p>
    </div>
  </div>;
}

function AiUsage(){const [data,setData]=useState<{enabled:boolean;note:string;usage:{day:string;status:string;requests:number;reservedNeurons:number}[]}|null>(null);useEffect(()=>{fetch('/api/admin/ai-usage').then(r=>r.json() as Promise<{enabled:boolean;note:string;usage:{day:string;status:string;requests:number;reservedNeurons:number}[]}>).then(setData).catch(()=>{});},[]);return <section className="panel dashboard-panel"><h2>피드백 운영 방식</h2><p>저장된 학습 자료로 즉시 제공 · 교사 승인 및 외부 AI 호출 없음</p><p>{data?.note}</p><table className="data-table"><thead><tr><th>날짜</th><th>상태</th><th>요청 수</th><th>예약 Neurons</th></tr></thead><tbody>{data?.usage?.map((r,i)=><tr key={i}><td>{r.day}</td><td>{r.status}</td><td>{r.requests}</td><td>{r.reservedNeurons}</td></tr>)}</tbody></table></section>;}
