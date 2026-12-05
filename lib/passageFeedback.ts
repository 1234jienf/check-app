import { supabase } from "@/lib/supabase";

export const feedbackCategory = "피드백";

export type StudentEntry = {
  id: number;
  paragraph: number;
  paragraph_index?: number;
  grouped_paragraph?: boolean;
  category: string | null;
  attempt_number: number | null;
  checkpoint_text: string | null;
  highlighted_text: string | null;
  reason: string | null;
};
export type SavedFeedback = { student_submission_id: number; feedback_text: string };
export type PassageComment = {
  id: string;
  student_submission_id: number;
  parent_comment_id: string | null;
  comment_text: string;
  student_id: string | null;
};

export async function loadStudentEntries(userId: string, passageId: string) {
  const { data: records, error } = await supabase.from("student_checkpoint_record")
    .select("*").eq("user_id", userId).eq("passage_id", passageId)
    .order("attempt_number", { ascending: false, nullsFirst: false })
    .order("created_at", { ascending: false, nullsFirst: false }).order("id");
  if (error) throw error;
  const entries: StudentEntry[] = records ?? [];
  const ids = entries.map(entry => entry.id);
  if (!ids.length) return { entries, feedbacks: [] as SavedFeedback[], comments: [] as PassageComment[] };

  const [feedback, threads] = await Promise.all([
    supabase.from("student_feedback").select("student_submission_id,feedback_text")
      .eq("student_id", userId).in("student_submission_id", ids),
    supabase.from("teacher_comments").select("id,student_submission_id,parent_comment_id,comment_text,student_id")
      .in("student_submission_id", ids).order("created_at").order("id"),
  ]);
  if (feedback.error) throw feedback.error;
  if (threads.error) throw threads.error;
  return { entries, feedbacks: feedback.data as SavedFeedback[], comments: threads.data as PassageComment[] };
}

export async function saveStudentFeedback(passageId: string, paragraph: number, text: string, grouped = false) {
  const { data, error } = await supabase.rpc("save_passage_feedback", {
    p_passage_id: passageId, p_paragraph: paragraph, p_text: text, ...(grouped ? { p_grouped: true } : {}),
  }).single<StudentEntry>();
  if (error || !data) throw error ?? new Error("피드백을 저장하지 못했어요.");
  return data;
}
