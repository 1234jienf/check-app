import { NextRequest, NextResponse } from 'next/server';
import { authorizeAccountAdmin } from "@/lib/authorizeAccountAdmin";

export async function POST(request: NextRequest) {
  try {
    const { service: supabaseAdmin, error: denied } = await authorizeAccountAdmin(request);
    if (denied) return denied;

    const { email } = await request.json();

    if (!email) {
      return NextResponse.json(
        { error: 'email이 필요합니다.' },
        { status: 400 }
      );
    }

    // 이메일로 사용자 찾기
    const { data: users, error: listError } = await supabaseAdmin.auth.admin.listUsers();

    if (listError) {
      console.error('Auth 사용자 목록 조회 실패:', listError);
      return NextResponse.json(
        { error: `사용자 목록 조회 실패: ${listError.message}` },
        { status: 500 }
      );
    }

    if (!users || !users.users) {
      return NextResponse.json(
        { error: '사용자 목록을 가져올 수 없습니다.' },
        { status: 500 }
      );
    }

    const user = users.users.find(u => u.email?.toLowerCase() === email.toLowerCase());

    if (!user) {
      return NextResponse.json(
        { error: '해당 이메일의 사용자를 찾을 수 없습니다.', foundUsers: users.users.length },
        { status: 404 }
      );
    }

    const { data: profile, error: profileError } = await supabaseAdmin
      .from("users").select("role").eq("id", user.id).maybeSingle();
    if (profileError) return NextResponse.json({ error: "회원 정보를 확인할 수 없습니다." }, { status: 500 });
    if (profile) return NextResponse.json({ error: "회원 프로필이 있는 계정입니다. 학생 관리에서 확인해 주세요." }, { status: 409 });

    console.log(`Auth 사용자 삭제 시도: ${email} (ID: ${user.id})`);

    // Supabase Auth에서 사용자 삭제
    const { error: deleteError } = await supabaseAdmin.auth.admin.deleteUser(user.id);

    if (deleteError) {
      console.error('Auth 사용자 삭제 실패:', deleteError);
      return NextResponse.json(
        { error: `삭제 실패: ${deleteError.message}` },
        { status: 500 }
      );
    }

    console.log(`Auth 사용자 삭제 성공: ${email} (ID: ${user.id})`);

    return NextResponse.json({ success: true, userId: user.id, email: user.email });
  } catch (error: any) {
    console.error('API 오류:', error);
    return NextResponse.json(
      { error: error.message || '서버 오류가 발생했습니다.' },
      { status: 500 }
    );
  }
}

