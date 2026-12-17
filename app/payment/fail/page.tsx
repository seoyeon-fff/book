"use client";

import { Suspense } from "react";
import { useRouter, useSearchParams } from "next/navigation";

function PaymentFailContent() {
  const router = useRouter();
  const searchParams = useSearchParams();
  const message =
    searchParams.get("message") ?? "결제가 취소되었거나 실패했습니다.";
  const code = searchParams.get("code");

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] p-4">
      <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-lg">
        <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-red-50 text-3xl">
          ⚠️
        </div>
        <h1 className="mt-4 text-xl font-bold text-stone-900">
          결제를 완료하지 못했습니다
        </h1>
        <p className="mt-2 text-sm text-stone-600">{message}</p>
        {code && (
          <p className="mt-1 font-mono text-xs text-stone-400">코드: {code}</p>
        )}
        <button
          type="button"
          onClick={() => router.replace("/")}
          className="mt-6 w-full rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e]"
        >
          돌아가기
        </button>
      </div>
    </div>
  );
}

export default function PaymentFailPage() {
  return (
    <Suspense
      fallback={
        <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] text-stone-600">
          불러오는 중...
        </div>
      }
    >
      <PaymentFailContent />
    </Suspense>
  );
}
