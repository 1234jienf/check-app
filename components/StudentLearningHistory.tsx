"use client";

import { useEffect, useRef, useState, type FormEvent, type ReactNode } from "react";
import { supabase } from "@/lib/supabase";

type Subject = "korean" | "english";
type ExamKind = "mock" | "school" | "vocab" | "sentence" | "passage";
type Homework = { month_start: string; subject: Subject; assigned: number; completed: number };
type Score = { id: string; exam_date: string; subject: Subject; kind: ExamKind; title: string; score: number | null; change: number | null };
type Consultation = { id: string; consulted_on: string; note: string };

const subjectNames = { korean: "국어", english: "영어" };
const examNames = { mock: "모의고사", school: "내신", vocab: "단어", sentence: "구문", passage: "지문" };
const pageSize = 10;
const card = "rounded-xl bg-white p-5 text-[#13181B] shadow-sm md:p-6";
const field = "mt-1 w-full rounded-lg border border-gray-300 bg-white px-3 py-2";
const button = "rounded-lg border border-gray-400 px-3 py-2 text-sm font-medium disabled:opacity-50";

async function homeworkPage(student: string, from: number) {
  const { data, error } = await supabase.rpc("student_homework_history", { p_student_id: student })
    .order("month_start", { ascending: false }).order("subject")
    .range(from, from + pageSize);
  if (!error && !Array.isArray(data)) throw new Error("기록 형식을 확인할 수 없습니다.");
  return { data: data as Homework[] | null, error };
}
async function scorePage(student: string, from: number) {
  const { data, error } = await supabase.rpc("student_score_history", { p_student_id: student })
    .order("exam_date", { ascending: false }).order("created_at", { ascending: false })
    .order("kind").order("id", { ascending: false }).range(from, from + pageSize);
  if (!error && !Array.isArray(data)) throw new Error("기록 형식을 확인할 수 없습니다.");
  return { data: data as Score[] | null, error };
}
function consultationPage(student: string, from: number) {
  return supabase.from("student_parent_consultations").select("id, consulted_on, note")
    .eq("student_id", student).order("consulted_on", { ascending: false })
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(from, from + pageSize).returns<Consultation[]>();
}

