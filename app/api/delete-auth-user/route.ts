import { NextRequest, NextResponse } from 'next/server';
import { authorizeAccountAdmin } from "@/lib/authorizeAccountAdmin";

export async function POST(request: NextRequest) {
  try {
    const { service: supabaseAdmin, error: denied } = await authorizeAccountAdmin(request);
    if (denied) return denied;

    const { userId } = await request.json();

    if (!userId) {
      return NextResponse.json(
        { error: 'userId가 필요합니다.' },
        { status: 400 }
      );
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("users").select("role").eq("id", userId).maybeSingle();
    if (profileError) return NextResponse.json({ error: "회원 정보를 확인할 수 없습니다." }, { status: 500 });
    if (profile?.role !== "student") return NextResponse.json({ error: "학생 계정만 탈퇴 처리할 수 있습니다." }, { status: 409 });

    // Supabase Auth에서 사용자 삭제
    const { error } = await supabaseAdmin.auth.admin.deleteUser(userId);

    if (error) {
      return NextResponse.json(
        { error: error.message },
        { status: 500 }
      );
    }

    return NextResponse.json({ success: true });
  } catch (error: any) {
    return NextResponse.json(
      { error: error.message || '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}



