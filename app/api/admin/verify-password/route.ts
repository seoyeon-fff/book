import { NextResponse } from "next/server";

export const ADMIN_COOKIE_NAME = "incheon_admin_session";

export async function GET(request: Request) {
  const cookieHeader = request.headers.get("cookie") ?? "";
  const verified = cookieHeader.includes(`${ADMIN_COOKIE_NAME}=verified`);
  return NextResponse.json({ verified });
}

export async function POST(request: Request) {
  try {
    const { password } = (await request.json()) as { password?: string };
    const expected = process.env.ADMIN_PASSWORD;

    if (!expected) {
      return NextResponse.json(
        {
          ok: false,
          error: "서버(.env.local)에 ADMIN_PASSWORD가 설정되지 않았습니다.",
        },
        { status: 500 }
      );
    }

    if (!password || password !== expected) {
      return NextResponse.json(
        { ok: false, error: "비밀번호가 올바르지 않습니다." },
        { status: 401 }
      );
    }

    const res = NextResponse.json({ ok: true });
    res.cookies.set(ADMIN_COOKIE_NAME, "verified", {
      httpOnly: true,
      sameSite: "lax",
      path: "/",
      maxAge: 60 * 60 * 8,
    });
    return res;
  } catch {
    return NextResponse.json(
      { ok: false, error: "요청 처리 중 오류가 발생했습니다." },
      { status: 400 }
    );
  }
}
