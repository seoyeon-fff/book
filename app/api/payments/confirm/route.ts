import { NextResponse } from "next/server";
import { createClient } from "@/lib/supabase/server";

export async function POST(request: Request) {
  try {
    const body = (await request.json()) as {
      paymentKey?: string;
      orderId?: string;
      amount?: number;
    };

    const { paymentKey, orderId, amount } = body;
    if (!paymentKey || !orderId || typeof amount !== "number") {
      return NextResponse.json(
        { ok: false, error: "필수 결제 정보가 누락되었습니다." },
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

    // 주문 소유자, 상태, 저장 금액 검증
    const { data: orderRow, error: orderErr } = await supabase
      .from("orders")
      .select("order_id, user_id, amount, status, items")
      .eq("order_id", orderId)
      .single();

    if (orderErr || !orderRow || orderRow.user_id !== user.id) {
      return NextResponse.json(
        { ok: false, error: "유효하지 않은 주문입니다." },
        { status: 403 }
      );
    }

    // 이미 결제 완료된 주문이면 멱등 처리 (중복 승인 방지)
    if (orderRow.status === "paid") {
      return NextResponse.json({
        ok: true,
        count: Array.isArray(orderRow.items) ? orderRow.items.length : 1,
        alreadyPaid: true,
      });
    }

    if (orderRow.amount !== amount) {
      return NextResponse.json(
        { ok: false, error: "결제 금액이 주문 금액과 일치하지 않습니다." },
        { status: 400 }
      );
    }

    const secretKey = process.env.TOSS_SECRET_KEY;
    if (!secretKey) {
      return NextResponse.json(
        { ok: false, error: "서버에 TOSS_SECRET_KEY가 설정되지 않았습니다." },
        { status: 500 }
      );
    }

    const encryptedKey = Buffer.from(`${secretKey}:`).toString("base64");
    const tossRes = await fetch(
      "https://api.tosspayments.com/v1/payments/confirm",
      {
        method: "POST",
        headers: {
          Authorization: `Basic ${encryptedKey}`,
          "Content-Type": "application/json",
        },
        body: JSON.stringify({ paymentKey, orderId, amount: orderRow.amount }),
      }
    );

    const tossJson = await tossRes.json();
    if (!tossRes.ok) {
      return NextResponse.json(
        {
          ok: false,
          error: tossJson.message ?? "토스페이먼츠 결제 승인에 실패했습니다.",
        },
        { status: tossRes.status }
      );
    }

    // 승인 응답 검증
    if (
      tossJson.orderId !== orderId ||
      tossJson.paymentKey !== paymentKey ||
      tossJson.totalAmount !== orderRow.amount ||
      tossJson.status !== "DONE"
    ) {
      return NextResponse.json(
        { ok: false, error: "결제 승인 응답 검증에 실패했습니다." },
        { status: 400 }
      );
    }

    // DB 대여 확정 RPC
    const { data: rpcData, error: rpcErr } = await supabase.rpc(
      "confirm_order_payment",
      {
        p_order_id: orderId,
        p_payment_key: paymentKey,
        p_amount: orderRow.amount,
      }
    );

    if (rpcErr || !rpcData?.ok) {
      // 승인 후 DB 확정 실패 시 토스 결제 취소 시도
      await fetch(
        `https://api.tosspayments.com/v1/payments/${encodeURIComponent(
          paymentKey
        )}/cancel`,
        {
          method: "POST",
          headers: {
            Authorization: `Basic ${encryptedKey}`,
            "Content-Type": "application/json",
          },
          body: JSON.stringify({ cancelReason: "대여 확정 처리 실패로 인한 자동 취소" }),
        }
      ).catch(() => {});

      return NextResponse.json(
        {
          ok: false,
          error:
            rpcData?.error ??
            rpcErr?.message ??
            "대여 확정에 실패하여 결제가 자동 취소되었습니다.",
        },
        { status: 400 }
      );
    }

    return NextResponse.json({
      ok: true,
      count: rpcData.count ?? 1,
    });
  } catch (err) {
    return NextResponse.json(
      {
        ok: false,
        error:
          err instanceof Error
            ? err.message
            : "결제 승인 처리 중 오류가 발생했습니다.",
      },
      { status: 500 }
    );
  }
}
