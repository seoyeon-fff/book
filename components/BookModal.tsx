"use client";

import { useEffect, useState } from "react";
import { BookItem, fetchBooks } from "@/services/books";
import BookCover from "@/components/BookCover";

interface BookModalProps {
  book: BookItem;
  isWished: boolean;
  isInCart: boolean;
  onClose: () => void;
  onSelectBook: (book: BookItem) => void;
  onRent: (book: BookItem) => void;
  onReserve: (book: BookItem) => void;
  onToggleWish: (book: BookItem) => void;
  onToggleCart: (book: BookItem) => void;
}

export default function BookModal({
  book,
  isWished,
  isInCart,
  onClose,
  onSelectBook,
  onRent,
  onReserve,
  onToggleWish,
  onToggleCart,
}: BookModalProps) {
  const [similarBooks, setSimilarBooks] = useState<BookItem[]>([]);

  // ESC 키로 모달 닫기
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if (e.key === "Escape") onClose();
    };
    window.addEventListener("keydown", handleKeyDown);
    return () => window.removeEventListener("keydown", handleKeyDown);
  }, [onClose]);

  // 같은 유형의 인기 도서 6권 추천
  useEffect(() => {
    let mounted = true;
    fetchBooks({
      page: 1,
      pageSize: 7,
      category: book.category,
      sort: "popular",
    })
      .then((res) => {
        if (!mounted) return;
        setSimilarBooks(res.items.filter((b) => b.id !== book.id).slice(0, 6));
      })
      .catch(() => {});
    return () => {
      mounted = false;
    };
  }, [book.id, book.category]);

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label={`${book.parsedTitle.mainTitle} 도서 상세`}
      className="fixed inset-0 z-40 flex items-center justify-center bg-black/50 p-4"
      onClick={onClose}
    >
      <div
        className="max-h-[90vh] w-full max-w-2xl overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
        onClick={(e) => e.stopPropagation()}
      >
        <div className="flex items-start justify-between gap-4">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#1E4D3B]/10 px-3 py-1 text-xs font-bold text-[#1E4D3B]">
              {book.category}
            </span>
            {book.parsedTitle.tags.map((tag) => (
              <span
                key={tag}
                className="rounded-full bg-[#D97706]/15 px-3 py-1 text-xs font-bold text-[#D97706]"
              >
                {tag}
              </span>
            ))}
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg px-2.5 py-1 text-lg font-bold text-stone-500 hover:bg-stone-100"
            aria-label="모달 닫기"
          >
            ✕
          </button>
        </div>

        <div className="mt-4 flex flex-col gap-6 sm:flex-row">
          <div className="w-40 shrink-0">
            <BookCover
              title={book.parsedTitle.mainTitle}
              author={book.author}
              coverUrl={book.coverUrl}
              bgColor={book.coverPalette.bg}
              accentColor={book.coverPalette.accent}
              textColor={book.coverPalette.text}
            />
          </div>

          <div className="flex-1 space-y-3">
            {book.parsedTitle.prefixNote && (
              <p className="text-sm font-medium text-stone-500">
                ({book.parsedTitle.prefixNote})
              </p>
            )}
            <h2 className="text-2xl font-bold text-stone-900">
              {book.parsedTitle.mainTitle}
            </h2>
            {book.parsedTitle.subtitle && (
              <p className="text-base text-stone-600">
                {book.parsedTitle.subtitle}
              </p>
            )}

            <dl className="grid grid-cols-2 gap-2 border-y border-stone-100 py-3 text-sm">
              <div>
                <dt className="text-stone-500">저자</dt>
                <dd className="font-semibold text-stone-800">
                  {book.rawAuthor || "저자 미상"}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">출판사</dt>
                <dd className="font-semibold text-stone-800">
                  {book.publisher}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">발행연도</dt>
                <dd className="font-semibold text-stone-800">
                  {book.publishedYear ?? "미상"}
                </dd>
              </div>
              <div>
                <dt className="text-stone-500">보유 및 대여</dt>
                <dd
                  className={`font-bold ${
                    book.availableCount > 0
                      ? "text-[#1E4D3B]"
                      : "text-[#D97706]"
                  }`}
                >
                  {book.availableCount > 0
                    ? `대여 가능 ${book.availableCount} / ${book.totalCount}권`
                    : "대여 중 - 예약 가능"}
                </dd>
              </div>
            </dl>

            <div className="space-y-2 pt-2">
              <p className="text-xs font-medium text-[#1E4D3B]">
                🚚 온라인 대여 시 집 앞까지 안전하게 배송해 드립니다.
              </p>
              <div className="flex flex-wrap gap-2">
              {book.availableCount > 0 ? (
                <>
                  <button
                    type="button"
                    onClick={() => onRent(book)}
                    className="flex-1 rounded-xl bg-[#1E4D3B] px-4 py-3 text-sm font-semibold text-white hover:bg-[#173c2e] sm:text-base"
                  >
                    지금 대여하기
                  </button>
                  <button
                    type="button"
                    aria-pressed={isInCart}
                    onClick={() => onToggleCart(book)}
                    className={`rounded-xl border px-4 py-3 text-sm font-semibold transition-colors sm:text-base ${
                      isInCart
                        ? "border-[#1E4D3B] bg-[#1E4D3B]/10 text-[#1E4D3B]"
                        : "border-[#D97706] bg-[#D97706]/10 text-[#D97706] hover:bg-[#D97706]/20"
                    }`}
                  >
                    {isInCart ? "장바구니에 담김 ✓" : "장바구니 담기"}
                  </button>
                </>
              ) : (
                <button
                  type="button"
                  onClick={() => onReserve(book)}
                  className="flex-1 rounded-xl bg-[#D97706] px-4 py-3 text-base font-semibold text-white hover:bg-[#b45309]"
                >
                  예약하기
                </button>
              )}
              <button
                type="button"
                onClick={() => onToggleWish(book)}
                className={`rounded-xl border px-4 py-3 text-base font-semibold transition-colors ${
                  isWished
                    ? "border-[#1D6FA3] bg-[#1D6FA3]/10 text-[#1D6FA3]"
                    : "border-stone-300 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                {isWished ? "♥ 찜함" : "♡ 찜하기"}
              </button>
              </div>
            </div>
          </div>
        </div>

        {/* 비슷한 책 6권 추천 */}
        {similarBooks.length > 0 && (
          <section className="mt-6 border-t border-stone-100 pt-5">
            <h3 className="text-sm font-bold text-stone-900">
              같은 유형({book.category})의 비슷한 책
            </h3>
            <div className="mt-3 grid grid-cols-3 gap-2.5 sm:grid-cols-6">
              {similarBooks.map((sim) => (
                <button
                  key={sim.id}
                  type="button"
                  onClick={() => onSelectBook(sim)}
                  className="flex flex-col text-left transition-transform hover:-translate-y-0.5"
                >
                  <BookCover
                    title={sim.parsedTitle.mainTitle}
                    author={sim.author}
                    coverUrl={sim.coverUrl}
                    bgColor={sim.coverPalette.bg}
                    accentColor={sim.coverPalette.accent}
                    textColor={sim.coverPalette.text}
                  />
                  <p className="mt-1 truncate text-[11px] font-medium text-stone-700">
                    {sim.author}
                  </p>
                </button>
              ))}
            </div>
          </section>
        )}
      </div>
    </div>
  );
}
