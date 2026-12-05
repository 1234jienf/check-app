"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { useParams } from "next/navigation";
import { readingLayout, inReadingLayout } from "@/lib/readingSections";
import { PassageVocabulary } from "@/components/PassageVocabulary";
import { displayParagraph, hasLiteraryLines } from "@/lib/literaryText";
import { supabase } from "@/lib/supabase";
import { feedbackCategory, loadStudentEntries, saveStudentFeedback } from "@/lib/passageFeedback";
import type { PassageComment, StudentEntry } from "@/lib/passageFeedback";

type Passage = { id: string; title: string; source: string | null; difficulty: string | null; content: string | null; category: string; subject: string | null; literary_type: string | null; sub_category: string | null };
type Note = { id: string; paragraph: number | null; text: string; category: string | null; highlighted_text: string | null; highlight_start: number | null; highlight_end: number | null };
type History = Awaited<ReturnType<typeof loadStudentEntries>>;
const backPages: Record<string, string> = { "기출": "gichul", EBS: "ebs", LEET: "leet", "기타": "other" };
const smallButton = "rounded-lg bg-[#13181B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40";

function HighlightedParagraph({ text, notes }: { text: string; notes: Note[] }) {
  const ranges: [number, number][] = [];
  for (const note of notes) {
    const quote = note.highlighted_text;
    if (!quote) continue;
    let start = note.highlight_start;
    if (start == null || start < 0 || text.slice(start, start + quote.length) !== quote) {
      start = text.indexOf(quote);
      if (start < 0 || text.indexOf(quote, start + 1) !== -1) continue;
    }
    ranges.push([start, start + quote.length]);
  }
  ranges.sort((a, b) => a[0] - b[0]);
  const merged: [number, number][] = [];
  for (const [start, end] of ranges) {
    const last = merged[merged.length - 1];
    if (last && start <= last[1]) last[1] = Math.max(last[1], end);
    else merged.push([start, end]);
  }
  let cursor = 0;
  const parts = merged.map(([start, end]) => {
    const before = text.slice(cursor, start);
    cursor = end;
    return <span key={start}>{before}<mark className="bg-[#f5e6b5] text-inherit">{text.slice(start, end)}</mark></span>;
  });
  return <p className="whitespace-pre-wrap leading-8">{parts}{text.slice(cursor)}</p>;
}

