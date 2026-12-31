"use client";

import { useEffect, useState } from "react";
import { readingLayout, inReadingLayout } from "@/lib/readingSections";
import { supabase } from "@/lib/supabase";
import { CheckpointDeleteButton } from "@/components/CheckpointDeleteButton";
import { useParams } from "next/navigation";

export default function EditPassage() {
  const { id } = useParams();
  const [checkpoints, setCheckpoints] = useState<any[]>([]);
  const [newPoint, setNewPoint] = useState("");
  const [newParagraph, setNewParagraph] = useState(1);

  const [layout, setLayout] = useState(() => readingLayout(null));

  // 체크포인트 불러오기
  const loadCheckpoints = async () => {
    const { data: passage, error } = await supabase.from("passages").select("title,source,subject,sub_category,literary_type,content").eq("id", id).single();
    if (error) return;
    const current = readingLayout(passage);
    setLayout(current);
    const { data } = await supabase
      .from("checkpoints")
      .select("*")
      .eq("passage_id", id)
      .order("paragraph", { ascending: true })
      .order("order_num", { ascending: true });

    setCheckpoints((data || []).map(cp => inReadingLayout(current, cp)));
  };

  useEffect(() => {
    if (id) loadCheckpoints();
  }, [id]);

  // 체크포인트 추가
  const addCheckpoint = async () => {
    if (!newPoint.trim() || !layout.sections[newParagraph-1]) return;

    // 같은 문단 내에서의 순서 계산
    const sameParagraphCheckpoints = checkpoints.filter(
      (cp: any) => (cp.paragraph || 1) === newParagraph
    );
    const nextOrderNum = sameParagraphCheckpoints.length + 1;

    const { error } = await supabase.from("checkpoints").insert([
      {
        passage_id: id,
        text: newPoint,
        paragraph: newParagraph,
        ...(layout.grouped ? { grouped_paragraph: true } : {}),
        order_num: nextOrderNum,
      },
    ]);

    if (error) { alert("저장 실패: " + error.message); return; }
    setNewPoint("");
    setNewParagraph(1);
    loadCheckpoints();
  };

  function handleCheckpointDeleted(checkpointId: string) {
    setCheckpoints((rows) => rows.filter((row) => row.id !== checkpointId));
  }

  return (
    <div className="p-10 max-w-xl mx-auto flex flex-col gap-6">
      <h1 className="text-2xl font-bold">체크포인트 수정</h1>

      {/* 기존 체크포인트 목록 (문단별로 그룹화) */}
      <div className="flex flex-col gap-6">
        {(() => {
          const groupedByParagraph: Record<number, any[]> = {};
          checkpoints.forEach((cp: any) => {
            const paraNum = cp.paragraph || 1;
            if (!groupedByParagraph[paraNum]) {
              groupedByParagraph[paraNum] = [];
            }
            groupedByParagraph[paraNum].push(cp);
          });

          return Object.keys(groupedByParagraph)
            .sort((a, b) => Number(a) - Number(b))
            .map((paraNum) => (
              <div key={paraNum}>
                <h3 className="font-semibold text-lg mb-3">
                  {paraNum}문단
                </h3>
                <div className="flex flex-col gap-3">
                  {groupedByParagraph[Number(paraNum)].map((cp: any) => (
                    <div
                      key={cp.id}
                      className="p-3 border rounded flex justify-between items-center gap-2"
                    >
                      <span className="min-w-0 break-words">
                        {cp.order_num}. {cp.text}
                      </span>
                      {typeof id === "string" && (
                        <CheckpointDeleteButton passageId={id} checkpoint={cp} onDeleted={handleCheckpointDeleted} />
                      )}
                    </div>
                  ))}
                </div>
              </div>
            ));
        })()}

        {checkpoints.length === 0 && (
          <p className="text-gray-500">아직 체크포인트가 없습니다.</p>
        )}
      </div>

      {/* 신규 체크포인트 추가 */}
      <div className="flex flex-col gap-3">
        <div className="flex gap-3">
          <input
            type="number"
            min="1"
            max={layout.sections.length}
            className="border p-2 w-24"
            placeholder="문단"
            value={newParagraph}
            onChange={(e) => setNewParagraph(Number(e.target.value) || 1)}
          />
          <input
            className="border p-2 flex-1"
            placeholder="새 체크포인트 내용"
            value={newPoint}
            onChange={(e) => setNewPoint(e.target.value)}
          />
          <button
            className="bg-blue-500 text-white px-4 rounded"
            onClick={addCheckpoint}
          >
            추가
          </button>
        </div>
      </div>
    </div>
  );
}
