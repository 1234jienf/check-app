"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

import {
  examNames, fetchExams, fetchGoals, fetchHomework, fetchNotes, monday, seoulToday, shiftDay, shortDay, subjectNames,
  type DatedNote, type Goals, type Homework, type Score,
} from "@/lib/studentHistory";
import StudentReportCharts from "./StudentReportCharts";
import styles from "./StudentReport.module.css";

const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2";
type Mode = "score" | "consultation" | "observation";

function EntryForm({ student, week, lastDay, mode, onSaved }: {
  student: string; week: string; lastDay: string; mode: Mode; onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<{ body: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const isScore = mode === "score";
  const special = mode === "observation";
  const noteLabel = special ? "특이사항" : "상담 내용";

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    if (!(isScore ? value("title") : value("note"))) {
      setMessage(isScore ? "시험명을 입력해 주세요." : noteLabel + "을 입력해 주세요.");
      return;
    }
    const record = isScore
      ? { student_id: student, exam_date: value("date"), subject: value("subject"), kind: value("kind"),
          title: value("title"), score: Number(value("score")) }
      : { student_id: student, [special ? "observed_on" : "consulted_on"]: value("date"), note: value("note") };
    inFlight.current = true;
    setSaving(true);
    setMessage("");
    try {
      const body = JSON.stringify(record);
      if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
      const table = isScore ? "student_exam_marks" : special ? "student_weekly_observations" : "student_parent_consultations";
      const { error } = await supabase.from(table).insert({ ...record, id: request.current.id });
      // A repeated request for the same draft may already have committed.
      if (error && error.code !== "23505") throw new Error(error.message);
      request.current = null;
      setOpen(false);
      setMessage("저장했습니다.");
      onSaved();
    } catch {
      setMessage("저장하지 못했습니다. 입력 내용을 확인하고 다시 시도해 주세요.");
    } finally {
      inFlight.current = false;
      setSaving(false);
    }
  }

  return <div className={styles.entry}>
    <button type="button" aria-expanded={open} disabled={saving} className={styles.add}
      onClick={() => { setMessage(""); setOpen(!open); }}>{open ? "입력 닫기" : isScore ? "시험 성적 입력" : special ? "특이사항 추가" : "상담 기록 추가"}</button>
    {open && <form onSubmit={save} className="my-3 rounded-lg bg-stone-50 p-4">
      <fieldset disabled={saving} className="grid gap-3 text-sm sm:grid-cols-2">
        <label>{isScore ? "시험일" : special ? "기록일" : "상담일"}<input required type="date" name="date" defaultValue={lastDay} min={week} max={lastDay} className={field} /></label>
        {isScore ? <>
          <label>과목<select name="subject" className={field}><option value="korean">국어</option><option value="english">영어</option></select></label>
          <label>시험 종류<select name="kind" className={field}><option value="mock">모의고사</option><option value="quiz">쪽지시험</option></select></label>
          <label>점수 (100점 만점)<input required type="number" name="score" min="0" max="100" step="0.01" className={field} /></label>
          <label className="sm:col-span-2">시험명<input required name="title" maxLength={120} className={field} /></label>
        </> : <label className="sm:col-span-2">{noteLabel}<textarea required name="note" rows={4} maxLength={5000} className={field} /></label>}
        <button className="justify-self-start rounded-lg bg-[#13181B] px-4 py-2 text-white">{saving ? "저장 중…" : "저장"}</button>
      </fieldset>
    </form>}
    {message && <p role="status" className="my-2 text-sm">{message}</p>}
  </div>;
}

function GoalEditor({ student, week, goals, onSaved }: { student: string; week: string; goals: Goals; onSaved: (goals: Goals) => void }) {
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  async function save(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (busy) return;
    const data = new FormData(event.currentTarget);
    const grade = (field: string) => data.get(field) ? Number(data.get(field)) : null;
    const edited = { university: String(data.get("university") ?? "").trim() || null, target_grade: grade("target_grade"), current_grade: grade("current_grade") };
    setBusy(true);
    try {
      const { error } = await supabase.from("student_weekly_goals").upsert({ student_id: student, week_start: week, ...edited },
        { onConflict: "student_id,week_start" });
      if (error) throw error;
      setOpen(false); setMessage("저장했습니다."); onSaved(edited);
    } catch { setMessage("저장하지 못했습니다. 다시 시도해 주세요."); }
    finally { setBusy(false); }
  }
  return <div className={styles.goalEditor}>
    <button className={styles.add} type="button" aria-expanded={open} disabled={busy}
      onClick={() => { setOpen(!open); setMessage(""); }}>{open ? "닫기" : "목표·등급 수정"}</button>
    {open && <form onSubmit={save} className={styles.goalForm}><fieldset disabled={busy}>
      <label>목표 대학<input name="university" className={field} defaultValue={goals.university ?? ""} maxLength={100} /></label>
      <label>목표 등급<input name="target_grade" type="number" min="1" max="9" className={field} defaultValue={goals.target_grade ?? ""} /></label>
      <label>현재 등급<input name="current_grade" type="number" min="1" max="9" className={field} defaultValue={goals.current_grade ?? ""} /></label>
      <button className={styles.add}>{busy ? "저장 중…" : "저장"}</button>
    </fieldset><p className={styles.meta}>선택한 주부터 적용됩니다. 현재 등급은 직접 입력합니다.</p></form>}
    {message && <p role="status" className={styles.meta}>{message}</p>}
  </div>;
}

function RecordList<T>({ items, rowKey, render, empty, loading }: {
  items?: T[]; rowKey: (r: T) => string; render: (r: T) => ReactNode; empty: string; loading: boolean;
}) {
  const [limit, setLimit] = useState(5);
  if (!items) return <p className={styles.listEmpty}>{loading ? "기록을 불러오는 중…" : "기록을 불러오지 못했습니다."}</p>;
  if (!items.length) return <p className={styles.listEmpty}>{empty}</p>;
  return <><ul className="divide-y divide-gray-200">{items.slice(0, limit).map(r => <li key={rowKey(r)} className="py-3">{render(r)}</li>)}</ul>
    {limit < items.length && <button className={styles.add} onClick={() => setLimit(n => n + 5)}>기록 더 보기</button>}</>;
}
type WeekData = { homework?: Homework[]; exams?: Score[]; notes?: DatedNote[]; observations?: DatedNote[]; goals?: Goals; errors: string[] };

function WeeklyDashboard({ student, name, week, today, onWeek }: {
  student: string; name?: string; week: string; today: string; onWeek: (week: string) => void;
}) {
  const end = shiftDay(week, 6);
  const lastDay = today < end ? today : end;
  const [data, setData] = useState<WeekData | null>(null);
  const [refresh, setRefresh] = useState(0);
  const reload = () => setRefresh(n => n + 1);
  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      const [hw, exams, notes, observations, goals] = await Promise.allSettled([
        fetchHomework(student, week, signal), fetchExams(student, shiftDay(week, -35), lastDay, signal),
        fetchNotes(student, week, lastDay, false, signal), fetchNotes(student, week, lastDay, true, signal),
        fetchGoals(student, week, signal),
      ]);
      if (signal.aborted) return;
      const next: WeekData = { errors: [] };
      if (hw.status === "fulfilled") next.homework = hw.value; else next.errors.push("숙제");
      if (exams.status === "fulfilled") next.exams = exams.value; else next.errors.push("시험");
      if (notes.status === "fulfilled") next.notes = notes.value; else next.errors.push("상담");
      if (observations.status === "fulfilled") next.observations = observations.value; else next.errors.push("특이사항");
      if (goals.status === "fulfilled") next.goals = goals.value; else next.errors.push("목표·등급");
      setData(next);
    }
    void load();
    return () => controller.abort();
  }, [student, week, lastDay, refresh]);
  const loading = data === null;
  const thisWeek = week === monday(today);
  const records = data?.exams?.filter(r => r.exam_date >= week);
  const printNote = (r: DatedNote) => <div className={styles.note}><time dateTime={r.date}>{r.date}</time><p>{r.note}</p></div>;
  const gradeText = (grade?: number | null) => grade ? grade + "등급" : "—";
  return <section aria-label="학생 학습 및 상담 기록" className={styles.dashboard}>
    <header className={styles.header}>
      <div><h2>{name ? name + " 학생 대시보드" : "학생 대시보드"}</h2></div>
      <dl className={styles.goals}>
        <div><dt>목표 대학</dt><dd>{data?.goals?.university || "—"}</dd></div>
        <div><dt>목표 등급</dt><dd>{gradeText(data?.goals?.target_grade)}</dd></div>
        <div><dt>현재 등급</dt><dd>{gradeText(data?.goals?.current_grade)}</dd></div>
      </dl>
      {data?.goals && <GoalEditor student={student} week={week} goals={data.goals}
        onSaved={goals => { setData(prior => prior && { ...prior, goals }); reload(); }} />}
    </header>
    <div className={styles.weekNav}><div><span>주간 기록</span><strong>{week.slice(0, 4)}. {shortDay(week)} – {shortDay(end)}</strong></div>
      <nav aria-label="주차 선택">
        <button type="button" onClick={() => onWeek(shiftDay(week, -7))}>‹ 이전 주</button>
        <button type="button" aria-current={thisWeek ? "date" : undefined} disabled={thisWeek} onClick={() => onWeek(monday(today))}>이번 주</button>
        <button type="button" disabled={thisWeek} onClick={() => onWeek(shiftDay(week, 7))}>다음 주 ›</button>
      </nav>
    </div>
    {Boolean(data?.errors.length) && <p className={styles.error} role="alert">{data?.errors.join("·")} 기록을 불러오지 못했습니다.
      <button onClick={reload}>다시 불러오기</button></p>}
    <StudentReportCharts homework={data?.homework} exams={data?.exams} notes={data?.notes} loading={loading} week={week}/>
    <div className={styles.recordsHeading}><h3>주간 상세 기록</h3><span>{shortDay(week)} – {shortDay(end)} · 최신순</span></div>
    <div className={styles.records}>
      <section className={styles.panel}><h4>시험 성적 기록</h4>
        <EntryForm student={student} week={week} lastDay={lastDay} mode="score" onSaved={reload} />
        <RecordList items={records} loading={loading} empty="이 주에 기록된 시험이 없습니다." rowKey={r => r.kind + r.id} render={r =>
          <div className={styles.recordRow}><div><p className={styles.recordTitle}>{r.title}</p>
            <p className={styles.meta}>{r.exam_date} · {subjectNames[r.subject]} · {examNames[r.kind]}</p></div>
            <div className={styles.recordNumber}><strong>{r.score === null ? "채점 대기" : Number(r.score) + "점"}</strong>
              {r.score !== null && <p className={styles.meta}>{r.change === null ? "첫 기록" : r.change === 0 ? "직전과 동일"
                : (r.change > 0 ? "+" : "") + Number(r.change) + "점"}</p>}</div></div>} />
      </section>
      <section className={styles.panel}><h4>학부모 상담 내역</h4>
        <EntryForm student={student} week={week} lastDay={lastDay} mode="consultation" onSaved={reload} />
        <RecordList items={data?.notes} loading={loading} empty="이 주에 등록된 상담이 없습니다." rowKey={r => r.id} render={printNote}/>
      </section>
    </div>
    <section className={styles.observations}><h4>특이사항</h4>
      <EntryForm student={student} week={week} lastDay={lastDay} mode="observation" onSaved={reload}/>
      <RecordList items={data?.observations} loading={loading} empty="이 주에 기록된 특이사항이 없습니다." rowKey={r => r.id} render={printNote}/>
    </section>
  </section>;
}

export default function StudentLearningHistory({ student, name }: { student: string; name?: string }) {
  const today = seoulToday();
  const [selected, setWeek] = useState<string | null>(null);
  const week = selected ?? monday(today);
  return <WeeklyDashboard key={student + week} student={student} name={name} today={today} week={week} onWeek={setWeek}/>;
}
