export type WorkGrade = 1 | 2;

export interface WorkPassage {
  subject?: string | null;
  other_grade?: number | null;
  sub_category?: string | null;
  source?: string | null;
  exam_type?: string | null;
}

export function workGrade(passage: WorkPassage): WorkGrade | null {
  if (passage.subject && passage.subject !== "korean") return null;
  if (passage.other_grade === 1 || passage.other_grade === 2) return passage.other_grade;

  const label = passage.sub_category?.match(/(?:^|,)\s*고\s*([12])\s*작품\s*(?:,|$)/);
  const exam = label || passage.source?.match(/고\s*([12])(?:학년)?\s*(?:전국연합학력평가|학평)/);
  if (!exam) return null;
  return exam[1] === "1" ? 1 : 2;
}
