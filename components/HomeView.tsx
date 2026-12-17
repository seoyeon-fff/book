"use client";

import { useCallback, useEffect, useState } from "react";
import { BookItem, fetchBooks } from "@/services/books";
import BookCover from "@/components/BookCover";
import BookCoverCard from "@/components/BookCoverCard";
import type { RentalRecord } from "@/components/MyPageView";

interface HomeViewProps {
  allCategories: string[];
  rentals: RentalRecord[];
  onSelectBook: (book: BookItem) => void;
  onAddToCart: (book: BookItem) => void;
  onAddManyToCart: (books: BookItem[]) => void;
  onGoSearch: () => void;
  onGoMyPage: () => void;
}

export default function HomeView({
  allCategories,
  rentals,
  onSelectBook,
  onAddToCart,
  onAddManyToCart,
  onGoSearch,
  onGoMyPage,
}: HomeViewProps) {
  const [bannerIdx, setBannerIdx] = useState(0);
  const [top10, setTop10] = useState<BookItem[]>([]);
  const [kidsBooks, setKidsBooks] = useState<BookItem[]>([]);
  const [teenBooks, setTeenBooks] = useState<BookItem[]>([]);
  const [adultBooks, setAdultBooks] = useState<BookItem[]>([]);
  const [newBooks, setNewBooks] = useState<BookItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // 히어로 배너 6초 간격 자동 전환
  useEffect(() => {
    const timer = setInterval(() => {
      setBannerIdx((prev) => (prev + 1) % 3);
    }, 6000);
    return () => clearInterval(timer);
  }, []);

  const loadHome = useCallback(async () => {
    if (allCategories.length === 0) return;
    setLoading(true);
    setError(null);
    try {
      const [topRes, kidsRes, teenRes, adultRes, newRes] = await Promise.all([
        fetchBooks({ page: 1, pageSize: 10, sort: "popular" }),
        fetchBooks({
          page: 1,
          pageSize: 8,
          readerGroup: "kids",
          allCategories,
          sort: "popular",
        }),
        fetchBooks({
          page: 1,
          pageSize: 8,
          readerGroup: "teen",
          allCategories,
          sort: "popular",
        }),
        fetchBooks({
          page: 1,
          pageSize: 8,
          readerGroup: "adult",
          allCategories,
          sort: "popular",
        }),
        fetchBooks({
          page: 1,
          pageSize: 8,
          onlyNew: true,
          sort: "newest",
        }),
      ]);

      setTop10(topRes.items);
      setKidsBooks(kidsRes.items);
      setTeenBooks(teenRes.items);
      setAdultBooks(adultRes.items);
      setNewBooks(newRes.items);
    } catch (err) {
      setError(
        err instanceof Error
          ? err.message
          : "홈 도서 데이터를 불러오지 못했습니다."
      );
    } finally {
      setLoading(false);
    }
  }, [allCategories]);

  useEffect(() => {
    loadHome();
  }, [loadHome]);

  const banners = [
    {
      tag: "이번 주 종이책 큐레이션",
      title: "서점에 가지 않아도 집 앞으로 찾아오는 도서관, 이번 주 추천 도서 3권 빌려보기",
      subtitle: "전용 리턴 백에 담아 집 앞까지 안전하게 배송해 드립니다.",
      bg: "from-[#1E4D3B] to-[#16382b]",
      books: top10.slice(0, 3),
    },
    {
      tag: "우리 아이 책숲",
      title: "우리 아이 첫 그림책, 집에서 편하게 읽어주세요",
      subtitle: "UV 살균·소독을 마친 깨끗한 유아·어린이 도서를 보내드립니다.",
      bg: "from-[#D97706] to-[#b45309]",
      books: kidsBooks.slice(0, 3),
    },
    {
      tag: "주말 인문 교양",
      title: "주말, 인천 바다처럼 깊은 인문 교양",
      subtitle: "다 읽은 책은 반납일에 문 앞에 두시면 기사님이 자동 수거합니다.",
      bg: "from-[#1D6FA3] to-[#15527a]",
      books: adultBooks.slice(0, 3),
    },
  ];

  const currentBanner = banners[bannerIdx];

  const handleBundleRent = (bundle: BookItem[]) => {
    onAddManyToCart(bundle.slice(0, 3));
  };

  if (loading) {
    return (
      <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
        <div className="h-64 animate-pulse rounded-3xl bg-stone-200" />
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-4 lg:grid-cols-5">
          {Array.from({ length: 5 }).map((_, i) => (
            <div key={i} className="h-64 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      </main>
    );
  }

  if (error) {
    return (
      <main className="mx-auto w-full max-w-4xl px-4 py-12 sm:px-6">
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
          <p className="text-lg font-bold text-red-900">
            홈 화면을 불러오지 못했습니다.
          </p>
          <p className="mt-1 text-sm text-red-700">{error}</p>
          <button
            type="button"
            onClick={loadHome}
            className="mt-4 rounded-xl bg-[#1E4D3B] px-5 py-2.5 text-base font-semibold text-white"
          >
            다시 시도
          </button>
        </div>
      </main>
    );
  }

  const deliveringRentals = rentals.filter(
    (r) => (r.status ?? "delivering") === "delivering"
  );

  return (
    <main className="mx-auto w-full max-w-6xl space-y-10 px-4 py-8 sm:px-6">
      {/* 현재 이용 중인 배송 현황 배너 (배송 중 건이 있을 때만 표시) */}
      {deliveringRentals.length > 0 && (
        <section className="flex flex-col justify-between gap-3 rounded-2xl border border-[#1E4D3B]/25 bg-[#1E4D3B]/5 p-5 sm:flex-row sm:items-center">
          <div className="space-y-1">
            <p className="text-base font-bold text-[#1E4D3B]">
              대여 신청하신 책 {deliveringRentals.length}권이 집 앞으로 배송 중입니다 🚚
            </p>
            <p className="text-sm text-stone-600">
              반납 예정일 {deliveringRentals[0].dueAt} · 반납일에 문 앞에
              두시면 자동 수거됩니다
            </p>
          </div>
          <button
            type="button"
            onClick={onGoMyPage}
            className="shrink-0 rounded-xl bg-[#1E4D3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
          >
            배송·반납 관리
          </button>
        </section>
      )}

      {/* 히어로 배너 3장 */}
      <section
        className={`relative overflow-hidden rounded-3xl bg-gradient-to-br ${currentBanner.bg} p-6 text-white shadow-md sm:p-10`}
      >
        <div className="flex flex-col gap-8 lg:flex-row lg:items-center lg:justify-between">
          <div className="max-w-lg space-y-4">
            <span className="inline-block rounded-full bg-white/20 px-3 py-1 text-xs font-bold">
              {currentBanner.tag} · {bannerIdx + 1} / 3
            </span>
            <h1 className="text-2xl font-extrabold leading-tight sm:text-3xl">
              {currentBanner.title}
            </h1>
            <p className="text-sm text-white/90 sm:text-base">
              {currentBanner.subtitle}
            </p>
            <div className="flex flex-wrap gap-3 pt-2">
              {currentBanner.books.length > 0 && (
                <button
                  type="button"
                  onClick={() => handleBundleRent(currentBanner.books)}
                  className="rounded-xl bg-white px-5 py-3 text-base font-bold text-stone-900 shadow hover:bg-stone-100"
                >
                  장바구니에 담기
                </button>
              )}
              <button
                type="button"
                onClick={onGoSearch}
                className="rounded-xl border border-white/40 bg-white/10 px-5 py-3 text-base font-semibold text-white hover:bg-white/20"
              >
                전체 도서 보기
              </button>
            </div>
          </div>

          <div className="flex gap-3 overflow-x-auto pb-2">
            {currentBanner.books.map((book) => (
              <button
                key={book.id}
                type="button"
                onClick={() => onSelectBook(book)}
                className="group relative w-28 shrink-0 text-left transition-transform hover:-translate-y-1 sm:w-32"
              >
                <BookCover
                  title={book.parsedTitle.mainTitle}
                  author={book.author}
                  coverUrl={book.coverUrl}
                  bgColor={book.coverPalette.bg}
                  accentColor={book.coverPalette.accent}
                  textColor={book.coverPalette.text}
                />
                <span
                  className="mt-1.5 inline-block rounded px-1.5 py-0.5 text-[10px] font-bold text-white"
                  style={{ backgroundColor: book.coverPalette.accent }}
                >
                  {book.category}
                </span>
              </button>
            ))}
          </div>
        </div>

        <div className="mt-6 flex items-center gap-2">
          {banners.map((b, idx) => (
            <button
              key={b.title}
              type="button"
              onClick={() => setBannerIdx(idx)}
              aria-label={`배너 ${idx + 1}: ${b.title}`}
              className={`h-2.5 rounded-full transition-all ${
                bannerIdx === idx ? "w-8 bg-white" : "w-2.5 bg-white/40"
              }`}
            />
          ))}
        </div>
      </section>

      {/* 실시간 인기 대여 도서 TOP 10 */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
            실시간 인기 대여 도서 TOP 10
          </h2>
          <p className="text-sm text-stone-500">
            즉시 대여 가능 여부를 확인하고 집 앞으로 받아보세요
          </p>
        </div>
        <div className="flex gap-4 overflow-x-auto pb-3">
          {top10.map((book, idx) => (
            <BookCoverCard
              key={book.id}
              book={book}
              rankBadge={idx + 1}
              compact
              onSelect={onSelectBook}
              onAddToCart={onAddToCart}
            />
          ))}
        </div>
      </section>

      {/* 함께 빌리기 좋은 테마 큐레이션 */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
            함께 빌리기 좋은 테마 큐레이션
          </h2>
          <p className="text-sm text-stone-500">
            한 번의 배송으로 여러 권을 함께 대여해 보세요
          </p>
        </div>
        <div className="grid gap-4 md:grid-cols-2">
          {[
            {
              title: "주말에 몰입해서 읽고 반납하기 좋은 추천 3선",
              books: adultBooks.slice(0, 3),
            },
            {
              title: "가볍게 읽고 돌려보내는 에세이·교양 모음",
              books: teenBooks.slice(0, 3),
            },
          ].map((bundle) => (
            <div
              key={bundle.title}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <div>
                <h3 className="text-base font-bold text-stone-900">
                  {bundle.title}
                </h3>
                <div className="mt-4 flex gap-3 overflow-x-auto pb-1">
                  {bundle.books.map((b) => (
                    <button
                      key={b.id}
                      type="button"
                      onClick={() => onSelectBook(b)}
                      className="w-24 shrink-0 text-left"
                    >
                      <BookCover
                        title={b.parsedTitle.mainTitle}
                        author={b.author}
                        coverUrl={b.coverUrl}
                        bgColor={b.coverPalette.bg}
                        accentColor={b.coverPalette.accent}
                        textColor={b.coverPalette.text}
                      />
                    </button>
                  ))}
                </div>
              </div>
              <button
                type="button"
                onClick={() => handleBundleRent(bundle.books)}
                className="mt-4 w-full rounded-xl bg-[#1E4D3B]/10 py-2.5 text-sm font-bold text-[#1E4D3B] hover:bg-[#1E4D3B]/15"
              >
                묶음 전체 담기
              </button>
            </div>
          ))}
        </div>
      </section>

      {/* 독자 그룹별 추천 */}
      {[
        { title: "유아·어린이 추천 도서", books: kidsBooks },
        { title: "청소년 추천 도서", books: teenBooks },
        { title: "성인 추천 도서", books: adultBooks },
      ].map((section) => (
        <section key={section.title} className="space-y-4">
          <div className="flex items-end justify-between">
            <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
              {section.title}
            </h2>
            <button
              type="button"
              onClick={onGoSearch}
              className="text-sm font-semibold text-[#1E4D3B] hover:underline"
            >
              더보기 →
            </button>
          </div>
          {section.books.length > 0 && (
            <div className="flex gap-4 overflow-x-auto pb-3">
              {section.books.map((book) => (
                <BookCoverCard
                  key={book.id}
                  book={book}
                  compact
                  onSelect={onSelectBook}
                  onAddToCart={onAddToCart}
                />
              ))}
            </div>
          )}
        </section>
      ))}

      {/* 신간 코너 (최근 2년) */}
      <section className="space-y-4">
        <div>
          <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
            신간 코너
          </h2>
          <p className="text-sm text-stone-500">
            최근 2년 안에 발행된 따끈따끈한 신간 도서
          </p>
        </div>
        {newBooks.length > 0 && (
          <div className="flex gap-4 overflow-x-auto pb-3">
            {newBooks.map((book) => (
              <BookCoverCard
                key={book.id}
                book={book}
                compact
                onSelect={onSelectBook}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>
        )}
      </section>
    </main>
  );
}
