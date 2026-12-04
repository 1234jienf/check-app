import { useId, type ReactNode } from "react";

interface Passage {
  subject?: string | null;
  sub_category?: string | null;
  source?: string | null;
  exam_type?: string | null;
}

const grid = "grid grid-cols-1 gap-4 md:grid-cols-2 lg:grid-cols-3";

function examMonth(text?: string | null) {
  const match = text?.match(/(?:^|[^\d])(0?[1-9]|1[0-2])\s*월/);
  return match ? Number(match[1]) : 0;
}

function firstQuestion(passage: Passage) {
  const match = passage.source?.match(/(\d+)\s*[~～–-]\s*\d+\s*번/);
  return match ? Number(match[1]) : Infinity;
}

export default function GradeOneMonthList<T extends Passage>({
  passages,
  children,
}: {
  passages: T[];
  children: (passage: T) => ReactNode;
}) {
  const accordion = useId();
  const months = new Map<number, T[]>();
  const other: T[] = [];

  for (const passage of passages) {
    if (passage.subject === "english" || passage.sub_category !== "고1 작품") {
      other.push(passage);
      continue;
    }
    const month = examMonth(passage.source) || examMonth(passage.exam_type);
    const group = months.get(month);
    if (group) group.push(passage);
    else months.set(month, [passage]);
  }

  const orderedMonths = Array.from(months.keys()).sort((a, b) => (a || 13) - (b || 13));

  return (
    <>
      {months.size > 0 && (
        <section className="mb-4 space-y-2" aria-label="고1 작품">
          <h3 className="font-semibold">고1 작품</h3>
          {orderedMonths.map((month) => {
            const group = months.get(month)!;
            group.sort((a, b) => firstQuestion(a) - firstQuestion(b));
            return (
              <details key={month} name={accordion} className="rounded-lg border border-gray-200">
                <summary className="cursor-pointer px-4 py-3 font-medium">
                  {month ? `${month}월` : "월 미지정"} ({group.length}개)
                </summary>
                <div className={`${grid} p-3`}>{group.map(children)}</div>
              </details>
            );
          })}
        </section>
      )}
      {other.length > 0 && <div className={grid}>{other.map(children)}</div>}
    </>
  );
}
