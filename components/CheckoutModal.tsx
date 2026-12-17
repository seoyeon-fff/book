"use client";

import { useEffect, useState } from "react";
import { ANONYMOUS, loadTossPayments } from "@tosspayments/tosspayments-sdk";
import { RENTAL_POLICY } from "@/constants/policy";
import { useCartStore } from "@/store/cartStore";
import BookCover from "@/components/BookCover";

const LAST_ADDRESS_KEY = "incheon_bookforest_last_address";
const PENDING_PAYMENT_KEY = "incheon_bookforest_pending_payment";

interface SavedAddress {
  name: string;
  phone: string;
  address: string;
  memo: string;
}

interface CheckoutModalProps {
  isOpen: boolean;
  onClose: () => void;
  onSuccess: (rentedCount: number) => void;
  onNotice: (msg: string) => void;
}

export default function CheckoutModal({
  isOpen,
  onClose,
  onSuccess,
  onNotice,
}: CheckoutModalProps) {
  const { items, removeItem, clearCart } = useCartStore();
  const [step, setStep] = useState<1 | 2 | 3 | "done">(1);
  const [plan, setPlan] = useState<"single" | "monthly_pass">("single");
  const [name, setName] = useState("");
  const [phone, setPhone] = useState("");
  const [address, setAddress] = useState("");
  const [memo, setMemo] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [failedBooks, setFailedBooks] = useState<string[]>([]);
  const [doneCount, setDoneCount] = useState(0);

  // 마지막 배송지 불러오기
  useEffect(() => {
    if (!isOpen) return;
    setStep(1);
    setFailedBooks([]);
    try {
      const raw = window.localStorage.getItem(LAST_ADDRESS_KEY);
      if (raw) {
        const saved = JSON.parse(raw) as SavedAddress;
        if (saved.name) setName(saved.name);
        if (saved.phone) setPhone(saved.phone);
        if (saved.address) setAddress(saved.address);
        if (saved.memo) setMemo(saved.memo);
      }
    } catch {
      // 무시
    }
  }, [isOpen]);

  // ESC 닫기
  useEffect(() => {
    if (!isOpen) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [isOpen, onClose]);

  if (!isOpen) return null;

  const totalAmount =
    plan === "single"
      ? items.length * RENTAL_POLICY.rentalFeeWon +
        RENTAL_POLICY.roundTripDeliveryFeeWon
      : RENTAL_POLICY.monthlyPassFeeWon;

  const handleCheckoutSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!name.trim() || !phone.trim() || !address.trim()) return;

    setSubmitting(true);
    setFailedBooks([]);

    try {
      window.localStorage.setItem(
        LAST_ADDRESS_KEY,
        JSON.stringify({ name, phone, address, memo })
      );
    } catch {
      // 무시
    }

    try {
      const cleanDetail = address.trim().replace(/^인천광역시\s*/, "");
      const fullAddress = `${name.trim()} (${phone.trim()}) | 인천광역시 ${cleanDetail}${
        memo.trim() ? ` | 요청: ${memo.trim()}` : ""
      }`;

      const [cfgRes, prepRes] = await Promise.all([
        fetch("/api/payments/config"),
        fetch("/api/payments/prepare", {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ plan, address: fullAddress }),
        }),
      ]);

      const { clientKey } = (await cfgRes.json()) as { clientKey?: string };
      if (!clientKey) {
        onNotice("TOSS_CLIENT_KEY가 .env.local에 설정되지 않았습니다.");
        return;
      }

      const prepData = (await prepRes.json()) as {
        ok?: boolean;
        orderId?: string;
        amount?: number;
        error?: string;
      };
      if (!prepRes.ok || !prepData.ok || !prepData.orderId) {
        onNotice(prepData.error ?? "결제 준비에 실패했습니다.");
        return;
      }

      const tossPayments = await loadTossPayments(clientKey);
      const payment = tossPayments.payment({ customerKey: ANONYMOUS });
      const orderName =
        items.length > 1
          ? `${items[0].title} 외 ${items.length - 1}권`
          : items[0]?.title ?? "인천광역시 책숲 도서 대여";

      await payment.requestPayment({
        method: "CARD",
        amount: {
          currency: "KRW",
          value: prepData.amount ?? totalAmount,
        },
        orderId: prepData.orderId,
        orderName,
        successUrl: `${window.location.origin}/payment/success`,
        failUrl: `${window.location.origin}/payment/fail`,
        customerName: name.trim(),
      });
    } catch (err) {
      onNotice(
        err instanceof Error ? err.message : "결제 요청 중 오류가 발생했습니다."
      );
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="대여 신청 체크아웃"
      className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-xl overflow-y-auto rounded-3xl bg-[#FAFAF8] p-6 shadow-2xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-center justify-between border-b border-stone-200 pb-4">
          <div>
            <h2 className="text-xl font-bold text-stone-900">
              {step === "done" ? "대여 신청 완료" : "종이책 대여 신청"}
            </h2>
            {step !== "done" && (
              <p className="text-xs text-stone-500">
                {step} / 3단계 ·{" "}
                {step === 1
                  ? "도서 확인"
                  : step === 2
                  ? "이용 방식 선택"
                  : "배송지 입력"}
              </p>
            )}
          </div>
          <button
            type="button"
            onClick={onClose}
            aria-label="대여 신청 창 닫기"
            className="rounded-lg px-2.5 py-1 text-lg font-bold text-stone-500 hover:bg-stone-200/60"
          >
            ✕
          </button>
        </div>

        {/* 1단계: 도서 확인 */}
        {step === 1 && (
          <div className="mt-5 space-y-4">
            <p className="text-sm font-semibold text-stone-700">
              총 <span className="text-[#1E4D3B]">{items.length}권</span>의 도서를
              대여 신청합니다.
            </p>
            <ul className="space-y-2.5">
              {items.map((item) => (
                <li
                  key={item.bookKey}
                  className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3"
                >
                  <div className="w-12 shrink-0">
                    <BookCover
                      title={item.title}
                      author={item.author}
                      coverUrl={item.coverUrl}
                    />
                  </div>
                  <div className="min-w-0 flex-1">
                    <p className="truncate text-sm font-bold text-stone-900">
                      {item.title}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {item.author} · {item.publisher}
                    </p>
                  </div>
                </li>
              ))}
            </ul>
            <button
              type="button"
              disabled={items.length === 0}
              onClick={() => setStep(2)}
              className="w-full rounded-xl bg-[#1E4D3B] py-3.5 text-base font-bold text-white hover:bg-[#173c2e] disabled:opacity-40"
            >
              다음: 이용 방식 선택
            </button>
          </div>
        )}

        {/* 2단계: 이용 방식 선택 */}
        {step === 2 && (
          <div className="mt-5 space-y-4">
            <div className="grid gap-3">
              <button
                type="button"
                onClick={() => setPlan("single")}
                className="rounded-2xl border-2 border-[#1E4D3B] bg-white p-4 text-left shadow-sm transition-all"
              >
                <span className="text-xs font-bold text-stone-500">단건 대여</span>
                <p className="mt-1 text-lg font-extrabold text-stone-900">
                  권당 {RENTAL_POLICY.rentalFeeWon.toLocaleString()}원
                </p>
                <p className="mt-0.5 text-[11px] font-medium text-stone-500">
                  (1회 최대 {RENTAL_POLICY.maxRentalsPerUser}권 · 2주 대여)
                </p>
                <p className="mt-1.5 text-xs font-semibold text-stone-700">
                  + 왕복 배송·수거비{" "}
                  {RENTAL_POLICY.roundTripDeliveryFeeWon.toLocaleString()}원
                </p>
              </button>
            </div>

            <div className="rounded-2xl border border-stone-200 bg-white p-4">
              <div className="flex items-center justify-between">
                <span className="text-sm font-semibold text-stone-700">
                  예상 결제 금액
                </span>
                <span className="text-xl font-extrabold text-[#1E4D3B]">
                  {totalAmount.toLocaleString()}원
                </span>
              </div>
              <p className="mt-1 text-xs text-stone-400">
                {plan === "monthly_pass"
                  ? "* 월간 패스는 테스트 결제 1회만 처리되며, 자동 갱신·정기결제는 미구현입니다."
                  : "* 토스페이먼츠 테스트 결제로 진행됩니다."}
              </p>
            </div>

            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setStep(1)}
                className="rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700"
              >
                이전
              </button>
              <button
                type="button"
                onClick={() => setStep(3)}
                className="flex-1 rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e]"
              >
                다음: 배송지 입력
              </button>
            </div>
          </div>
        )}

        {/* 3단계: 배송지 입력 */}
        {step === 3 && (
          <form onSubmit={handleCheckoutSubmit} className="mt-5 space-y-4">
            {failedBooks.length > 0 && (
              <div className="rounded-xl border border-red-200 bg-red-50 p-3 text-xs text-red-800">
                <p className="font-bold">재고가 부족한 도서가 있습니다:</p>
                <ul className="mt-1 list-disc pl-4">
                  {failedBooks.map((t) => (
                    <li key={t}>{t}</li>
                  ))}
                </ul>
                <button
                  type="button"
                  onClick={async () => {
                    for (const item of items) {
                      if (failedBooks.includes(item.title)) {
                        await removeItem(item.bookKey, null);
                      }
                    }
                    setFailedBooks([]);
                  }}
                  className="mt-2 rounded-lg bg-red-600 px-3 py-1 text-xs font-semibold text-white"
                >
                  실패한 도서 제외하고 다시 시도
                </button>
              </div>
            )}

            <div className="grid gap-3 sm:grid-cols-2">
              <div>
                <label className="block text-xs font-bold text-stone-700">
                  수령인 이름
                </label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="홍길동"
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-bold text-stone-700">
                  연락처
                </label>
                <input
                  type="tel"
                  required
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  placeholder="010-1234-5678"
                  className="mt-1 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
                />
              </div>
            </div>

            <div>
              <div className="flex items-center justify-between">
                <label className="block text-xs font-bold text-stone-700">
                  배송 주소
                </label>
                <span className="text-[11px] text-stone-400">
                  인천광역시 내 주소만 입력 가능합니다.
                </span>
              </div>
              <div className="mt-1 flex items-center overflow-hidden rounded-xl border border-stone-300 bg-white focus-within:border-[#1E4D3B]">
                <span className="shrink-0 select-none border-r border-stone-200 bg-stone-100 px-3 py-2.5 text-sm font-bold text-stone-700">
                  인천광역시
                </span>
                <input
                  type="text"
                  required
                  value={address}
                  onChange={(e) => setAddress(e.target.value)}
                  placeholder="구/군/동 및 상세 주소를 입력하세요"
                  className="w-full bg-white px-3 py-2.5 text-sm focus:outline-none"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-bold text-stone-700">
                배송 요청사항 (선택)
              </label>
              <div className="mt-1.5 flex flex-wrap gap-1.5">
                {[
                  "문 앞에 놔주세요",
                  "경비실에 맡겨주세요",
                  "배송 전 연락 부탁드려요",
                  "수거 시에도 문 앞에 놔주세요",
                ].map((preset) => (
                  <button
                    key={preset}
                    type="button"
                    onClick={() => setMemo(preset)}
                    className={`rounded-full border px-2.5 py-1 text-xs font-medium transition-colors ${
                      memo === preset
                        ? "border-[#1E4D3B] bg-[#1E4D3B]/10 text-[#1E4D3B]"
                        : "border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
                    }`}
                  >
                    {preset}
                  </button>
                ))}
              </div>
              <input
                type="text"
                value={memo}
                onChange={(e) => setMemo(e.target.value)}
                placeholder="직접 입력하거나 위 예시를 선택하세요"
                className="mt-2 w-full rounded-xl border border-stone-300 bg-white px-3 py-2.5 text-sm"
              />
            </div>

            <div className="flex gap-2 pt-2">
              <button
                type="button"
                onClick={() => setStep(2)}
                className="rounded-xl border border-stone-300 bg-white px-5 py-3 text-sm font-semibold text-stone-700"
              >
                이전
              </button>
              <button
                type="submit"
                disabled={submitting}
                className="flex-1 rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e] disabled:opacity-50"
              >
                {submitting ? "결제창 여는 중..." : "대여 신청(결제하기)"}
              </button>
            </div>
          </form>
        )}

        {/* 완료 화면 */}
        {step === "done" && (
          <div className="py-10 text-center">
            <div className="mx-auto flex h-16 w-16 items-center justify-center rounded-full bg-[#1E4D3B]/10 text-3xl">
              🚚
            </div>
            <h3 className="mt-4 text-xl font-bold text-stone-900">
              대여 신청하신 책 {doneCount}권이 집 앞으로 배송 중입니다 🚚
            </h3>
            <p className="mt-2 text-sm text-stone-500">
              마이페이지의 대여 관리에서 배송·반납 일정을 확인하실 수 있습니다.
            </p>
            <button
              type="button"
              onClick={onClose}
              className="mt-6 rounded-xl bg-[#1E4D3B] px-6 py-3 text-base font-bold text-white"
            >
              확인
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
