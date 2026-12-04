import { useId, type ReactNode } from "react";

import { workGrade, type WorkGrade, type WorkPassage } from "@/lib/workGrade";

const grid = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";

function examMonth(text?: string | null) {
  const match = text?.match(/(?:^|[^\d])(0?[1-9]|1[0-2])\s*월/);
  return match ? Number(match[1]) : 0;
}

function firstQuestion(passage: WorkPassage) {
  const match = passage.source?.match(/(\d+)\s*[~～–-]\s*\d+\s*번/);
  return match ? Number(match[1]) : Infinity;
}

export default function GradeMonthList<T extends WorkPassage>({
  passages,
  children,
}: {
  passages: T[];
  children: (passage: T) => ReactNode;
}) {
  const accordion = useId();
  const grades = new Map<WorkGrade, Map<number, T[]>>();
  const other: T[] = [];

  for (const passage of passages) {
    const grade = workGrade(passage);
    if (!grade) {
      other.push(passage);
      continue;
    }
    const months = grades.get(grade) ?? new Map<number, T[]>();
    grades.set(grade, months);
    const month = examMonth(passage.source) || examMonth(passage.exam_type);
    const group = months.get(month);
    if (group) group.push(passage);
    else months.set(month, [passage]);
  }

  return (
    <>
      {([1, 2] as const).map((grade) => {
        const months = grades.get(grade);
        if (!months) return null;
        const orderedMonths = [...months].sort(([a], [b]) => (a || 13) - (b || 13));
        return (
          <section key={grade} className="mb-4 space-y-2" aria-label={"고" + grade + " 작품"}>
            <h3 className="font-semibold">고{grade} 작품</h3>
            {orderedMonths.map(([month, group]) => {
              const sorted = group.sort((a, b) => firstQuestion(a) - firstQuestion(b));
              return (
                <details key={month} name={accordion} className="rounded-lg border border-gray-200">
                  <summary className="cursor-pointer px-4 py-3 font-medium">
                    {month ? `${month}월` : "월 미지정"} ({group.length}개)
                  </summary>
                  <div className={`${grid} p-3`}>{sorted.map(children)}</div>
                </details>
              );
            })}
          </section>
        );
      })}
      {other.length > 0 && <div className={grid}>{other.map(children)}</div>}
    </>
  );
}
