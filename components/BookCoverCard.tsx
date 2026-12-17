"use client";

import { useEffect, useState } from "react";
import { BookItem } from "@/services/books";
import { fetchBookCoverByTitle } from "@/services/kakaoBooks";
import BookCover from "@/components/BookCover";

interface BookCoverCardProps {
  book: BookItem;
  onSelect: (book: BookItem) => void;
  onAddToCart?: (book: BookItem) => void;
  rankBadge?: number;
  compact?: boolean;
}

export default function BookCoverCard({
  book,
  onSelect,
  onAddToCart,
  rankBadge,
  compact = false,
}: BookCoverCardProps) {
  const isAvailable = book.availableCount > 0;
  const [resolvedCover, setResolvedCover] = useState(book.coverUrl ?? "");

  useEffect(() => {
    if (book.coverUrl) {
      setResolvedCover(book.coverUrl);
      return;
    }
    let mounted = true;
    fetchBookCoverByTitle(book.parsedTitle.mainTitle).then((url) => {
      if (mounted && url) setResolvedCover(url);
    });
    return () => {
      mounted = false;
    };
  }, [book.coverUrl, book.parsedTitle.mainTitle]);

  return (
    <article
      onClick={() => onSelect(book)}
      className={`group flex cursor-pointer flex-col rounded-2xl border border-stone-200 bg-white p-3 shadow-sm transition-all hover:-translate-y-0.5 hover:border-[#1E4D3B]/40 hover:shadow-md ${
        compact ? "w-44 shrink-0 sm:w-48" : ""
      }`}
    >
      <div className="relative">
        <BookCover
          title={book.parsedTitle.mainTitle}
          author={book.author}
          coverUrl={resolvedCover}
          bgColor={book.coverPalette.bg}
          accentColor={book.coverPalette.accent}
          textColor={book.coverPalette.text}
        />
        {rankBadge !== undefined && (
          <span className="absolute right-2 top-2 flex h-6 min-w-6 items-center justify-center rounded-full bg-[#1E4D3B] px-1.5 text-xs font-extrabold text-white shadow">
            {rankBadge}
          </span>
        )}
        {onAddToCart && (
          <button
            type="button"
            onClick={(e) => {
              e.stopPropagation();
              onAddToCart(book);
            }}
            aria-label={`${book.parsedTitle.mainTitle} 장바구니 담기`}
            className="absolute bottom-2 right-2 rounded-full bg-[#1E4D3B] px-2.5 py-1 text-[11px] font-bold text-white shadow-md transition-opacity md:opacity-0 md:group-hover:opacity-100"
          >
            + 담기
          </button>
        )}
      </div>

      <div className="mt-3 flex flex-1 flex-col justify-between">
        <div>
          <h4 className="line-clamp-2 text-sm font-bold text-stone-900 group-hover:text-[#1E4D3B]">
            {book.parsedTitle.mainTitle}
          </h4>
          {book.parsedTitle.subtitle && (
            <p className="mt-0.5 line-clamp-1 text-xs text-stone-500">
              {book.parsedTitle.subtitle}
            </p>
          )}
          <p className="mt-1 truncate text-xs text-stone-600">
            {book.author} · {book.publisher}
          </p>
        </div>

        <div className="mt-2.5 flex items-center justify-between border-t border-stone-100 pt-2">
          <span
            className={`text-xs font-bold ${
              isAvailable ? "text-[#1E4D3B]" : "text-[#D97706]"
            }`}
          >
            {isAvailable
              ? `대여 가능 ${book.availableCount}권`
              : "대여 중 - 예약 가능"}
          </span>
          {book.publishedYear && (
            <span className="text-[11px] text-stone-400">
              {book.publishedYear}
            </span>
          )}
        </div>
      </div>
    </article>
  );
}
