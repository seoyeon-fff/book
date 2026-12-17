"use client";

import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import {
  BookItem,
  READER_GROUPS,
  ReaderGroupId,
  SortOption,
  classifyReaderGroup,
  fetchBooks,
} from "@/services/books";
import BookCoverCard from "@/components/BookCoverCard";

interface SearchViewProps {
  allCategories: string[];
  onSelectBook: (book: BookItem) => void;
  onAddToCart: (book: BookItem) => void;
}

const PAGE_SIZE = 24;

export default function SearchView({
  allCategories,
  onSelectBook,
  onAddToCart,
}: SearchViewProps) {
  const [searchInput, setSearchInput] = useState("");
  const [debouncedSearch, setDebouncedSearch] = useState("");
  const [readerGroup, setReaderGroup] = useState<ReaderGroupId>("all");
  const [selectedCategory, setSelectedCategory] = useState<string | null>(null);
  const [yearFrom, setYearFrom] = useState<string>("");
  const [yearTo, setYearTo] = useState<string>("");
  const [onlyAvailable, setOnlyAvailable] = useState(false);
  const [sort, setSort] = useState<SortOption>("popular");

  const [books, setBooks] = useState<BookItem[]>([]);
  const [totalCount, setTotalCount] = useState(0);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);

  const sentinelRef = useRef<HTMLDivElement | null>(null);

  // 300ms 디바운스
  useEffect(() => {
    const timer = setTimeout(() => {
      setDebouncedSearch(searchInput);
      setPage(1);
    }, 300);
    return () => clearTimeout(timer);
  }, [searchInput]);

  const parsedYearFrom = yearFrom.trim() ? Number(yearFrom) : null;
  const parsedYearTo = yearTo.trim() ? Number(yearTo) : null;

  const loadPage = useCallback(
    async (targetPage: number, append: boolean) => {
      if (append) {
        setLoadingMore(true);
      } else {
        setLoading(true);
      }
      setError(null);

      try {
        const res = await fetchBooks({
          page: targetPage,
          pageSize: PAGE_SIZE,
          search: debouncedSearch,
          readerGroup,
          category: selectedCategory,
          onlyAvailable,
          yearFrom: Number.isFinite(parsedYearFrom) ? parsedYearFrom : null,
          yearTo: Number.isFinite(parsedYearTo) ? parsedYearTo : null,
          sort,
          allCategories,
        });

        setTotalCount(res.totalCount);
        setBooks((prev) => (append ? [...prev, ...res.items] : res.items));
        setHasMore(targetPage * PAGE_SIZE < res.totalCount);
      } catch (err) {
        setError(
          err instanceof Error ? err.message : "검색 결과를 불러오지 못했습니다."
        );
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [
      debouncedSearch,
      readerGroup,
      selectedCategory,
      onlyAvailable,
      parsedYearFrom,
      parsedYearTo,
      sort,
      allCategories,
    ]
  );

  // 필터/검색 변경 시 1페이지부터 재조회
  useEffect(() => {
    loadPage(1, false);
  }, [loadPage]);

  // 무한 스크롤 (IntersectionObserver)
  useEffect(() => {
    const el = sentinelRef.current;
    if (!el || !hasMore || loading || loadingMore) return;

    const observer = new IntersectionObserver(
      (entries) => {
        if (entries[0]?.isIntersecting) {
          const nextPage = page + 1;
          setPage(nextPage);
          loadPage(nextPage, true);
        }
      },
      { rootMargin: "200px" }
    );

    observer.observe(el);
    return () => observer.disconnect();
  }, [hasMore, loading, loadingMore, page, loadPage]);

  const visibleCategories = useMemo(() => {
    if (readerGroup === "all") return allCategories;
    return allCategories.filter((c) => classifyReaderGroup(c) === readerGroup);
  }, [allCategories, readerGroup]);

  const handleResetFilters = () => {
    setSearchInput("");
    setDebouncedSearch("");
    setReaderGroup("all");
    setSelectedCategory(null);
    setYearFrom("");
    setYearTo("");
    setOnlyAvailable(false);
    setSort("popular");
    setPage(1);
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-6 px-4 py-8 sm:px-6">
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
        <div className="flex flex-col gap-4 md:flex-row md:items-center md:justify-between">
          <div>
            <h1 className="text-2xl font-bold text-stone-900">도서 검색</h1>
            <p className="mt-1 text-sm text-stone-500">
              제목, 저자, 출판사 및 한글 초성(예: ㅎㄱ)으로 검색할 수 있습니다.
            </p>
          </div>
          <div className="flex w-full max-w-lg items-center gap-2">
            <input
              type="search"
              value={searchInput}
              onChange={(e) => setSearchInput(e.target.value)}
              placeholder="제목, 저자, 출판사 또는 초성 입력"
              className="w-full rounded-xl border border-stone-300 bg-[#FAFAF8] px-4 py-3 text-base text-stone-900 placeholder:text-stone-400 focus:border-[#1E4D3B] focus:outline-none"
            />
            <button
              type="button"
              onClick={handleResetFilters}
              className="shrink-0 rounded-xl border border-stone-300 bg-white px-4 py-3 text-sm font-semibold text-stone-700 hover:bg-stone-50"
            >
              초기화
            </button>
          </div>
        </div>

        {/* 독자 그룹 탭 */}
        <div className="mt-5 flex flex-wrap gap-2 border-t border-stone-100 pt-4">
          {READER_GROUPS.map((group) => (
            <button
              key={group.id}
              type="button"
              onClick={() => {
                setReaderGroup(group.id);
                setSelectedCategory(null);
                setPage(1);
              }}
              className={`rounded-xl px-4 py-2 text-sm font-semibold transition-colors sm:text-base ${
                readerGroup === group.id
                  ? "bg-[#1E4D3B] text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              {group.label}
            </button>
          ))}
        </div>

        {/* 세부 유형 칩 */}
        {visibleCategories.length > 0 && (
          <div className="mt-3 flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => {
                setSelectedCategory(null);
                setPage(1);
              }}
              className={`rounded-full px-3 py-1 text-xs font-semibold sm:text-sm ${
                selectedCategory === null
                  ? "bg-[#1D6FA3] text-white"
                  : "border border-stone-200 bg-white text-stone-700"
              }`}
            >
              전체 유형
            </button>
            {visibleCategories.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => {
                  setSelectedCategory(cat);
                  setPage(1);
                }}
                className={`rounded-full px-3 py-1 text-xs font-semibold sm:text-sm ${
                  selectedCategory === cat
                    ? "bg-[#1D6FA3] text-white"
                    : "border border-stone-200 bg-white text-stone-700"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>
        )}

        {/* 출간연도 범위, 대여 가능 토글, 정렬 */}
        <div className="mt-4 flex flex-wrap items-center justify-between gap-3 border-t border-stone-100 pt-4">
          <div className="flex flex-wrap items-center gap-3">
            <div className="flex items-center gap-1.5 text-sm">
              <span className="text-stone-600">출간연도</span>
              <input
                type="number"
                placeholder="시작"
                value={yearFrom}
                onChange={(e) => {
                  setYearFrom(e.target.value);
                  setPage(1);
                }}
                className="w-20 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
              />
              <span>~</span>
              <input
                type="number"
                placeholder="끝"
                value={yearTo}
                onChange={(e) => {
                  setYearTo(e.target.value);
                  setPage(1);
                }}
                className="w-20 rounded-lg border border-stone-300 px-2.5 py-1.5 text-sm"
              />
            </div>

            <button
              type="button"
              onClick={() => {
                setOnlyAvailable((prev) => !prev);
                setPage(1);
              }}
              className={`rounded-lg border px-3.5 py-1.5 text-sm font-semibold ${
                onlyAvailable
                  ? "border-[#1E4D3B] bg-[#1E4D3B]/10 text-[#1E4D3B]"
                  : "border-stone-200 bg-white text-stone-700"
              }`}
            >
              {onlyAvailable ? "✓ 대여 가능한 책만 보기" : "대여 가능한 책만 보기"}
            </button>
          </div>

          <div className="flex items-center gap-3">
            <span className="text-sm text-stone-500">
              검색 결과 <strong className="text-stone-900">{totalCount}</strong>건
            </span>
            <select
              value={sort}
              onChange={(e) => {
                setSort(e.target.value as SortOption);
                setPage(1);
              }}
              className="rounded-lg border border-stone-300 bg-white px-3 py-1.5 text-sm font-medium text-stone-800"
            >
              <option value="popular">인기순</option>
              <option value="newest">최신순</option>
              <option value="title">제목순</option>
            </select>
          </div>
        </div>
      </section>

      {loading ? (
        <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
          {Array.from({ length: 12 }).map((_, i) => (
            <div
              key={i}
              className="h-64 animate-pulse rounded-2xl border border-stone-200 bg-white p-3"
            />
          ))}
        </div>
      ) : error ? (
        <div className="rounded-2xl border border-red-200 bg-red-50 p-8 text-center">
          <p className="text-base font-bold text-red-900">{error}</p>
          <button
            type="button"
            onClick={() => loadPage(1, false)}
            className="mt-4 rounded-xl bg-[#1E4D3B] px-5 py-2.5 text-sm font-semibold text-white"
          >
            다시 시도
          </button>
        </div>
      ) : books.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
          <p className="text-lg font-bold text-stone-800">
            검색 결과가 없습니다.
          </p>
          <p className="mt-1 text-sm text-stone-500">
            다른 검색어나 필터 조건을 선택해 보세요.
          </p>
        </div>
      ) : (
        <>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-6">
            {books.map((book) => (
              <BookCoverCard
                key={book.id}
                book={book}
                onSelect={onSelectBook}
                onAddToCart={onAddToCart}
              />
            ))}
          </div>

          <div ref={sentinelRef} className="py-6 text-center text-sm text-stone-500">
            {loadingMore
              ? "도서를 더 불러오는 중..."
              : hasMore
              ? "스크롤하면 더 많은 도서를 불러옵니다."
              : "모든 검색 결과를 확인했습니다."}
          </div>
        </>
      )}
    </main>
  );
}
