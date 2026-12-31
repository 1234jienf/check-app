import { useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type Props = {
  passageId: string;
  checkpoint: { id: string; text: string; paragraph?: number | null };
  onDeleted: (id: string) => void;
  label?: string;
};

// Used inside the approved teacher/assistant layout. Supabase checks the caller's role.
export function CheckpointDeleteButton({ passageId, checkpoint, onDeleted, label = "삭제" }: Props) {
  const dialog = useRef<HTMLDialogElement>(null);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState("");

  async function remove() {
    if (busy || !passageId || !checkpoint.id) return;
    setBusy(true);
    setMessage("");
    try {
      const { data, error } = await supabase
        .from("checkpoints")
        .delete()
        .eq("passage_id", passageId)
        .eq("id", checkpoint.id)
        .select("id");

      if (error) {
        setMessage(error.code === "42501"
          ? "삭제 권한이 없습니다. 선생님 또는 조교 계정으로 다시 로그인해 주세요."
          : "삭제를 확인하지 못했습니다. 새로고침 후 다시 시도해 주세요.");
        return;
      }
      if (data?.length !== 1 || data[0].id !== checkpoint.id) {
        setMessage("이미 삭제되었거나 삭제 권한이 없습니다. 새로고침 후 계정과 목록을 확인해 주세요.");
        return;
      }
      dialog.current?.close();
      onDeleted(checkpoint.id);
    } catch {
      setMessage("삭제 결과를 확인할 수 없습니다. 인터넷 연결을 확인하고 새로고침해 주세요.");
    } finally {
      setBusy(false);
    }
  }

  return (
    <>
      <button
        type="button"
        className="shrink-0 rounded-lg bg-white px-3 py-2 text-sm font-semibold text-red-700 hover:bg-red-50"
        onClick={() => {
          setMessage("");
          dialog.current?.showModal();
        }}
      >
        {label}
      </button>
      <dialog
        ref={dialog}
        aria-label="체크포인트 삭제 확인"
        className="fixed inset-0 m-auto w-[min(24rem,90vw)] rounded-2xl bg-white p-5 text-left text-slate-900 shadow-xl backdrop:bg-black/40"
        onCancel={(event) => { if (busy) event.preventDefault(); }}
      >
        <h3 className="text-lg font-semibold">이 체크포인트를 삭제할까요?</h3>
        <p className="my-3 max-h-36 overflow-y-auto whitespace-pre-wrap break-words rounded-lg bg-slate-50 p-3 text-sm">
          {checkpoint.paragraph ? `[${checkpoint.paragraph}문단] ` : ""}{checkpoint.text}
        </p>
        <p className="text-sm text-slate-600">
          이 항목에 직접 연결된 답안이 있으면 함께 삭제됩니다. 삭제 후에는 복구할 수 없습니다.
        </p>
        {message && <p role="alert" className="mt-3 text-sm text-red-700">{message}</p>}
        <div className="mt-5 flex justify-end gap-2">
          <button type="button" disabled={busy} className="rounded-lg bg-slate-100 px-4 py-2 text-sm"
            onClick={() => dialog.current?.close()}>
            취소
          </button>
          <button type="button" disabled={busy} className="rounded-lg bg-red-700 px-4 py-2 text-sm font-semibold text-white disabled:opacity-60"
            onClick={remove}>
            {busy ? "삭제 중…" : "삭제하기"}
          </button>
        </div>
      </dialog>
    </>
  );
}
