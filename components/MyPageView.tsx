"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  BOOKS_TABLE,
  BookItem,
  BookRow,
  TEMP_USER_ID,
  classifyReaderGroup,
  fetchBooks,
  formatPublisher,
  formatShortAuthor,
  getCoverPalette,
  parseBookTitle,
} from "@/services/books";
import { RENTAL_POLICY } from "@/constants/policy";
import {
  DeliveryHistoryItem,
  DeliveryStatus,
  fetchDeliveryHistory,
} from "@/services/rentals";
import BookCover from "@/components/BookCover";

export interface RentalRecord {
  rentalId?: string;
  book: BookItem;
  rentedAt: string;
  dueAt: string;
  extended: boolean;
  status?: string;
}

interface CustomShelf {
  id: string;
  emoji: string;
  name: string;
  books: BookItem[];
}

interface BookmarkedFeedItem {
  bookmarkId: string;
  postId: string;
  quote: string;
  comment: string;
  authorLabel: string;
  createdAt: string;
  book: BookItem | null;
}

interface MyPageViewProps {
  rentals: RentalRecord[];
  reservations: BookItem[];
  wishedBooks: BookItem[];
  pastRentals: BookItem[];
  initialSubTab?: "shelves" | "rentals" | "feed";
  onReturnBook: (bookId: number) => void;
  onExtendBook: (bookId: number) => void;
  onSelectBook: (book: BookItem) => void;
  onMoveWishToCart: (book: BookItem) => void;
  onGoFeed?: () => void;
}

