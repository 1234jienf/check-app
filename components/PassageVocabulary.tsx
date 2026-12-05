"use client";

import { useEffect, useState } from "react";
import { supabase } from "@/lib/supabase";

export function PassageVocabulary({ userId, passageId }: { userId: string; passageId: string }) {
  const [saved, setSaved] = useState<string | null>(null);
  const [words, setWords] = useState("");
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");
  const [retry, setRetry] = useState(0);
  useEffect(() => {
    let active = true;
    setSaved(null);
    setMessage("");
    async function load() {
      try {
        const { data, error } = await supabase
          .from("passage_vocabulary_notes")
          .select("words")
          .eq("user_id", userId)
          .eq("passage_id", passageId)
          .maybeSingle();
        if (error) throw error;
        if (active) {
          setWords(data?.words ?? "");
          setSaved(data?.words ?? "");
        }
      } catch {
        if (active) setMessage("어휘 기록을 불러오지 못했어요.");
      }
    }
    void load();
    return () => {
      active = false;
    };
  }, [userId, passageId, retry]);

  async function save() {
    if (saved === null || busy || words === saved) return;
    setBusy(true);
    try {
      const { error } = await supabase
        .from("passage_vocabulary_notes")
        .upsert({ user_id: userId, passage_id: passageId, words }, { onConflict: "user_id,passage_id" });
      if (error) throw error;
      setSaved(words);
      setMessage("저장했어요.");
    } catch {
      setMessage("어휘를 저장하지 못했어요. 다시 시도해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <section className="mb-5 rounded-xl border border-[#d6d4d1] bg-white p-4 md:p-6">
      <label htmlFor="passage-vocabulary" className="text-lg font-bold">
        몰랐던 단어
      </label>
      <textarea
        id="passage-vocabulary"
        className="my-3 block min-h-24 w-full rounded-lg border border-[#bbb9b6] p-3"
        placeholder="몰랐던 단어와 뜻을 적어 보세요."
        value={words}
        disabled={saved === null || busy}
        onChange={(event) => {
          setWords(event.target.value);
          setMessage("");
        }}
      />
      <button
        type="button"
        className="rounded-lg bg-[#13181B] px-4 py-2 text-sm font-semibold text-white disabled:opacity-40"
        onClick={save}
        disabled={saved === null || busy || words === saved}
      >
        {busy ? "저장 중…" : "어휘 저장"}
      </button>
      <span role="status" className="ml-3 text-sm">
        {message}
      </span>
      {saved === null && message && (
        <button type="button" className="ml-2 underline" onClick={() => setRetry((n) => n + 1)}>
          다시 불러오기
        </button>
      )}
    </section>
  );
}
