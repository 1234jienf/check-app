"use client";

import Link from "next/link";
import { useCallback, useEffect, useRef, useState } from "react";
import { supabase } from "@/lib/supabase";

type AlertRow = {
  alert_id: string; submitted_at: string; student_id: string; student_name: string | null;
  passage_id: string; passage_title: string | null;
};
type Notice = { id: string; kind: "passage_submission" | "pending_student"; message: string; link: string; count: number };
const pageSize = 30;
function notice(row: AlertRow): Notice {
  const who = row.student_name ? row.student_name + " 학생이" : "학생이";
  const params = new URLSearchParams({ passage: row.passage_id, alert: row.alert_id });
  return { id: row.alert_id, kind: "passage_submission", count: 1,
    message: `${who} 「${row.passage_title || "지문"}」에 체크포인트를 제출했습니다.`,
    link: `/admin/students/${row.student_id}?${params}`,
  };
}
const key = (item: Notice) => item.kind + ":" + item.id;

export default function AdminNotificationBar({ teacherId }: { teacherId: string }) {
  const [open, setOpen] = useState(false);
  const [alerts, setAlerts] = useState<Notice[]>([]);
  const [pending, setPending] = useState<Notice | null>(null);
  const [more, setMore] = useState(false);
  const [toast, setToast] = useState<Notice | null>(null);
  const [issue, setIssue] = useState("");
  const [loaded, setLoaded] = useState(false);
  const [limit, setLimit] = useState(pageSize);
  const [tick, setTick] = useState(0);
  const refresh = useCallback(() => setTick(n => n + 1), []);
  const newest = useRef("");
  const dismissed = useRef(new Set<string>());
  const saving = useRef(new Set<string>());
  const [saveIssue, setSaveIssue] = useState("");

  useEffect(() => {
    let timer: ReturnType<typeof setTimeout>;
    const schedule = () => { clearTimeout(timer); timer = setTimeout(refresh, 120); };
    const source = { schema: "public", table: "passage_submission_alerts" };
    const channel = supabase.channel("staff-checkpoint-inbox-" + teacherId)
      .on("postgres_changes", { ...source, event: "INSERT" }, schedule)
      .subscribe(status => { if (status === "SUBSCRIBED") schedule(); });
    const onVisible = () => { if (!document.hidden) schedule(); };
    const poll = setInterval(onVisible, 30000);
    window.addEventListener("focus", onVisible);
    document.addEventListener("visibilitychange", onVisible);
    return () => {
      clearTimeout(timer); clearInterval(poll); void supabase.removeChannel(channel);
      window.removeEventListener("focus", onVisible);
      document.removeEventListener("visibilitychange", onVisible);
    };
  }, [teacherId, refresh]);

  useEffect(() => {
    const controller = new AbortController();
    const signal = controller.signal;
    async function load() {
      const [inbox, students, receipt] = await Promise.all([
        supabase.rpc("unread_passage_alerts").order("submitted_at", { ascending: false })
          .order("alert_id", { ascending: false }).range(0, limit).abortSignal(signal).returns<AlertRow[]>(),
        supabase.from("users").select("id", { count: "exact", head: true })
          .eq("role", "student").eq("approved", false).abortSignal(signal),
        supabase.from("notification_read").select("id").eq("teacher_id", teacherId)
          .eq("notification_type", "pending_student").eq("notification_id", "pending_students").limit(1).abortSignal(signal),
      ]);
      if (signal.aborted) return;
      if (inbox.error || !Array.isArray(inbox.data)) setIssue("체크포인트 알림을 불러오지 못했습니다.");
      else {
        setIssue("");
        const visible = inbox.data.slice(0, limit).map(notice).filter(n => !dismissed.current.has(key(n)));
        setAlerts(visible); setMore(inbox.data.length > limit); setLoaded(true);
        const first = inbox.data[0];
        if (first) {
          const cursor = first.submitted_at + "/" + first.alert_id;
          const storageKey = "passage-toast:" + teacherId;
          try { newest.current ||= sessionStorage.getItem(storageKey) || ""; } catch { /* tab storage is optional */ }
          if (cursor > newest.current) {
            newest.current = cursor;
            try { sessionStorage.setItem(storageKey, cursor); } catch { /* use the in-memory cursor */ }
            const item = notice(first);
            if (!dismissed.current.has(key(item))) setToast(item);
          }
        }
        setToast(previous => previous && visible.some(n => key(n) === key(previous)) ? previous : null);
      }
      if (!students.error && !receipt.error) {
        const count = students.count ?? 0;
        setPending(count && !receipt.data?.length && !dismissed.current.has("pending_student:pending_students")
          ? { id: "pending_students", kind: "pending_student", message: `승인 대기 학생 ${count}명`, count, link: "/admin" } : null);
      }
    }
    void load().catch(() => { if (!signal.aborted) setIssue("알림을 불러오지 못했습니다."); });
    return () => controller.abort();
  }, [teacherId, tick, limit]);

  useEffect(() => {
    if (!toast) return;
    const timeout = setTimeout(() => setToast(null), 9000);
    return () => clearTimeout(timeout);
  }, [toast]);
  async function read(item: Notice) {
    const id = key(item);
    if (saving.current.has(id) || dismissed.current.has(id)) return;
    saving.current.add(id);
    try {
      const { error } = await supabase.from("notification_read").upsert({
        teacher_id: teacherId, notification_type: item.kind, notification_id: item.id,
      }, { onConflict: "teacher_id,notification_type,notification_id", ignoreDuplicates: true });
      if (error) throw error;
      dismissed.current.add(id);
      setAlerts(items => items.filter(n => key(n) !== id));
      if (item.kind === "pending_student") setPending(null);
      setToast(prev => prev && key(prev) === id ? null : prev);
      setSaveIssue(""); refresh();
    } catch { setSaveIssue("읽음 상태를 저장하지 못했습니다. 알림함에서 다시 시도해 주세요."); }
    finally { saving.current.delete(id); }
  }
  function visit(item: Notice) {
    setOpen(false); setToast(null);
    if (item.kind !== "pending_student") void read(item);
  }
  const items = pending ? [...alerts, pending] : alerts;
  const count = alerts.length + (pending?.count ?? 0);
  return <div className="fixed right-[4.4rem] top-4 z-[52] text-[#13181B] lg:right-4">
    <button type="button" aria-label={`알림함, 안 읽은 알림 ${more ? count + "개 이상" : count + "개"}`} aria-expanded={open}
      onClick={() => { setOpen(!open); setToast(null); if (!open) refresh(); }}
      className="relative rounded-lg border-2 border-[#13181B] bg-[#F0EEEB] p-2 shadow-md lg:p-3">
      <svg aria-hidden="true" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2" className="h-5 w-5 lg:h-6 lg:w-6">
        <path strokeLinecap="round" strokeLinejoin="round" d="M18 8a6 6 0 10-12 0v5l-2 4h16l-2-4zM10 20a2 2 0 004 0"/>
      </svg>
      {count > 0 && <span className="absolute -right-2 -top-2 rounded-full bg-red-600 px-1.5 text-xs font-bold text-white">{count > 9 ? "9+" : count}</span>}
    </button>
    {!open && toast && <div role="status" className="fixed right-3 top-[4.5rem] flex w-[min(21rem,calc(100vw-1.5rem))] gap-2 rounded-xl border border-[#c8d8cf] bg-white p-4 shadow-lg">
      <Link className="flex-1" href={toast.link} onClick={() => visit(toast)}>
        <strong className="text-sm text-[#346353]">새 체크포인트 알림</strong><p className="mt-1 text-sm">{toast.message}</p>
      </Link><button aria-label="팝업 닫기" className="self-start px-2" onClick={() => setToast(null)}>×</button>
    </div>}
    {open && <>
      <button aria-label="알림함 닫기" className="fixed inset-0 cursor-default" onClick={() => setOpen(false)}/>
      <section aria-label="관리자 알림함" className="fixed right-3 top-[4.5rem] max-h-[65vh] w-[min(23rem,calc(100vw-1.5rem))] overflow-y-auto rounded-xl border border-[#CCD5DA] bg-white shadow-xl">
        <div className="flex items-center justify-between border-b border-[#ddd] px-4 py-3"><h2 className="font-bold">알림</h2><button aria-label="닫기" onClick={() => setOpen(false)}>닫기</button></div>
        {issue && <p role="alert" className="p-3 text-sm">{issue} <button className="underline" onClick={refresh}>다시 불러오기</button></p>}
        {items.length === 0 && !issue && <p className="p-5 text-sm text-gray-600">{loaded ? "안 읽은 알림이 없습니다." : "알림을 불러오는 중…"}</p>}
        {items.map(item => <div key={key(item)} className="flex items-center gap-2 border-b border-[#eee] px-4 py-3 text-sm">
          <Link href={item.link} onClick={() => visit(item)} className="flex-1 font-medium hover:underline">{item.message}</Link>
          <button onClick={() => void read(item)} className="shrink-0 rounded border border-gray-300 px-2 py-1 text-xs">읽음</button>
        </div>)}
        {more && <button className="w-full p-3 text-sm underline" onClick={() => setLimit(n => n + pageSize)}>이전 알림 더 보기</button>}
      </section>
    </>}
    {saveIssue && <p role="alert" className="fixed right-3 bottom-4 rounded-lg bg-white p-3 text-sm shadow">{saveIssue}</p>}
  </div>;
}
