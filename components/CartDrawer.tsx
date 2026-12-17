"use client";

import { RENTAL_POLICY } from "@/constants/policy";
import { useCartStore } from "@/store/cartStore";
import BookCover from "@/components/BookCover";

interface CartDrawerProps {
  userId: string | null;
  activeRentalCount: number;
  onBrowseBooks: () => void;
  onCheckout: () => void;
  onNotice: (msg: string) => void;
}

export default function CartDrawer({
  userId,
  activeRentalCount,
  onBrowseBooks,
  onCheckout,
  onNotice,
}: CartDrawerProps) {
  const { items, isOpen, setOpen, removeItem } = useCartStore();

  if (!isOpen) return null;

  const maxAllowed = Math.max(
    0,
    RENTAL_POLICY.maxRentalsPerUser - activeRentalCount
  );
  const progressPct =
    maxAllowed > 0 ? Math.min(100, (items.length / maxAllowed) * 100) : 100;

  // 예상 반납일 = 오늘 + 배송 2일 + 대여 기간(14일)
  const expectedReturn = new Date();
  expectedReturn.setDate(
    expectedReturn.getDate() + 2 + RENTAL_POLICY.rentalDays
  );
  const expectedReturnStr = expectedReturn.toISOString().slice(0, 10);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="장바구니"
      className="fixed inset-0 z-50 flex items-end justify-end bg-black/50 md:items-stretch"
      onClick={() => setOpen(false)}
    >
      <div
        className="flex max-h-[88vh] w-full flex-col rounded-t-3xl bg-[#FAFAF8] shadow-2xl md:h-full md:max-h-none md:max-w-md md:rounded-l-3xl md:rounded-tr-none"
        onClick={(e) => e.stopPropagation()}
      >
        {/* 상단 헤더 */}
        <div className="flex items-center justify-between border-b border-stone-200 bg-white px-5 py-4 md:rounded-tl-3xl">
          <div>
            <h2 className="text-lg font-bold text-stone-900">장바구니</h2>
            <p className="text-xs text-stone-500">
              한 번에 묶어 집 앞까지 배송받으세요
            </p>
          </div>
          <button
            type="button"
            onClick={() => setOpen(false)}
            aria-label="장바구니 닫기"
            className="rounded-lg px-2.5 py-1 text-lg font-bold text-stone-500 hover:bg-stone-100"
          >
            ✕
          </button>
        </div>

        {/* 진행 표시 프로그레스 바 */}
        <div className="border-b border-stone-200 bg-white px-5 py-3">
          <div className="flex items-center justify-between text-xs font-bold">
            <span className="text-[#1E4D3B]">
              {maxAllowed}권 중 {items.length}권 담음
            </span>
            <span className="text-stone-400">
              1회 최대 {RENTAL_POLICY.maxRentalsPerUser}권
            </span>
          </div>
          <div className="mt-2 h-2 w-full overflow-hidden rounded-full bg-stone-100">
            <div
              className="h-full rounded-full bg-[#1E4D3B] transition-all duration-300"
              style={{ width: `${progressPct}%` }}
            />
          </div>
        </div>

        {/* 본문 목록 */}
        <div className="flex-1 overflow-y-auto p-5">
          {items.length === 0 ? (
            <div className="flex h-full flex-col items-center justify-center py-12 text-center">
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-[#1E4D3B]/10 text-3xl">
                📚
              </div>
              <p className="mt-4 text-base font-bold text-stone-800">
                아직 담은 책이 없어요
              </p>
              <p className="mt-1 text-sm text-stone-500">
                읽고 싶은 종이책을 장바구니에 담아보세요.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOpen(false);
                  onBrowseBooks();
                }}
                className="mt-5 rounded-xl bg-[#1E4D3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
              >
                책 둘러보기
              </button>
            </div>
          ) : (
            <ul className="space-y-3">
              {items.map((item) => (
                <li
                  key={item.bookKey}
                  className="flex items-center gap-3 rounded-2xl border border-stone-200 bg-white p-3 shadow-sm"
                >
                  <div className="w-14 shrink-0">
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
                    <p className="mt-1 text-xs font-semibold text-[#1E4D3B]">
                      즉시 대여 가능
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={async () => {
                      const err = await removeItem(item.bookKey, userId);
                      if (err) onNotice(err);
                    }}
                    className="shrink-0 rounded-lg border border-stone-200 px-2.5 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                  >
                    빼기
                  </button>
                </li>
              ))}
            </ul>
          )}
        </div>

        {/* 하단 고정 영역 */}
        {items.length > 0 && (
          <div className="border-t border-stone-200 bg-white p-5">
            <button
              type="button"
              onClick={onCheckout}
              className="w-full rounded-xl bg-[#1E4D3B] py-3.5 text-base font-bold text-white shadow-sm hover:bg-[#173c2e]"
            >
              대여 신청하기 ({items.length}권)
            </button>
          </div>
        )}
      </div>
    </div>
  );
}