type PageResult<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
function HistoryList<T>({ student, fetchPage, rowKey, render, empty }: {
  student: string;
  fetchPage: (student: string, from: number) => PageResult<T>;
  rowKey: (row: T) => string;
  render: (row: T) => ReactNode;
  empty: string;
}) {
  const [rows, setRows] = useState<T[]>([]);
  const [offset, setOffset] = useState(0);
  const [retry, setRetry] = useState(0);
  const [more, setMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState("");

  useEffect(() => {
    let active = true;
    async function read() {
      try {
        const { data, error } = await fetchPage(student, offset);
        if (!active) return;
        if (error) throw new Error(error.message);
        const page = data ?? [];
        setRows(prior => {
          const merged = new Map(prior.map(row => [rowKey(row), row]));
          for (const row of page.slice(0, pageSize)) merged.set(rowKey(row), row);
          return Array.from(merged.values());
        });
        setMore(page.length > pageSize);
      } catch {
        if (active) setError("기록을 불러오지 못했습니다.");
      } finally {
        if (active) setLoading(false);
      }
    }
    void read();
    return () => { active = false; };
  }, [student, fetchPage, rowKey, offset, retry]);

  return <>
    {rows.length > 0 && <ul className="divide-y divide-gray-200">
      {rows.map(row => <li className="py-3" key={rowKey(row)}>{render(row)}</li>)}
    </ul>}
    {loading ? <p role="status" className="py-3 text-sm text-gray-600">불러오는 중…</p>
      : error ? <p role="alert" className="py-3 text-sm">{error} <button className="underline" onClick={() => {
        setError(""); setLoading(true); setRetry(n => n + 1);
      }}>다시 불러오기</button></p>
      : rows.length === 0 ? <p className="py-3 text-sm text-gray-600">{empty}</p>
      : more && <button className={button} onClick={() => { setLoading(true); setOffset(n => n + pageSize); }}>이전 기록 더 보기</button>}
  </>;
}

const monthKey = (r: Homework) => r.month_start + r.subject;
const scoreKey = (r: Score) => r.kind + r.id;
const consultationKey = (r: Consultation) => r.id;

function EntryForm({ student, mode, onSaved }: {
  student: string; mode: "score" | "consultation"; onSaved: () => void;
}) {
  const [open, setOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [message, setMessage] = useState("");
  const request = useRef<{ body: string; id: string } | null>(null);
  const inFlight = useRef(false);
  const isScore = mode === "score";
  const today = new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());

  async function save(e: FormEvent<HTMLFormElement>) {
    e.preventDefault();
    if (inFlight.current) return;
    const form = new FormData(e.currentTarget);
    const value = (name: string) => String(form.get(name) ?? "").trim();
    if (!(isScore ? value("title") : value("note"))) {
      setMessage(isScore ? "시험명을 입력해 주세요." : "상담 내용을 입력해 주세요.");
      return;
    }
    const record = isScore
      ? { student_id: student, exam_date: value("date"), subject: value("subject"), kind: value("kind"),
          title: value("title"), score: Number(value("score")) }
      : { student_id: student, consulted_on: value("date"), note: value("note") };
    inFlight.current = true;
    setSaving(true);
    setMessage("");
    try {
      const body = JSON.stringify(record);
      if (request.current?.body !== body) request.current = { body, id: crypto.randomUUID() };
      const table = isScore ? "student_exam_marks" : "student_parent_consultations";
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

  return <div className="mt-3">
    <button type="button" aria-expanded={open} disabled={saving} className={button}
      onClick={() => { setMessage(""); setOpen(!open); }}>{open ? "입력 닫기" : isScore ? "시험 성적 입력" : "상담 기록 추가"}</button>
    {open && <form onSubmit={save} className="mt-3 rounded-lg bg-stone-50 p-4">
      <fieldset disabled={saving} className="grid gap-3 text-sm sm:grid-cols-2">
        <label>{isScore ? "시험일" : "상담일"}<input required type="date" name="date" defaultValue={today} max={today} className={field} /></label>
        {isScore ? <>
          <label>과목<select name="subject" className={field}><option value="korean">국어</option><option value="english">영어</option></select></label>
          <label>시험 종류<select name="kind" className={field}><option value="mock">모의고사</option><option value="school">내신</option></select></label>
          <label>점수 (100점 만점)<input required type="number" name="score" min="0" max="100" step="0.01" className={field} /></label>
          <label className="sm:col-span-2">시험명<input required name="title" maxLength={120} className={field} /></label>
        </> : <label className="sm:col-span-2">상담 내용<textarea required name="note" rows={4} maxLength={5000} className={field} /></label>}
        <button className="justify-self-start rounded-lg bg-[#13181B] px-4 py-2 text-white">{saving ? "저장 중…" : "저장"}</button>
      </fieldset>
    </form>}
    <p role="status" className="mt-1 text-sm">{message}</p>
  </div>;
}

export default function StudentLearningHistory({ student, name }: { student: string; name?: string }) {
  const [scoresVersion, setScoresVersion] = useState(0);
  const [notesVersion, setNotesVersion] = useState(0);
  return <section aria-label="학생 학습 및 상담 기록" className="mt-6 space-y-4">
    <h2 className="text-xl font-bold">{name ? name + " 학생 기록" : "학생 학습·상담 기록"}</h2>
    <section className={card}>
      <h3 className="text-lg font-bold">숙제 이행률</h3>
      <p className="mt-1 text-sm text-gray-600">오늘까지 배정된 선생님 숙제 중 완료 체크한 항목의 비율입니다.</p>
      <HistoryList student={student} fetchPage={homeworkPage} rowKey={monthKey} empty="배정된 숙제가 없습니다." render={r => {
        const rate = Math.round(100 * r.completed / r.assigned);
        return <div>
          <div className="flex flex-wrap items-baseline justify-between gap-2">
            <span>{r.month_start.slice(0, 7)} · {subjectNames[r.subject]}</span>
            <span><strong>{rate}%</strong> <span className="text-sm text-gray-600">({r.completed}/{r.assigned}개 완료)</span></span>
          </div>
          <progress className="mt-2 block h-2 w-full accent-[#485d56]" max={r.assigned} value={r.completed}
            aria-label={r.month_start.slice(0, 7) + " " + subjectNames[r.subject] + " 숙제 이행률"} />
        </div>;
      }} />
    </section>
    <section className={card}>
      <h3 className="text-lg font-bold">시험 성적 변화</h3>
      <p className="mt-1 text-sm text-gray-600">같은 과목·종류의 직전 채점 결과와 비교합니다.</p>
      <EntryForm student={student} mode="score" onSaved={() => setScoresVersion(n => n + 1)} />
      <HistoryList key={scoresVersion} student={student} fetchPage={scorePage} rowKey={scoreKey} empty="기록된 시험이 없습니다." render={r =>
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div><p className="font-semibold">{r.title}</p><p className="text-sm text-gray-600">{r.exam_date} · {subjectNames[r.subject]} · {examNames[r.kind]}</p></div>
          <div className="text-right"><strong>{r.score === null ? "채점 대기" : Number(r.score) + "점"}</strong>
            {r.score !== null && <p className="text-sm text-gray-600">{r.change === null ? "첫 기록" : r.change === 0 ? "직전과 동일"
              : (r.change > 0 ? "+" : "") + Number(r.change) + "점"}</p>}
          </div>
        </div>} />
    </section>
    <section className={card}>
      <h3 className="text-lg font-bold">학부모 상담 내역</h3>
      <EntryForm student={student} mode="consultation" onSaved={() => setNotesVersion(n => n + 1)} />
      <HistoryList key={notesVersion} student={student} fetchPage={consultationPage} rowKey={consultationKey}
        empty="등록된 학부모 상담이 없습니다." render={r => <><time className="text-sm text-gray-600">{r.consulted_on}</time>
          <p className="mt-1 whitespace-pre-wrap break-words">{r.note}</p></>} />
    </section>
  </section>;
}
