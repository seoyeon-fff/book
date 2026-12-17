"use client";

import { Suspense, useEffect, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import { useCartStore } from "@/store/cartStore";

const PENDING_PAYMENT_KEY = "incheon_bookforest_pending_payment";

function PaymentSuccessContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const clearCart = useCartStore((s) => s.clearCart);

  const [status, setStatus] = useState<"loading" | "done" | "error">("loading");
  const [message, setMessage] = useState("결제 승인 및 대여 확정을 처리 중입니다...");
  const [rentedCount, setRentedCount] = useState(0);

  useEffect(() => {
    const paymentKey = searchParams.get("paymentKey");
    const orderId = searchParams.get("orderId");
    const amount = Number(searchParams.get("amount"));

    if (!paymentKey || !orderId || !Number.isFinite(amount)) {
      setStatus("error");
      setMessage("결제 정보가 올바르지 않습니다.");
      return;
    }

    let plan: "single" | "monthly_pass" = "single";
    let address = "";
    try {
      const raw = window.sessionStorage.getItem(PENDING_PAYMENT_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as {
          plan?: "single" | "monthly_pass";
          address?: string;
        };
        if (parsed.plan) plan = parsed.plan;
        if (parsed.address) address = parsed.address;
      }
    } catch {
      // 무시
    }

    fetch("/api/payments/confirm", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ paymentKey, orderId, amount }),
    })
      .then(async (res) => {
        const data = (await res.json()) as {
          ok?: boolean;
          count?: number;
          error?: string;
        };
        if (!res.ok || !data.ok) {
          throw new Error(data.error ?? "결제 승인에 실패했습니다.");
        }
        window.sessionStorage.removeItem(PENDING_PAYMENT_KEY);
        clearCart();
        setRentedCount(data.count ?? 1);
        setStatus("done");
        setMessage(
          `대여 신청하신 책 ${data.count ?? 1}권이 집 앞으로 배송 중입니다 🚚`
        );
      })
      .catch((err) => {
        setStatus("error");
        setMessage(
          err instanceof Error ? err.message : "결제 승인 중 오류가 발생했습니다."
        );
      });
  }, [searchParams, clearCart]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] p-4">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-lg">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1E4D3B]/10 text-3xl">
          {status === "loading" ? "⏳" : status === "done" ? "🚚" : "⚠️"}
        </div>
        <h1 className="mt-4 text-xl font-bold text-stone-900">
          {status === "loading"
            ? "결제 확인 중"
            : status === "done"
            ? "대여 신청 완료"
            : "결제 승인 실패"}
        </h1>
        <p className="mt-2 text-sm text-stone-600">{message}</p>
        {status === "done" && (
          <p className="mt-1 text-xs text-stone-400">
            총 {rentedCount}권 · 마이페이지 대여 관리에서 확인하실 수 있습니다.
          </p>
        )}
        <div className="mt-6 flex gap-2">
          {status === "done" && (
            <button
              type="button"
              onClick={() => router.replace("/?tab=mypage&sub=rentals")}
              className="flex-1 rounded-xl border border-[#1E4D3B] bg-white py-3 text-base font-bold text-[#1E4D3B] hover:bg-[#1E4D3B]/5"
            >
              주문내역 보기
            </button>
          )}
          <button
            type="button"
            onClick={() => router.replace("/")}
            className="flex-1 rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e]"
          >
            메인으로 돌아가기
          </button>
        </div>
      </div>
    </div>
  );
}

export default function PaymentSuccessPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] text-stone-600">
          결제 결과를 불러오는 중...
        </div>
      }
    >
      <PaymentSuccessContent />
    </Suspense>
  );
}
