import type { WorkGrade } from "@/lib/workGrade";

export default function WorkGradeFilter({ value, onChange }: {
  value: WorkGrade | null;
  onChange: (grade: WorkGrade | null) => void;
}) {
  return (
    <div role="group" aria-label="학년별 작품" className="mb-4 flex flex-wrap gap-2">
      {([null, 1, 2] as const).map((grade) => (
        <button
          key={grade ?? "all"}
          type="button"
          aria-pressed={value === grade}
          onClick={() => onChange(grade)}
          className={`rounded-lg border px-4 py-2 font-semibold ${value === grade
            ? "border-gray-900 bg-gray-900 text-white"
            : "border-gray-300 bg-white text-gray-900 hover:bg-gray-100"}`}
        >
          {grade ? `고${grade} 작품` : "전체"}
        </button>
      ))}
    </div>
  );
}
