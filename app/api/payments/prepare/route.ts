import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      plan?: "single" | "monthly_pass";
      address?: string;
    };

    const { plan, address } = body;
    if (!plan || !address) {
      return NextResponse.json(
        { ok: false, error: "이용 방식과 배송 주소를 입력해 주세요." },
        { status: 400 }
      );
    }

    const cleanAddress = address
      .trim()
      .replace(/^인천광역시\s+인천광역시\s+/, "인천광역시 ");
    if (!cleanAddress.includes("인천광역시")) {
      return NextResponse.json(
        { ok: false, error: "인천광역시 내 주소만 입력 가능합니다." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const {
      data: { user },
    } = await supabase.auth.getUser();

    if (!user) {
      return NextResponse.json(
        { ok: false, error: "로그인이 필요합니다." },
        { status: 401 }
      );
    }

    const orderId = `bookforest-${Date.now()}-${Math.random()
      .toString(36)
      .slice(2, 8)}`;

    const { data, error } = await supabase.rpc("prepare_order", {
      p_order_id: orderId,
      p_plan: plan,
      p_address: cleanAddress,
    });

    if (error || !data?.ok) {
      return NextResponse.json(
        { ok: false, error: data?.error ?? error?.message ?? "주문 준비에 실패했습니다." },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      orderId: data.orderId,
      amount: data.amount,
      count: data.count,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error ? err.message : "결제 준비 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}
