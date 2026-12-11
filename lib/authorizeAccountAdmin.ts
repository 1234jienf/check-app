import { createClient } from "@supabase/supabase-js";
import { NextResponse } from "next/server";

export async function authorizeAccountAdmin(request: Request) {
  const token = request.headers.get("authorization")?.match(/^Bearer (\S+)$/i)?.[1];
  if (!token) return { error: NextResponse.json({ error: "로그인이 필요합니다." }, { status: 401 }) };
  const url = process.env.NEXT_PUBLIC_SUPABASE_URL;
  const key = process.env.SUPABASE_SERVICE_ROLE_KEY;
  if (!url || !key) throw new Error("SUPABASE_SERVICE_ROLE_KEY 또는 Supabase URL이 설정되지 않았습니다.");
  const service = createClient(url, key, { auth: { persistSession: false, autoRefreshToken: false } });
  const { data: { user } } = await service.auth.getUser(token);
  if (!user) return { error: NextResponse.json({ error: "다시 로그인해 주세요." }, { status: 401 }) };
  const { data, error } = await service.from("users").select("role, approved").eq("id", user.id).single();
  if (error || data?.role !== "teacher" || !data.approved) {
    return { error: NextResponse.json({ error: "관리자 권한이 필요합니다." }, { status: 403 }) };
  }
  return { service };
}