function FeedbackBox({ passageId, paragraph, initial, onSaved, grouped }: {
  passageId: string; paragraph: number; initial: string; grouped: boolean;
  onSaved: (record: StudentEntry, text: string) => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [saved, setSaved] = useState(initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const fieldId = `feedback-${paragraph}`;
  async function save() {
    const text = draft.trim();
    if (busy || !text || text === saved) return;
    setBusy(true);
    setMessage("");
    try {
      const record = await saveStudentFeedback(passageId, paragraph, text, grouped);
      onSaved(record, text);
      setSaved(text);
      setMessage("저장했어요.");
    } catch {
      setMessage("저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }
  return <form className="mt-5" onSubmit={event => { event.preventDefault(); void save(); }}>
    <label htmlFor={fieldId} className="font-semibold">내 피드백</label>
    <textarea id={fieldId} className="my-2 block min-h-24 w-full rounded-lg border border-[#bbb9b6] bg-white p-3 text-base"
      value={draft} disabled={busy} onChange={event => { setDraft(event.target.value); setMessage(""); }}
      placeholder="놓쳤던 부분이나 다음에 적용할 점을 적어 보세요." />
    <div className="flex items-center gap-3">
      <button type="submit" disabled={busy || !draft.trim() || draft.trim() === saved} className={smallButton}>
        {busy ? "저장 중…" : "피드백 저장"}
      </button>
      <span role="status" className="text-sm">{message}</span>
    </div>
  </form>;
}

function Discussion({ comment, replies, userId }: { comment: PassageComment; replies: PassageComment[]; userId: string }) {
  const [thread, setThread] = useState(replies);
  const [draft, setDraft] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState("");
  async function reply() {
    if (!draft.trim() || busy) return;
    setBusy(true);
    setError("");
    try {
      const result = await supabase.from("teacher_comments").insert({
        student_submission_id: comment.student_submission_id, parent_comment_id: comment.id,
        student_id: userId, comment_text: draft.trim(),
      }).select("id,student_submission_id,parent_comment_id,comment_text,student_id").single();
      if (result.error) throw result.error;
      setThread(previous => [...previous, result.data]);
      setDraft("");
    } catch {
      setError("답글을 저장하지 못했어요.");
    } finally {
      setBusy(false);
    }
  }
  return <div className="mt-3 rounded-lg bg-[#f2f1ef] p-3 text-sm">
    <strong>선생님 댓글</strong><p className="whitespace-pre-wrap">{comment.comment_text}</p>
    {thread.map(item => <p className="mt-2 whitespace-pre-wrap border-l-2 pl-3" key={item.id}>
      <strong>{item.student_id === userId ? "내 답글" : "선생님 답글"}</strong> {item.comment_text}
    </p>)}
    <details className="mt-2"><summary className="cursor-pointer">답글 쓰기</summary>
      <textarea aria-label="답글" className="my-2 block w-full rounded border bg-white p-2" value={draft}
        disabled={busy} onChange={event => setDraft(event.target.value)} />
      <button className={smallButton} type="button" disabled={busy || !draft.trim()} onClick={reply}>답글 저장</button>
      {error && <span role="alert" className="ml-2">{error}</span>}
    </details>
  </div>;
}

function EntryHistory({ entries, history, userId }: { entries: StudentEntry[]; history: History; userId: string }) {
  return <details className="mt-4 border-t border-[#dedbd7] pt-3 text-sm">
    <summary className="cursor-pointer">이전 작성 기록과 댓글</summary>
    {entries.map(entry => <div key={entry.id} className="mt-3 border-l-2 pl-3">
      <strong>{entry.paragraph || entry.paragraph_index || 1}문단 · {entry.category === feedbackCategory ? "내 피드백" : `${entry.attempt_number || 1}차 체크포인트`}</strong>
      {entry.highlighted_text && <blockquote>{entry.highlighted_text}</blockquote>}
      {entry.category !== feedbackCategory && <p className="whitespace-pre-wrap">{entry.checkpoint_text || (entry.reason ? `모름 · ${entry.reason}` : "체크포인트 없음")}</p>}
      {history.feedbacks.filter(f => f.student_submission_id === entry.id).map(f =>
        <p key={entry.id} className="mt-1 whitespace-pre-wrap"><strong>내 피드백</strong> {f.feedback_text}</p>)}
      {history.comments.filter(c => c.student_submission_id === entry.id && !c.parent_comment_id).map(c =>
        <Discussion key={c.id} comment={c} userId={userId} replies={history.comments.filter(reply => reply.parent_comment_id === c.id)} />)}
    </div>)}
  </details>;
}

function PassageReader({ passageId, userId, routeSubject }: { passageId: string; userId: string; routeSubject?: string }) {
  const [lesson, setLesson] = useState<{ passage: Passage; notes: Note[] } | null>(null);
  const [history, setHistory] = useState<History | null>(null);
  const [lessonError, setLessonError] = useState(false);
  const [historyError, setHistoryError] = useState(false);
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setLessonError(false);
    setHistoryError(false);
    async function readLesson() {
      const [passage, notes] = await Promise.all([
        supabase.from("passages").select("id,title,source,difficulty,content,category,subject,literary_type,sub_category").eq("id", passageId).single(),
        supabase.from("checkpoints").select("*")
          .eq("passage_id", passageId).order("order_num").order("id"),
      ]);
      if (passage.error || notes.error) throw new Error("passage");
      if (active) setLesson({ passage: passage.data, notes: notes.data ?? [] });
    }
    void readLesson().catch(() => { if (active) setLessonError(true); });
    void loadStudentEntries(userId, passageId).then(result => { if (active) setHistory(result); })
      .catch(() => { if (active) setHistoryError(true); });
    return () => { active = false; };
  }, [passageId, userId, retry]);
  function rememberFeedback(record: StudentEntry, text: string) {
    setHistory(current => {
      if (!current) return current;
      return { ...current, entries: [record, ...current.entries.filter(e => e.id !== record.id)], feedbacks: [
        { student_submission_id: record.id, feedback_text: text },
        ...current.feedbacks.filter(f => f.student_submission_id !== record.id),
      ] };
    });
  }
  const subject = routeSubject || (lesson ? lesson.passage.subject || "korean" : undefined);
  useEffect(() => {
    if (subject && sessionStorage.getItem("selectedSubject") !== subject) {
      sessionStorage.setItem("selectedSubject", subject);
      window.dispatchEvent(new CustomEvent("subjectChanged", { detail: { subject } }));
    }
  }, [subject]);
  const retryButton = <button className="ml-2 underline" onClick={() => setRetry(n => n + 1)}>다시 불러오기</button>;
  if (lessonError) return <p className="p-6" role="alert">지문과 선생님 체크포인트를 불러오지 못했어요.{retryButton}</p>;
  if (!lesson) return <p role="status" className="p-6">지문을 불러오는 중…</p>;
  const { passage, notes } = lesson;
  const layout = readingLayout(passage);
  const paragraphs = layout.sections.map(section => section.text);
  const teacherNotes = notes.map(note => inReadingLayout(layout,note));
  const studentEntries = history?.entries.map(entry => inReadingLayout(layout,entry)) ?? [];
  const home = subject === "english" ? "/student/english" : "/student/korean";
  const list = backPages[passage.category];
  const extra = studentEntries.filter(e => (e.paragraph || e.paragraph_index || 1) > paragraphs.length) ?? [];
  return <main className="min-h-screen bg-[#f0eeeb] px-4 py-6 text-[#13181b] md:py-10">
    <div className="mx-auto max-w-3xl">
      <Link className="text-sm underline underline-offset-4" href={list ? `${home}/passages/${list}` : home}>지문 목록으로 돌아가기</Link>
      <header className="my-6 border-b-2 border-[#13181b] pb-4">
        <h1 className="text-2xl font-bold md:text-3xl">{passage.title}</h1>
        {passage.source && <p className="mt-2 text-sm">{passage.source}</p>}
        {passage.difficulty && <p className="text-sm">난이도 {passage.difficulty}</p>}
      </header>
      {historyError && <p role="alert" className="mb-4">내 기록을 불러오지 못했어요.{retryButton}</p>}
      {paragraphs.length === 0 && <p>등록된 지문 본문이 없어요.</p>}
      {paragraphs.map((paragraph, index) => {
        const number = index + 1;
        const teacher = teacherNotes.filter(note => (note.paragraph || 1) === number);
        const entries = studentEntries.filter(e => (e.paragraph || e.paragraph_index || 1) === number) ?? [];
        const writable = layout.grouped ? entries.filter(e => e.grouped_paragraph) : entries;
        const direct = writable.find(e => e.category === feedbackCategory);
        const previous = writable.find(e => history?.feedbacks.some(f => f.student_submission_id === e.id));
        const target = direct || previous || writable[0];
        const initial = history?.feedbacks.find(f => f.student_submission_id === target?.id)?.feedback_text ?? "";
        const past = entries.filter(e => e.id !== direct?.id);
        const comments = history?.comments.filter(c => direct && c.student_submission_id === direct.id && !c.parent_comment_id);
        return <section key={number} aria-label={`${number}문단`} className="mb-5 rounded-xl border border-[#d6d4d1] bg-white p-4 md:p-6">
          <h2 className="mb-3 text-lg font-bold">{number}문단</h2>
          <HighlightedParagraph text={displayParagraph(paragraph, hasLiteraryLines(passage))} notes={teacher} />
          <div className="mt-5 rounded-lg bg-[#f3f2ef] p-4">
            <h3 className="font-semibold">선생님 체크포인트</h3>
            {teacher.length === 0 && <p className="mt-1 text-sm">아직 등록된 체크포인트가 없어요.</p>}
            {teacher.map(note => <div className="mt-3" key={note.id}>
              {note.category && <strong className="text-sm">{note.category}</strong>}
              {note.highlighted_text && <blockquote className="my-1 border-l-2 border-[#999] pl-2 text-sm whitespace-pre-wrap">{note.highlighted_text}</blockquote>}
              <p className="whitespace-pre-wrap">{note.text}</p>
            </div>)}
          </div>
          {history && <FeedbackBox passageId={passageId} paragraph={number} grouped={layout.grouped} initial={initial} onSaved={rememberFeedback} />}
          {!history && !historyError && <p className="mt-3 text-sm" role="status">내 피드백을 불러오는 중…</p>}
          {history && comments?.map(c => <Discussion key={c.id} comment={c} userId={userId} replies={history.comments.filter(r => r.parent_comment_id === c.id)} />)}
          {history && past.length > 0 && <EntryHistory entries={past} history={history} userId={userId} />}
        </section>;
      })}
      {history && extra.length > 0 && <EntryHistory entries={extra} history={history} userId={userId} />}
      {hasLiteraryLines(passage) && <PassageVocabulary userId={userId} passageId={passageId} />}
    </div>
  </main>;
}

export default function StudentPassageReader({ subject }: { subject?: "korean" | "english" }) {
  const { id } = useParams<{ id: string }>();
  const [userId, setUserId] = useState<string | null | undefined>(undefined);
  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((_event, session) => setUserId(session?.user.id || null));
    return () => data.subscription.unsubscribe();
  }, []);
  if (userId === undefined) return <p className="p-6" role="status">지문을 불러오는 중…</p>;
  if (!userId) return <p className="p-6">로그인 후 지문을 볼 수 있어요. <Link className="underline" href="/login">로그인</Link></p>;
  return <PassageReader key={`${userId}:${id}`} passageId={id} userId={userId} routeSubject={subject} />;
}
