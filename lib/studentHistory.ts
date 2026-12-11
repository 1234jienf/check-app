import { supabase } from "@/lib/supabase";

export type Subject = "korean" | "english";
export type ExamKind = "mock" | "quiz" | "school" | "vocab" | "sentence" | "passage";
export type Homework = { subject: Subject; assigned: number; completed: number };
export type Score = { id: string; exam_date: string; subject: Subject; kind: ExamKind; title: string; score: number | null; change: number | null };
export type DatedNote = { id: string; date: string; note: string };
export type Goals = { university: string | null; target_grade: number | null; current_grade: number | null };
export const subjectNames = { korean: "국어", english: "영어" };
export const examNames = { mock: "모의고사", quiz: "쪽지시험", school: "내신(이전 기록)", vocab: "쪽지시험 · 단어", sentence: "쪽지시험 · 구문", passage: "쪽지시험 · 지문" };
export const emptyGoals: Goals = { university: null, target_grade: null, current_grade: null };
export const seoulToday = () => new Intl.DateTimeFormat("sv-SE", { timeZone: "Asia/Seoul" }).format(new Date());
export function shiftDay(day: string, days: number) {
  const date = new Date(day + "T00:00:00Z");
  date.setUTCDate(date.getUTCDate() + days);
  return date.toISOString().slice(0, 10);
}
export function monday(day: string) {
  return shiftDay(day, -(new Date(day + "T00:00:00Z").getUTCDay() + 6) % 7);
}
export const shortDay = (day: string) => day.slice(5).replace("-", ".");

type Query<T> = PromiseLike<{ data: T[] | null; error: { message: string } | null }>;
async function rows<T>(query: Query<T>) {
  const { data, error } = await query;
  if (error || !Array.isArray(data)) throw new Error(error?.message ?? "기록을 읽을 수 없습니다.");
  return data;
}
async function paged<T>(query: (offset: number, last: number) => Query<T>) {
  const result: T[] = [];
  for (let offset = 0; ; offset += 100) {
    const batch = await rows(query(offset, offset + 99));
    result.push(...batch);
    if (batch.length < 100) return result;
  }
}

export function fetchHomework(student: string, week: string, signal: AbortSignal) {
  return rows<Homework>(supabase.rpc("student_weekly_homework", { p_student_id: student, p_week_start: week }).abortSignal(signal));
}
export function fetchExams(student: string, start: string, end: string, signal: AbortSignal) {
  return paged<Score>((offset, last) => supabase.rpc("student_score_history", { p_student_id: student })
    .gte("exam_date", start).lte("exam_date", end).order("exam_date", { ascending: false })
    .order("created_at", { ascending: false }).order("kind").order("id", { ascending: false })
    .range(offset, last).abortSignal(signal));
}
export function fetchNotes(student: string, start: string, end: string, special: boolean, signal: AbortSignal) {
  const table = special ? "student_weekly_observations" : "student_parent_consultations";
  const date = special ? "observed_on" : "consulted_on";
  return paged<DatedNote>((offset, last) => supabase.from(table).select("id,date:" + date + ",note")
    .eq("student_id", student).gte(date, start).lte(date, end).order(date, { ascending: false })
    .order("created_at", { ascending: false }).order("id", { ascending: false })
    .range(offset, last).abortSignal(signal).returns<DatedNote[]>());
}
export async function fetchGoals(student: string, week: string, signal: AbortSignal) {
  const results = await rows<Goals>(supabase.from("student_weekly_goals").select("university,target_grade,current_grade")
    .eq("student_id", student).lte("week_start", week).order("week_start", { ascending: false }).limit(1).abortSignal(signal));
  return results[0] ?? emptyGoals;
}
