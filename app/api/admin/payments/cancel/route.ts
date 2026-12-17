import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const { orderId, paymentKey, cancelReason } = (await request.json()) as {
      orderId?: string;
      paymentKey?: string;
      cancelReason?: string;
    };

    if (!orderId || !cancelReason?.trim()) {
      return NextResponse.json(
        { ok: false, error: "주문번호와 취소 사유가 필요합니다." },
        { status: 400 }
      );
    }

    const supabase = await createClient();
    const { data: isAdmin } = await supabase.rpc("is_admin");
    if (!isAdmin) {
      return NextResponse.json(
        { ok: false, error: "관리자 권한이 필요합니다." },
        { status: 403 }
      );
    }

    if (paymentKey) {
      const secretKey = process.env.TOSS_SECRET_KEY;
      if (!secretKey) {
        return NextResponse.json(
          { ok: false, error: "TOSS_SECRET_KEY가 설정되지 않았습니다." },
          { status: 500 }
        );
      }
      const encryptedKey = Buffer.from(`${secretKey}:`).toString("base64");
      const tossRes = await fetch(
        `https://api.tosspayments.com/v1/payments/${encodeURIComponent(
          paymentKey
        )}/cancel`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${encryptedKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ cancelReason: cancelReason.trim() }),
        }
      );
      if (!tossRes.ok) {
        const errJson = await tossRes.json().catch(() => ({}));
        return NextResponse.json(
          { ok: false, error: errJson.message ?? "토스 결제 취소에 실패했습니다." },
          { status: tossRes.status }
        );
      }
    }

    await supabase
      .from("orders")
      .update({ status: "cancelled" })
      .eq("order_id", orderId);

    await supabase
      .from("rentals")
      .update({ status: "returned", returned_at: new Date().toISOString() })
      .eq("order_id", orderId)
      .is("returned_at", null);

    return NextResponse.json({ ok: true });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error: err instanceof Error ? err.message : "취소 처리 중 오류",
      },
      { status: 500 }
    );
  }
}
