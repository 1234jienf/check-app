"use client";

import { useCallback, useEffect, useState, type FormEvent } from "react";
import { supabase } from "@/lib/supabase";

type Account = {
  id: string;
  name: string | null;
  email: string;
  account_type: "teacher" | "assistant" | "student" | "pending";
  is_self: boolean;
};

const labels = { teacher: "관리자", assistant: "조교", student: "학생", pending: "승인 대기" };

export default function AssistantsPage() {
  const [email, setEmail] = useState("");
  const [account, setAccount] = useState<Account | null>(null);
  const [roster, setRoster] = useState<Account[] | null>(null);
  const [rosterError, setRosterError] = useState("");
  const [message, setMessage] = useState("");
  const [busy, setBusy] = useState(false);

  const loadRoster = useCallback(async () => {
    const { data, error } = await supabase.rpc("find_check_assistants");
    setRoster(error ? null : data);
    setRosterError(error ? "조교 목록을 불러오지 못했습니다. " + error.message : "");
  }, []);

  useEffect(() => { void loadRoster(); }, [loadRoster]);

  async function search(event: FormEvent) {
    event.preventDefault();
    setBusy(true);
    setAccount(null);
    setMessage("");
    try {
      const { data, error } = await supabase.rpc("find_check_assistants", { p_email: email.trim() });
      if (error) setMessage(error.message);
      else if (data?.length === 1) setAccount(data[0]);
      else setMessage("이 이메일로 가입한 회원을 찾을 수 없습니다.");
    } finally {
      setBusy(false);
    }
  }

  async function changeAccess(target: Account, enable: boolean) {
    const action = enable ? "모든 관리자 권한을 부여할까요?" : "조교 권한을 해제하고 승인된 학생으로 전환할까요?";
    if (!window.confirm(target.email + "\n" + action)) return;
    setBusy(true);
    setMessage("");
    try {
      const { error } = await supabase.rpc("set_check_assistant", { p_user_id: target.id, p_enabled: enable });
      setAccount(null);
      if (error) setMessage(error.message);
      else {
        setEmail("");
        setMessage(target.email + (enable ? " 계정에 조교 권한을 부여했습니다." : " 계정의 조교 권한을 해제했습니다."));
      }
      await loadRoster();
    } finally {
      setBusy(false);
    }
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6 p-6 text-[#13181B] md:p-10">
      <h1 className="text-3xl font-bold">조교 권한 관리</h1>
      <section className="space-y-4 rounded-xl bg-white p-5 shadow-sm">
        <h2 className="text-lg font-semibold">조교 지정</h2>
        <p className="text-sm">조교는 학생 관리, 수업 자료 편집, 다른 조교의 권한 부여·해제를 포함한 모든 관리자 기능을 사용할 수 있습니다.</p>
        <form onSubmit={search}>
          <label htmlFor="assistant-email" className="mb-2 block text-sm font-semibold">회원가입한 이메일</label>
          <div className="flex gap-2">
            <input id="assistant-email" type="email" required disabled={busy} value={email}
              onChange={e => { setEmail(e.target.value); setAccount(null); setMessage(""); }}
              className="min-w-0 flex-1 rounded-lg border border-gray-400 px-3 py-2" />
            <button disabled={busy} className="rounded-lg bg-[#13181B] px-4 py-2 text-white disabled:opacity-50">회원 찾기</button>
          </div>
        </form>
        {account && <div className="flex flex-wrap items-center justify-between gap-3 rounded-lg bg-stone-100 p-3">
          <div><p className="font-semibold">{account.name} · {labels[account.account_type]}</p><p className="break-all text-sm">{account.email}</p></div>
          {(account.account_type === "student" || account.account_type === "pending") &&
            <button disabled={busy} onClick={() => changeAccess(account, true)} className="rounded-lg bg-[#13181B] px-3 py-2 text-sm text-white disabled:opacity-50">조교 권한 부여</button>}
        </div>}
        <p role="status" className="text-sm">{message}</p>
      </section>
      <section className="rounded-xl bg-white p-5 shadow-sm">
        <h2 className="mb-3 text-lg font-semibold">현재 조교{roster && ` · ${roster.length}명`}</h2>
        {rosterError ? <div role="alert">{rosterError} <button onClick={loadRoster} className="underline">다시 불러오기</button></div>
          : roster === null ? <p role="status">불러오는 중…</p>
          : roster.length === 0 ? <p className="text-sm">지정된 조교가 없습니다.</p>
          : <ul className="divide-y divide-gray-200">{roster.map(member => (
            <li key={member.id} className="flex flex-wrap items-center justify-between gap-3 py-3">
              <div><p className="font-semibold">{member.name}{member.is_self && " (나)"}</p><p className="break-all text-sm">{member.email}</p></div>
              {!member.is_self && <button disabled={busy} onClick={() => changeAccess(member, false)} className="rounded-lg border border-gray-400 px-3 py-2 text-sm disabled:opacity-50">권한 해제</button>}
            </li>
          ))}</ul>}
      </section>
    </div>
  );
}