export default function MyPageView({
  rentals,
  reservations,
  wishedBooks,
  pastRentals,
  initialSubTab = "shelves",
  onReturnBook,
  onExtendBook,
  onSelectBook,
  onMoveWishToCart,
  onGoFeed,
}: MyPageViewProps) {
  const { user } = useAuth();
  const displayName =
    (user?.user_metadata?.full_name as string | undefined) ??
    (user?.user_metadata?.name as string | undefined) ??
    "인천시민";
  const avatarUrl = user?.user_metadata?.avatar_url as string | undefined;
  const userId = user?.id ?? TEMP_USER_ID;

  const [subTab, setSubTab] = useState<"shelves" | "rentals" | "feed">(initialSubTab);

  useEffect(() => {
    setSubTab(initialSubTab);
  }, [initialSubTab]);
  const [feedSubTab, setFeedSubTab] = useState<"bookmarked" | "liked">("bookmarked");
  const [bookmarkedFeeds, setBookmarkedFeeds] = useState<BookmarkedFeedItem[]>([]);
  const [likedFeeds, setLikedFeeds] = useState<BookmarkedFeedItem[]>([]);
  const [loadingBookmarks, setLoadingBookmarks] = useState(false);
  const [deliveryHistory, setDeliveryHistory] = useState<DeliveryHistoryItem[]>([]);
  const [loadingHistory, setLoadingHistory] = useState(false);
  const [totalPeriod, setTotalPeriod] = useState<"month" | "year" | "all">("all");
  const [confirmReturnBookId, setConfirmReturnBookId] = useState<number | null>(null);
  const [confirmExtendRecord, setConfirmExtendRecord] = useState<RentalRecord | null>(null);

  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (confirmExtendRecord) setConfirmExtendRecord(null);
      else if (confirmReturnBookId !== null) setConfirmReturnBookId(null);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [confirmExtendRecord, confirmReturnBookId]);
  const [customShelves, setCustomShelves] = useState<CustomShelf[]>([]);
  const [newShelfOpen, setNewShelfOpen] = useState(false);
  const [newEmoji, setNewEmoji] = useState("📚");
  const [newName, setNewName] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  // 서재에 책 추가 모달 상태
  const [targetShelfId, setTargetShelfId] = useState<string | null>(null);
  const [bookSearch, setBookSearch] = useState("");
  const [searchResults, setSearchResults] = useState<BookItem[]>([]);
  const [searching, setSearching] = useState(false);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadBookmarkedFeeds = useCallback(async () => {
    if (!user?.id) {
      setBookmarkedFeeds([]);
      return;
    }
    setLoadingBookmarks(true);
    try {
      const supabase = createClient();
      const { data: bmRows, error } = await supabase
        .from("feed_bookmarks")
        .select("id, post_id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error || !bmRows || bmRows.length === 0) {
        setBookmarkedFeeds([]);
        return;
      }

      const postIds = bmRows.map((b) => String(b.post_id));
      const { data: postRows } = await supabase
        .from("feed_posts")
        .select("id, user_id, book_번호, content, created_at")
        .in("id", postIds);

      const postMap = new Map<
        string,
        { user_id: string; book_번호: number | null; content: string; created_at: string }
      >();
      const bookIds: number[] = [];
      for (const p of postRows ?? []) {
        postMap.set(String(p.id), {
          user_id: String(p.user_id),
          book_번호: (p.book_번호 as number | null) ?? null,
          content: String(p.content ?? ""),
          created_at: String(p.created_at),
        });
        if (p.book_번호) bookIds.push(Number(p.book_번호));
      }

      const bookMap = new Map<number, BookItem>();
      if (bookIds.length > 0) {
        const { data: bookRows } = await supabase
          .from(BOOKS_TABLE)
          .select("번호, 서명, 저자, 발행자, 발행연도, 수량, 유형")
          .in("번호", Array.from(new Set(bookIds)));

        for (const row of (bookRows ?? []) as BookRow[]) {
          const parsedTitle = parseBookTitle(row.서명);
          const category = (row.유형 ?? "기타").trim() || "기타";
          const readerGroup = classifyReaderGroup(category);
          const qty = Math.max(0, row.수량 ?? 0);
          bookMap.set(row.번호, {
            id: row.번호,
            mergedIds: [row.번호],
            rawTitle: row.서명 ?? "",
            parsedTitle,
            author: formatShortAuthor(row.저자),
            rawAuthor: row.저자 ?? "",
            publisher: formatPublisher(row.발행자),
            publishedYear: row.발행연도,
            totalCount: qty,
            availableCount: qty,
            category,
            readerGroup,
            coverPalette: getCoverPalette(parsedTitle.mainTitle, readerGroup),
          });
        }
      }

      const items: BookmarkedFeedItem[] = [];
      for (const bm of bmRows) {
        const post = postMap.get(String(bm.post_id));
        if (!post) continue;
        const [quotePart, commentPart] = post.content.split("\n— ");
        items.push({
          bookmarkId: String(bm.id),
          postId: String(bm.post_id),
          quote: quotePart ?? "",
          comment: commentPart ?? "",
          authorLabel:
            user.id === post.user_id ? "나 (인천시민)" : "인천시민 독자가",
          createdAt: post.created_at.slice(0, 10),
          book: post.book_번호 ? bookMap.get(post.book_번호) ?? null : null,
        });
      }
      setBookmarkedFeeds(items);
    } catch {
      setBookmarkedFeeds([]);
    } finally {
      setLoadingBookmarks(false);
    }
  }, [user?.id]);

  const loadLikedFeeds = useCallback(async () => {
    if (!user?.id) {
      setLikedFeeds([]);
      return;
    }
    setLoadingBookmarks(true);
    try {
      const supabase = createClient();
      const { data: likeRows, error } = await supabase
        .from("feed_likes")
        .select("id, post_id, created_at")
        .eq("user_id", user.id)
        .order("created_at", { ascending: false });

      if (error || !likeRows || likeRows.length === 0) {
        setLikedFeeds([]);
        return;
      }

      const postIds = likeRows.map((l) => String(l.post_id));
      const { data: postRows } = await supabase
        .from("feed_posts")
        .select("id, user_id, book_번호, content, created_at")
        .in("id", postIds);

      const postMap = new Map<
        string,
        { user_id: string; book_번호: number | null; content: string; created_at: string }
      >();
      const bookIds: number[] = [];
      for (const p of postRows ?? []) {
        postMap.set(String(p.id), {
          user_id: String(p.user_id),
          book_번호: (p.book_번호 as number | null) ?? null,
          content: String(p.content ?? ""),
          created_at: String(p.created_at),
        });
        if (p.book_번호) bookIds.push(Number(p.book_번호));
      }

      const bookMap = new Map<number, BookItem>();
      if (bookIds.length > 0) {
        const { data: bookRows } = await supabase
          .from(BOOKS_TABLE)
          .select("번호, 서명, 저자, 발행자, 발행연도, 수량, 유형")
          .in("번호", Array.from(new Set(bookIds)));

        for (const row of (bookRows ?? []) as BookRow[]) {
          const parsedTitle = parseBookTitle(row.서명);
          const category = (row.유형 ?? "기타").trim() || "기타";
          const readerGroup = classifyReaderGroup(category);
          const qty = Math.max(0, row.수량 ?? 0);
          bookMap.set(row.번호, {
            id: row.번호,
            mergedIds: [row.번호],
            rawTitle: row.서명 ?? "",
            parsedTitle,
            author: formatShortAuthor(row.저자),
            rawAuthor: row.저자 ?? "",
            publisher: formatPublisher(row.발행자),
            publishedYear: row.발행연도,
            totalCount: qty,
            availableCount: qty,
            category,
            readerGroup,
            coverPalette: getCoverPalette(parsedTitle.mainTitle, readerGroup),
          });
        }
      }

      const items: BookmarkedFeedItem[] = [];
      for (const lk of likeRows) {
        const post = postMap.get(String(lk.post_id));
        if (!post) continue;
        const [quotePart, commentPart] = post.content.split("\n— ");
        items.push({
          bookmarkId: String(lk.id),
          postId: String(lk.post_id),
          quote: quotePart ?? "",
          comment: commentPart ?? "",
          authorLabel:
            user.id === post.user_id ? "나 (인천시민)" : "인천시민 독자가",
          createdAt: post.created_at.slice(0, 10),
          book: post.book_번호 ? bookMap.get(post.book_번호) ?? null : null,
        });
      }
      setLikedFeeds(items);
    } catch {
      setLikedFeeds([]);
    } finally {
      setLoadingBookmarks(false);
    }
  }, [user?.id]);

  // 로그인 시 이전 배송 기록(총 대여 계산용) 자동 조회
  useEffect(() => {
    if (!user?.id) {
      setDeliveryHistory([]);
      return;
    }
    setLoadingHistory(true);
    fetchDeliveryHistory(user.id)
      .then(setDeliveryHistory)
      .catch(() => setDeliveryHistory([]))
      .finally(() => setLoadingHistory(false));
  }, [user?.id, rentals.length]);

  useEffect(() => {
    if (subTab === "feed") {
      if (feedSubTab === "bookmarked") loadBookmarkedFeeds();
      else loadLikedFeeds();
    }
  }, [subTab, feedSubTab, loadBookmarkedFeeds, loadLikedFeeds]);

  const now = new Date();
  const currentMonthPrefix = now.toISOString().slice(0, 7);
  const currentYearPrefix = now.toISOString().slice(0, 4);
  const filteredTotalCount = deliveryHistory.filter((item) => {
    if (totalPeriod === "month") return item.rentedAt.startsWith(currentMonthPrefix);
    if (totalPeriod === "year") return item.rentedAt.startsWith(currentYearPrefix);
    return true;
  }).length;

  const handleRemoveBookmark = async (bookmarkId: string) => {
    const prev = bookmarkedFeeds;
    setBookmarkedFeeds((list) => list.filter((b) => b.bookmarkId !== bookmarkId));
    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("feed_bookmarks")
        .delete()
        .eq("id", bookmarkId);
      if (error) throw error;
      showToast("북마크를 해제했습니다.");
    } catch {
      setBookmarkedFeeds(prev);
      showToast("북마크 해제에 실패했습니다.");
    }
  };

  const handleCreateShelf = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!newName.trim()) return;
    const localId = `shelf-${Date.now()}`;
    const created: CustomShelf = {
      id: localId,
      emoji: newEmoji || "📚",
      name: newName.trim(),
      books: [],
    };

    try {
      const supabase = createClient();
      const { data } = await supabase
        .from("shelves")
        .insert({ user_id: userId, name: `${created.emoji} ${created.name}` })
        .select("id")
        .single();
      if (data?.id) created.id = data.id;
    } catch {
      // 로컬 상태 유지
    }

    setCustomShelves((prev) => [...prev, created]);
    setNewName("");
    setNewShelfOpen(false);
    showToast(`"${created.emoji} ${created.name}" 서재가 생성되었습니다.`);
  };

  const handleDeleteShelf = async (shelfId: string) => {
    const target = customShelves.find((s) => s.id === shelfId);
    setCustomShelves((prev) => prev.filter((s) => s.id !== shelfId));
    try {
      const supabase = createClient();
      await supabase.from("shelves").delete().eq("id", shelfId);
    } catch {
      // 로컬 상태 유지
    }
    if (target) showToast(`"${target.emoji} ${target.name}" 서재를 삭제했습니다.`);
  };

  const handleSearchBooksForShelf = async (e: React.FormEvent) => {
    e.preventDefault();
    setSearching(true);
    try {
      const res = await fetchBooks({
        page: 1,
        pageSize: 12,
        search: bookSearch,
        sort: "popular",
      });
      setSearchResults(res.items);
    } finally {
      setSearching(false);
    }
  };

  const handleAddBookToShelf = async (book: BookItem) => {
    if (!targetShelfId) return;
    setCustomShelves((prev) =>
      prev.map((s) =>
        s.id === targetShelfId && !s.books.some((b) => b.id === book.id)
          ? { ...s, books: [...s.books, book] }
          : s
      )
    );
    try {
      const supabase = createClient();
      await supabase
        .from("shelf_books")
        .insert({ shelf_id: targetShelfId, book_번호: book.id });
    } catch {
      // 로컬 상태 유지
    }
    showToast(`"${book.parsedTitle.mainTitle}"을(를) 서재에 담았습니다.`);
  };

  const handleRemoveBookFromShelf = async (shelfId: string, bookId: number) => {
    setCustomShelves((prev) =>
      prev.map((s) =>
        s.id === shelfId
          ? { ...s, books: s.books.filter((b) => b.id !== bookId) }
          : s
      )
    );
    try {
      const supabase = createClient();
      await supabase
        .from("shelf_books")
        .delete()
        .eq("shelf_id", shelfId)
        .eq("book_번호", bookId);
    } catch {
      // 로컬 상태 유지
    }
    showToast("서재에서 책을 삭제했습니다.");
  };

  return (
    <main className="mx-auto w-full max-w-6xl space-y-8 px-4 py-8 sm:px-6">
      {/* 대시보드 */}
      <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-col gap-6 sm:flex-row sm:items-center sm:justify-between">
          <div className="flex items-center gap-4">
            <div className="flex h-16 w-16 items-center justify-center overflow-hidden rounded-2xl bg-[#1D6FA3] text-2xl font-bold text-white">
              {avatarUrl ? (
                // eslint-disable-next-line @next/next/no-img-element
                <img
                  src={avatarUrl}
                  alt="프로필 사진"
                  className="h-full w-full object-cover"
                />
              ) : (
                displayName[0]
              )}
            </div>
            <div>
              <h1 className="text-2xl font-bold text-stone-900">
                {displayName} 님
              </h1>
              <p className="mt-1 text-sm text-stone-500">
                {user?.email ?? userId}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-2 gap-3 text-center">
            <div className="rounded-2xl bg-[#FAFAF8] px-5 py-3">
              <p className="text-xs text-stone-500">현재 대여</p>
              <p className="mt-1 text-xl font-extrabold text-[#1E4D3B]">
                {rentals.length}권
              </p>
            </div>
            <div className="rounded-2xl bg-[#FAFAF8] px-5 py-3">
              <div className="flex items-center justify-center gap-1">
                <p className="text-xs text-stone-500">총 대여</p>
                <div className="flex rounded-md bg-stone-200/70 p-0.5 text-[10px] font-bold">
                  {(
                    [
                      { id: "month", label: "월" },
                      { id: "year", label: "년" },
                      { id: "all", label: "전체" },
                    ] as const
                  ).map((p) => (
                    <button
                      key={p.id}
                      type="button"
                      onClick={() => setTotalPeriod(p.id)}
                      className={`rounded px-1.5 py-0.5 ${
                        totalPeriod === p.id
                          ? "bg-white text-[#1D6FA3] shadow-xs"
                          : "text-stone-500"
                      }`}
                    >
                      {p.label}
                    </button>
                  ))}
                </div>
              </div>
              <p className="mt-1 text-xl font-extrabold text-[#1D6FA3]">
                {filteredTotalCount}권
              </p>
            </div>
          </div>
        </div>

        {/* 서브 탭 */}
        <div className="mt-6 flex gap-2 border-t border-stone-100 pt-4">
          <button
            type="button"
            onClick={() => setSubTab("shelves")}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${
              subTab === "shelves"
                ? "bg-[#1E4D3B] text-white"
                : "bg-stone-100 text-stone-700"
            }`}
          >
            테마 서재
          </button>
          <button
            type="button"
            onClick={() => setSubTab("rentals")}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${
              subTab === "rentals"
                ? "bg-[#1E4D3B] text-white"
                : "bg-stone-100 text-stone-700"
            }`}
          >
            대여 관리
          </button>
          <button
            type="button"
            onClick={() => setSubTab("feed")}
            className={`rounded-xl px-4 py-2 text-sm font-bold ${
              subTab === "feed"
                ? "bg-[#1E4D3B] text-white"
                : "bg-stone-100 text-stone-700"
            }`}
          >
            피드 관리
          </button>
        </div>
      </section>

      {notice && (
        <div className="rounded-xl bg-[#1E4D3B]/10 px-4 py-3 text-sm font-semibold text-[#1E4D3B]">
          {notice}
        </div>
      )}

      {subTab === "feed" ? (
        <section className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <h2 className="text-xl font-bold text-stone-900">피드 관리</h2>
            <div className="flex gap-2">
              <button
                type="button"
                onClick={() => setFeedSubTab("bookmarked")}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${
                  feedSubTab === "bookmarked"
                    ? "bg-[#1D6FA3] text-white"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                북마크한 피드
              </button>
              <button
                type="button"
                onClick={() => setFeedSubTab("liked")}
                className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${
                  feedSubTab === "liked"
                    ? "bg-[#D97706] text-white"
                    : "bg-stone-100 text-stone-700"
                }`}
              >
                공감한 피드
              </button>
            </div>
          </div>
          {loadingBookmarks ? (
            <div className="grid gap-4 md:grid-cols-2">
              {Array.from({ length: 2 }).map((_, i) => (
                <div key={i} className="h-48 animate-pulse rounded-2xl bg-stone-200" />
              ))}
            </div>
          ) : (feedSubTab === "bookmarked" ? bookmarkedFeeds : likedFeeds)
              .length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
              <p className="text-lg font-bold text-stone-800">
                {feedSubTab === "bookmarked"
                  ? "북마크한 피드가 없습니다."
                  : "공감한 피드가 없습니다."}
              </p>
              <p className="mt-1 text-sm text-stone-500">
                책숲 피드에서 마음에 드는 문장을{" "}
                {feedSubTab === "bookmarked" ? "북마크" : "공감"}해 보세요.
              </p>
              {onGoFeed && (
                <button
                  type="button"
                  onClick={onGoFeed}
                  className="mt-5 rounded-xl bg-[#1E4D3B] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
                >
                  피드 둘러보기
                </button>
              )}
            </div>
          ) : (
            <div className="grid gap-5 md:grid-cols-2">
              {(feedSubTab === "bookmarked" ? bookmarkedFeeds : likedFeeds).map(
                (item) => (
                <article
                  key={item.bookmarkId}
                  className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
                >
                  <div>
                    <div className="flex items-center justify-between text-xs text-stone-500">
                      <span className="font-semibold text-stone-700">
                        {item.authorLabel}
                      </span>
                      <span>{item.createdAt}</span>
                    </div>
                    <blockquote className="mt-3 rounded-xl bg-[#FAFAF8] p-4 text-base font-semibold leading-relaxed text-stone-900">
                      “{item.quote}”
                    </blockquote>
                    {item.comment && (
                      <p className="mt-2.5 text-sm text-stone-600">
                        {item.comment}
                      </p>
                    )}
                  </div>

                  <div className="mt-4 space-y-3 border-t border-stone-100 pt-4">
                    {item.book && (
                      <button
                        type="button"
                        onClick={() => onSelectBook(item.book!)}
                        className="flex w-full items-center gap-3 rounded-xl bg-stone-50 p-2.5 text-left hover:bg-stone-100"
                      >
                        <div className="w-10 shrink-0">
                          <BookCover
                            title={item.book.parsedTitle.mainTitle}
                            author={item.book.author}
                            coverUrl={item.book.coverUrl}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-stone-900">
                            {item.book.parsedTitle.mainTitle}
                          </p>
                          <p className="truncate text-xs text-stone-500">
                            {item.book.author}
                          </p>
                        </div>
                      </button>
                    )}

                    <div className="flex items-center justify-between gap-2">
                      <button
                        type="button"
                        onClick={() => handleRemoveBookmark(item.bookmarkId)}
                        className="rounded-lg border border-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-600 hover:bg-stone-100"
                      >
                        북마크 해제
                      </button>
                      {item.book && (
                        <button
                          type="button"
                          onClick={() => onMoveWishToCart(item.book!)}
                          className="rounded-lg bg-[#1E4D3B] px-3.5 py-1.5 text-xs font-semibold text-white hover:bg-[#173c2e]"
                        >
                          이 책 대여하기
                        </button>
                      )}
                    </div>
                  </div>
                </article>
              ))}
            </div>
          )}
        </section>
      ) : subTab === "shelves" ? (
        <section className="space-y-6">
          <div className="flex items-center justify-between">
            <h2 className="text-xl font-bold text-stone-900">
              나만의 테마 서재
            </h2>
            <button
              type="button"
              onClick={() => setNewShelfOpen(true)}
              className="rounded-xl bg-[#1E4D3B] px-4 py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
            >
              + 새 테마 서재 만들기
            </button>
          </div>

          {customShelves.length === 0 ? (
            <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center shadow-sm">
              <p className="text-lg font-bold text-stone-800">
                아직 만든 테마 서재가 없습니다.
              </p>
              <p className="mt-1 text-sm text-stone-500">
                우측 상단의 &apos;+ 새 테마 서재 만들기&apos; 버튼을 눌러 나만의
                서재를 만들어 보세요.
              </p>
            </div>
          ) : (
            customShelves.map((shelf) => (
              <div
                key={shelf.id}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h3 className="text-lg font-bold text-stone-900">
                    {shelf.emoji} {shelf.name}{" "}
                    <span className="text-sm font-normal text-stone-500">
                      ({shelf.books.length}권)
                    </span>
                  </h3>
                  <div className="flex items-center gap-2">
                    <button
                      type="button"
                      onClick={() => {
                        setTargetShelfId(shelf.id);
                        setSearchResults([]);
                        setBookSearch("");
                      }}
                      className="rounded-lg bg-[#1E4D3B]/10 px-3 py-1.5 text-xs font-bold text-[#1E4D3B] hover:bg-[#1E4D3B]/15"
                    >
                      + 책 추가
                    </button>
                    <button
                      type="button"
                      onClick={() => handleDeleteShelf(shelf.id)}
                      className="rounded-lg bg-red-50 px-3 py-1.5 text-xs font-bold text-red-600 hover:bg-red-100"
                    >
                      서재 삭제
                    </button>
                  </div>
                </div>

                <div className="mt-4 flex min-h-32 items-end gap-4 overflow-x-auto px-2 pb-2">
                  {shelf.books.length === 0 ? (
                    <p className="pb-4 text-sm text-stone-400">
                      &apos;+ 책 추가&apos; 버튼을 눌러 서재에 책을 담아보세요.
                    </p>
                  ) : (
                    shelf.books.map((book) => (
                      <div key={book.id} className="relative w-24 shrink-0 sm:w-28">
                        <button
                          type="button"
                          onClick={() => onSelectBook(book)}
                          className="w-full text-left"
                        >
                          <BookCover
                            title={book.parsedTitle.mainTitle}
                            author={book.author}
                            coverUrl={book.coverUrl}
                            bgColor={book.coverPalette.bg}
                            accentColor={book.coverPalette.accent}
                            textColor={book.coverPalette.text}
                          />
                        </button>
                        <button
                          type="button"
                          aria-label={`${book.parsedTitle.mainTitle} 삭제`}
                          onClick={() =>
                            handleRemoveBookFromShelf(shelf.id, book.id)
                          }
                          className="absolute -right-1.5 -top-1.5 z-10 flex h-6 w-6 items-center justify-center rounded-full bg-stone-800 text-xs font-bold text-white shadow hover:bg-red-600"
                        >
                          ✕
                        </button>
                      </div>
                    ))
                  )}
                </div>
                <div className="h-3.5 rounded-md bg-gradient-to-b from-[#b47b48] to-[#7c4d25] shadow" />
              </div>
            ))
          )}
        </section>
      ) : (
        <section className="space-y-6">
          {/* 현재 대여 목록 */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-stone-900">
              현재 대여 중인 도서 ({rentals.length})
            </h2>
            {rentals.length === 0 ? (
              <p className="mt-3 text-sm text-stone-500">
                현재 대여 중인 도서가 없습니다.
              </p>
            ) : (
              <div className="mt-4 divide-y divide-stone-100">
                {rentals.map((r) => (
                  <div
                    key={r.book.id}
                    className="flex flex-wrap items-center justify-between gap-3 py-3"
                  >
                    <div>
                      <p className="font-bold text-stone-900">
                        {r.book.parsedTitle.mainTitle}
                      </p>
                      <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-stone-500">
                        <span>
                          대여일: {r.rentedAt} · 반납 예정일: {r.dueAt}
                        </span>
                        {r.extended && (
                          <span className="rounded-full bg-[#1D6FA3]/15 px-2 py-0.5 text-[10px] font-bold text-[#1D6FA3]">
                            연장됨
                          </span>
                        )}
                      </p>
                    </div>
                    <div className="flex flex-wrap items-center gap-2">
                      {(() => {
                        const isOverdue =
                          r.dueAt < new Date().toISOString().slice(0, 10);
                        if (r.extended) {
                          return (
                            <button
                              type="button"
                              disabled
                              aria-label={`${r.book.parsedTitle.mainTitle} 반납 예정일 7일 연장`}
                              className="rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-500"
                            >
                              연장 완료(1/1)
                            </button>
                          );
                        }
                        if (r.status === "delivering") {
                          return (
                            <button
                              type="button"
                              disabled
                              aria-label={`${r.book.parsedTitle.mainTitle} 반납 예정일 7일 연장`}
                              className="rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-400"
                            >
                              배송 완료 후 연장 가능
                            </button>
                          );
                        }
                        if (r.status === "return_requested") {
                          return (
                            <button
                              type="button"
                              disabled
                              aria-label={`${r.book.parsedTitle.mainTitle} 반납 예정일 7일 연장`}
                              className="rounded-lg border border-stone-200 bg-stone-100 px-3 py-1.5 text-xs font-semibold text-stone-400"
                            >
                              {RENTAL_POLICY.extensionDays}일 연장
                            </button>
                          );
                        }
                        if (isOverdue) {
                          return (
                            <button
                              type="button"
                              disabled
                              aria-label={`${r.book.parsedTitle.mainTitle} 반납 예정일 7일 연장`}
                              className="rounded-lg border border-red-200 bg-red-50 px-3 py-1.5 text-xs font-semibold text-red-500"
                            >
                              연장 불가(연체)
                            </button>
                          );
                        }
                        return (
                          <button
                            type="button"
                            aria-label={`${r.book.parsedTitle.mainTitle} 반납 예정일 7일 연장`}
                            onClick={() => setConfirmExtendRecord(r)}
                            className="rounded-lg border border-stone-300 px-3 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                          >
                            {RENTAL_POLICY.extensionDays}일 연장
                          </button>
                        );
                      })()}
                      {r.status === "return_requested" ? (
                        <span className="rounded-lg bg-[#D97706]/15 px-3 py-1.5 text-xs font-bold text-[#D97706]">
                          수거 요청됨
                        </span>
                      ) : r.status === "delivering" ? (
                        <button
                          type="button"
                          disabled
                          title="배송 완료 후 수거 요청 가능"
                          className="rounded-lg bg-stone-200 px-3 py-1.5 text-xs font-semibold text-stone-500"
                        >
                          배송 완료 후 수거 요청 가능
                        </button>
                      ) : (
                        <button
                          type="button"
                          onClick={() => setConfirmReturnBookId(r.book.id)}
                          className="rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173c2e]"
                        >
                          수거 요청
                        </button>
                      )}
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 찜 목록 */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-stone-900">
              찜한 도서 ({wishedBooks.length})
            </h2>
            {wishedBooks.length === 0 ? (
              <p className="mt-3 text-sm text-stone-500">
                찜한 도서가 없습니다. 도서 상세 화면에서 ♥ 찜하기를 눌러보세요.
              </p>
            ) : (
              <div className="mt-3 grid gap-2 sm:grid-cols-2">
                {wishedBooks.map((b) => (
                  <div
                    key={b.id}
                    className="flex items-center justify-between gap-2 rounded-xl border border-stone-100 bg-[#FAFAF8] px-4 py-3 text-sm"
                  >
                    <button
                      type="button"
                      onClick={() => onSelectBook(b)}
                      className="min-w-0 flex-1 text-left hover:text-[#1E4D3B]"
                    >
                      <p className="truncate font-semibold text-stone-900">
                        {b.parsedTitle.mainTitle}
                      </p>
                      <p className="truncate text-xs text-stone-500">
                        {b.author}
                      </p>
                    </button>
                    <button
                      type="button"
                      onClick={() => onMoveWishToCart(b)}
                      className="shrink-0 rounded-lg bg-[#1E4D3B] px-3 py-1.5 text-xs font-semibold text-white hover:bg-[#173c2e]"
                    >
                      장바구니로 옮기기
                    </button>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* 이전 배송 기록 */}
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <h2 className="text-lg font-bold text-stone-900">이전 배송 기록</h2>
            {loadingHistory ? (
              <div className="mt-4 h-28 animate-pulse rounded-xl bg-stone-100" />
            ) : deliveryHistory.length === 0 ? (
              <p className="mt-3 text-sm text-stone-500">
                아직 배송 신청 기록이 없습니다.
              </p>
            ) : (
              <div className="mt-4 space-y-3">
                {deliveryHistory.map((item) => {
                  const statusMap: Record<
                    DeliveryStatus,
                    { label: string; cls: string }
                  > = {
                    delivering: {
                      label: "배송 중",
                      cls: "bg-[#1D6FA3]/15 text-[#1D6FA3]",
                    },
                    renting: {
                      label: "대여 중",
                      cls: "bg-[#1E4D3B]/15 text-[#1E4D3B]",
                    },
                    return_requested: {
                      label: "수거 요청",
                      cls: "bg-[#D97706]/15 text-[#D97706]",
                    },
                    returned: {
                      label: "반납 완료",
                      cls: "bg-stone-100 text-stone-600",
                    },
                  };
                  const badge = statusMap[item.status] ?? statusMap.delivering;
                  const [addrPart, memoPart] = item.address.split(" | 요청: ");

                  return (
                    <div
                      key={item.id}
                      className="rounded-2xl border border-stone-100 bg-[#FAFAF8] p-4"
                    >
                      <div className="flex flex-wrap items-center justify-between gap-2 border-b border-stone-200/70 pb-2.5">
                        <div className="flex flex-wrap items-center gap-2">
                          <span
                            className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${badge.cls}`}
                          >
                            {badge.label}
                          </span>
                          <span className="rounded-full bg-[#1E4D3B]/10 px-2.5 py-0.5 text-xs font-bold text-[#1E4D3B]">
                            {item.paymentStatus === "paid" ? "결제 완료" : item.paymentStatus}
                          </span>
                          <span className="text-xs font-semibold text-stone-600">
                            {item.plan === "monthly_pass"
                              ? "월간 대여 패스"
                              : "단건 대여"}
                            {item.amount !== null &&
                              ` · ${item.amount.toLocaleString()}원`}
                          </span>
                        </div>
                        <div className="text-right text-xs text-stone-500">
                          <span>신청일: {item.rentedAt}</span>
                          {item.orderId && (
                            <span className="ml-2 font-mono text-[11px] text-stone-400">
                              ({item.orderId})
                            </span>
                          )}
                        </div>
                      </div>

                      <div className="mt-3 flex items-center gap-3">
                        <div className="w-11 shrink-0">
                          <BookCover
                            title={item.title}
                            author={item.author}
                          />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-stone-900">
                            {item.title}
                          </p>
                          <p className="text-xs text-stone-500">
                            {item.author} · 1권
                          </p>
                        </div>
                      </div>

                      {addrPart && (
                        <div className="mt-3 space-y-1 text-xs text-stone-600">
                          <p>
                            <span className="font-semibold text-stone-700">
                              배송지:
                            </span>{" "}
                            {addrPart}
                          </p>
                          {memoPart && (
                            <p>
                              <span className="font-semibold text-stone-700">
                                요청사항:
                              </span>{" "}
                              {memoPart}
                            </p>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>

          {/* 지난 대여 기록 삭제됨 */}
        </section>
      )}

      {/* 7일 연장 확인 모달 */}
      {confirmExtendRecord && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="반납 예정일 7일 연장 확인"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmExtendRecord(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-stone-900">
              반납 예정일을 {RENTAL_POLICY.extensionDays}일 연장할까요?
            </h2>
            <p className="mt-2 text-sm text-stone-600">
              연장은 {RENTAL_POLICY.maxExtensions}회만 가능합니다.
            </p>
            <div className="mt-3 rounded-xl bg-[#FAFAF8] p-3 text-center text-sm font-bold text-[#1D6FA3]">
              {confirmExtendRecord.dueAt} →{" "}
              {(() => {
                const d = new Date(confirmExtendRecord.dueAt);
                d.setDate(d.getDate() + RENTAL_POLICY.extensionDays);
                return d.toISOString().slice(0, 10);
              })()}
            </div>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmExtendRecord(null)}
                className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold text-stone-700"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmExtendRecord.book.id;
                  setConfirmExtendRecord(null);
                  onExtendBook(id);
                }}
                className="flex-1 rounded-xl bg-[#1E4D3B] py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
              >
                연장하기
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 수거 요청 확인 모달 */}
      {confirmReturnBookId !== null && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="수거 요청 확인"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setConfirmReturnBookId(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-stone-900">
              수거를 요청할까요?
            </h2>
            <p className="mt-2 text-sm leading-relaxed text-stone-600">
              배송받은 전용 가방에 책을 넣어 문 앞에 놓아 주세요.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setConfirmReturnBookId(null)}
                className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold text-stone-700"
              >
                취소
              </button>
              <button
                type="button"
                onClick={() => {
                  const id = confirmReturnBookId;
                  setConfirmReturnBookId(null);
                  onReturnBook(id);
                }}
                className="flex-1 rounded-xl bg-[#1E4D3B] py-2.5 text-sm font-semibold text-white hover:bg-[#173c2e]"
              >
                수거 요청
              </button>
            </div>
          </div>
        </div>
      )}

      {/* 새 테마 서재 만들기 모달 */}
      {newShelfOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setNewShelfOpen(false)}
        >
          <div
            className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-stone-900">
              새 테마 서재 만들기
            </h2>
            <form onSubmit={handleCreateShelf} className="mt-4 space-y-4">
              <div className="flex gap-2">
                <input
                  type="text"
                  value={newEmoji}
                  onChange={(e) => setNewEmoji(e.target.value)}
                  className="w-16 rounded-xl border border-stone-300 px-3 py-2 text-center text-lg"
                  maxLength={2}
                />
                <input
                  type="text"
                  required
                  value={newName}
                  onChange={(e) => setNewName(e.target.value)}
                  placeholder="서재 이름 (예: 인천 여행 에세이)"
                  className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>
              <button
                type="submit"
                className="w-full rounded-xl bg-[#1E4D3B] py-2.5 text-sm font-semibold text-white"
              >
                서재 만들기
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 서재에 책 추가 모달 */}
      {targetShelfId && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setTargetShelfId(null)}
        >
          <div
            className="max-h-[85vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                서재에 책 추가하기
              </h2>
              <button
                type="button"
                onClick={() => setTargetShelfId(null)}
                className="text-lg font-bold text-stone-500"
              >
                ✕
              </button>
            </div>
            <form onSubmit={handleSearchBooksForShelf} className="mt-4 flex gap-2">
              <input
                type="text"
                value={bookSearch}
                onChange={(e) => setBookSearch(e.target.value)}
                placeholder="추가할 책 제목이나 저자 검색"
                className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
              />
              <button
                type="submit"
                className="rounded-xl bg-[#1E4D3B] px-4 py-2 text-sm font-semibold text-white"
              >
                {searching ? "검색 중..." : "검색"}
              </button>
            </form>
            <div className="mt-4 space-y-2">
              {searchResults.map((b) => (
                <div
                  key={b.id}
                  className="flex items-center justify-between rounded-xl border border-stone-100 bg-[#FAFAF8] px-3.5 py-2.5 text-sm"
                >
                  <div className="min-w-0 flex-1">
                    <p className="truncate font-bold text-stone-900">
                      {b.parsedTitle.mainTitle}
                    </p>
                    <p className="truncate text-xs text-stone-500">
                      {b.author} · {b.category}
                    </p>
                  </div>
                  <button
                    type="button"
                    onClick={() => handleAddBookToShelf(b)}
                    className="ml-2 shrink-0 rounded-lg bg-[#1D6FA3] px-3 py-1.5 text-xs font-semibold text-white"
                  >
                    담기
                  </button>
                </div>
              ))}
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
