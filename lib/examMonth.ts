export function monthFromLabel(label?: string | null) {
  const match = label?.match(/(?:^|[^\d])(0?[1-9]|1[0-2])\s*월/);
  return match ? Number(match[1]) : 0;
}

function examMonth(label?: string | null) {
  const month = monthFromLabel(label);
  if (month) return month;
  return label && /수능|대학수학능력시험/.test(label) && !/모의|학평/.test(label) ? 11 : 0;
}

export function compareExamLabels(a: string, b: string) {
  return (examMonth(a) || 13) - (examMonth(b) || 13);
}

type Passage = {
  year?: string | number | null;
  category?: string | null;
  exam_type?: string | null;
  source?: string | null;
};

function passageExamMonth(passage: Passage) {
  return examMonth(passage.exam_type) || examMonth(passage.source) || 13;
}

export function compareStudentPassages(a: Passage, b: Passage) {
  const yearA = parseInt(String(a.year).slice(0, 4), 10) || 0;
  const yearB = parseInt(String(b.year).slice(0, 4), 10) || 0;
  if (yearA !== yearB) return yearB - yearA;

  // The dashboard groups passages by category before sorting them.
  const isExam = a.category === "기출" || a.category === "평가원";
  const monthOrder = isExam
    ? passageExamMonth(a) - passageExamMonth(b)
    : monthFromLabel(b.source) - monthFromLabel(a.source);
  return monthOrder || (b.source || "").localeCompare(a.source || "");
}
