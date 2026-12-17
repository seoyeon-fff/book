"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { useCartStore } from "@/store/cartStore";
import { RENTAL_POLICY } from "@/constants/policy";
import {
  BOOKS_TABLE,
  BookItem,
  BookRow,
  TEMP_USER_ID,
  classifyReaderGroup,
  fetchBookCategories,
  formatPublisher,
  formatShortAuthor,
  getCoverPalette,
  parseBookTitle,
} from "@/services/books";
import HomeView from "@/components/HomeView";
import AboutView from "@/components/AboutView";
import SearchView from "@/components/SearchView";
import FeedView from "@/components/FeedView";
import MyPageView, { RentalRecord } from "@/components/MyPageView";
import BookModal from "@/components/BookModal";
import CartDrawer from "@/components/CartDrawer";
import CheckoutModal from "@/components/CheckoutModal";
import SiteFooter from "@/components/SiteFooter";

const PENDING_CHECKOUT_KEY = "incheon_bookforest_pending_checkout";

type NavTab = "home" | "about" | "search" | "feed" | "mypage";

const NAV_ITEMS: { id: NavTab; label: string }[] = [
  { id: "home", label: "홈" },
  { id: "about", label: "소개" },
  { id: "search", label: "검색" },
  { id: "feed", label: "피드" },
  { id: "mypage", label: "마이페이지" },
];

export default function BookForestApp() {
  const { user, signInWithGoogle, signOut } = useAuth();
  const currentUserId = user?.id ?? TEMP_USER_ID;
  const {
    items: cartItems,
    bounceKey,
    setOpen: setCartOpen,
    loadLocal,
    syncOnLogin,
    addItem: addCartItem,
    addMany: addManyCartItems,
    removeItem: removeCartItem,
  } = useCartStore();
  const [activeNav, setActiveNav] = useState<NavTab>("home");
  const [allCategories, setAllCategories] = useState<string[]>([]);
  const [selectedBook, setSelectedBook] = useState<BookItem | null>(null);

  const [rentals, setRentals] = useState<RentalRecord[]>([]);
  const [reservations, setReservations] = useState<BookItem[]>([]);
  const [wishedBooks, setWishedBooks] = useState<BookItem[]>([]);
  const [pastRentals, setPastRentals] = useState<BookItem[]>([]);
  const [actionMessage, setActionMessage] = useState<string | null>(null);
  const [largeFont, setLargeFont] = useState(false);
  const [loginModalOpen, setLoginModalOpen] = useState(false);
  const [checkoutOpen, setCheckoutOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const [initialMyPageSub, setInitialMyPageSub] = useState<"shelves" | "rentals" | "feed">("shelves");

  useEffect(() => {
    const params = new URLSearchParams(window.location.search);
    if (params.get("tab") === "mypage") {
      setActiveNav("mypage");
      if (params.get("sub") === "rentals") {
        setInitialMyPageSub("rentals");
      }
      window.history.replaceState({}, "", "/");
    }
  }, []);

  useEffect(() => {
    document.documentElement.style.fontSize = largeFont ? "18px" : "16px";
    return () => {
      document.documentElement.style.fontSize = "";
    };
  }, [largeFont]);

  useEffect(() => {
    fetchBookCategories()
      .then(setAllCategories)
      .catch(() => {});
  }, []);

  // 장바구니 초기화 및 로그인 시 localStorage -> Supabase 병합 + 대기 중인 체크아웃 이어가기
  useEffect(() => {
    if (!user?.id) {
      loadLocal();
      return;
    }
    syncOnLogin(user.id, rentals.length).then((msg) => {
      if (msg) showNotice(msg);
      try {
        if (window.localStorage.getItem(PENDING_CHECKOUT_KEY) === "1") {
          window.localStorage.removeItem(PENDING_CHECKOUT_KEY);
          setCheckoutOpen(true);
        }
      } catch {
        // 무시
      }
    });
  }, [user?.id, rentals.length, loadLocal, syncOnLogin]);

  // 로그인한 계정에 맞춰 대여·찜 목록 불러오기
  useEffect(() => {
    if (!user?.id) {
      setRentals([]);
      setWishedBooks([]);
      return;
    }

    const loadUserData = async () => {
      try {
        const supabase = createClient();
        const [{ data: rentalRows }, { data: wishRows }] = await Promise.all([
          supabase
            .from("rentals")
            .select("id, book_번호, status, rented_at, due_at, returned_at, extension_count")
            .eq("user_id", user.id)
            .is("returned_at", null),
          supabase
            .from("wishlists")
            .select("book_번호")
            .eq("user_id", user.id),
        ]);

        const bookIds = Array.from(
          new Set([
            ...(rentalRows ?? []).map((r) => r.book_번호 as number),
            ...(wishRows ?? []).map((w) => w.book_번호 as number),
          ])
        );

        if (bookIds.length === 0) return;

        const { data: bookRows } = await supabase
          .from(BOOKS_TABLE)
          .select("번호, 서명, 저자, 발행자, 발행연도, 수량, 유형")
          .in("번호", bookIds);

        const bookMap = new Map<number, BookItem>();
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

        if (rentalRows) {
          setRentals(
            rentalRows
              .map((r) => {
                const book = bookMap.get(r.book_번호 as number);
                if (!book) return null;
                return {
                  rentalId: String(r.id),
                  book,
                  rentedAt: String(r.rented_at).slice(0, 10),
                  dueAt: String(r.due_at).slice(0, 10),
                  extended: Number(r.extension_count ?? 0) > 0,
                  status: String(r.status ?? "delivering"),
                };
              })
              .filter((r): r is RentalRecord => r !== null)
          );
        }

        if (wishRows) {
          setWishedBooks(
            wishRows
              .map((w) => bookMap.get(w.book_번호 as number))
              .filter((b): b is BookItem => Boolean(b))
          );
        }
      } catch {
        // DB 조회 실패 시 기존 상태 유지
      }
    };

    loadUserData();
    const onFocus = () => loadUserData();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [user?.id]);

  const showNotice = (msg: string) => {
    setActionMessage(msg);
    setTimeout(() => setActionMessage(null), 3500);
  };

  const handleRentBook = async (book: BookItem) => {
    if (rentals.some((r) => r.book.id === book.id)) {
      showNotice(`"${book.parsedTitle.mainTitle}"은(는) 이미 대여 중입니다.`);
      return;
    }
    if (rentals.length >= RENTAL_POLICY.maxRentalsPerUser) {
      showNotice(
        `1인 최대 대여 권수(${RENTAL_POLICY.maxRentalsPerUser}권)를 초과했습니다.`
      );
      return;
    }
    const today = new Date();
    const due = new Date(today);
    due.setDate(due.getDate() + RENTAL_POLICY.rentalDays);

    const prevRentals = rentals;
    const newRecord: RentalRecord = {
      book,
      rentedAt: today.toISOString().slice(0, 10),
      dueAt: due.toISOString().slice(0, 10),
      extended: false,
    };

    // 낙관적 업데이트
    setRentals([newRecord, ...prevRentals]);
    showNotice(
      `"${book.parsedTitle.mainTitle}" 대여 신청이 완료되었습니다. 집으로 배송해 드립니다! (반납 예정일: ${newRecord.dueAt})`
    );

    try {
      const supabase = createClient();
      const { error } = await supabase.from("rentals").insert({
        user_id: currentUserId,
        book_번호: book.id,
        book_서명: book.parsedTitle.mainTitle,
        due_at: due.toISOString(),
      });
      if (error) throw error;
    } catch {
      // 저장 실패 시 롤백
      setRentals(prevRentals);
      showNotice("대여 저장에 실패하여 원래 상태로 되돌렸습니다.");
    }
  };

  const handleReserveBook = async (book: BookItem) => {
    if (reservations.some((b) => b.id === book.id)) {
      showNotice(`"${book.parsedTitle.mainTitle}"은(는) 이미 예약되어 있습니다.`);
      return;
    }
    const prevReservations = reservations;
    setReservations([book, ...prevReservations]);
    showNotice(`"${book.parsedTitle.mainTitle}" 예약이 완료되었습니다.`);

    try {
      const supabase = createClient();
      const { error } = await supabase.from("reservations").insert({
        user_id: currentUserId,
        book_번호: book.id,
        book_서명: book.parsedTitle.mainTitle,
      });
      if (error) throw error;
    } catch {
      setReservations(prevReservations);
      showNotice("예약 저장에 실패하여 원래 상태로 되돌렸습니다.");
    }
  };

  const requireLogin = () => {
    setLoginModalOpen(true);
    showNotice("로그인 후 이용할 수 있습니다.");
  };

  const handleToggleWish = async (book: BookItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    const exists = wishedBooks.some((b) => b.id === book.id);
    const prevWished = wishedBooks;
    setWishedBooks(
      exists ? prevWished.filter((b) => b.id !== book.id) : [book, ...prevWished]
    );

    try {
      const supabase = createClient();
      if (exists) {
        const { error } = await supabase
          .from("wishlists")
          .delete()
          .eq("user_id", currentUserId)
          .eq("book_번호", book.id);
        if (error) throw error;
      } else {
        const { error } = await supabase.from("wishlists").insert({
          user_id: currentUserId,
          book_번호: book.id,
        });
        if (error) throw error;
      }
    } catch {
      setWishedBooks(prevWished);
      showNotice("찜 상태 저장에 실패하여 원래 상태로 되돌렸습니다.");
    }
  };

  const handleAddToCart = async (book: BookItem) => {
    if (!user) {
      requireLogin();
      return;
    }
    const res = await addCartItem(book, {
      userId: user?.id ?? null,
      activeRentalIds: rentals.map((r) => r.book.id),
    });
    showNotice(res.message);
  };

  const handleAddManyToCart = async (books: BookItem[]) => {
    if (!user) {
      requireLogin();
      return;
    }
    const msg = await addManyCartItems(books, {
      userId: user?.id ?? null,
      activeRentalIds: rentals.map((r) => r.book.id),
    });
    showNotice(msg);
  };

  const handleToggleCart = async (book: BookItem) => {
    const exists = cartItems.some((i) => i.bookKey === String(book.id));
    if (exists) {
      const err = await removeCartItem(String(book.id), user?.id ?? null);
      showNotice(err ?? `"${book.parsedTitle.mainTitle}"을(를) 장바구니에서 뺐습니다.`);
    } else {
      await handleAddToCart(book);
    }
  };

  const handleReturnBook = async (bookId: number) => {
    const target = rentals.find((r) => r.book.id === bookId);
    if (!target || !target.rentalId) {
      showNotice("수거 요청할 대여 정보를 찾을 수 없습니다.");
      return;
    }

    const prevRentals = rentals;
    setRentals((prev) =>
      prev.map((r) =>
        r.book.id === bookId ? { ...r, status: "return_requested" } : r
      )
    );

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("request_rental_return", {
        p_rental_id: target.rentalId,
      });
      if (error || !data?.ok) {
        setRentals(prevRentals);
        showNotice(data?.error ?? error?.message ?? "수거 요청에 실패했습니다.");
        return;
      }
      showNotice(`"${target.book.parsedTitle.mainTitle}" 수거 요청이 접수되었습니다.`);
    } catch {
      setRentals(prevRentals);
      showNotice("수거 요청 중 오류가 발생했습니다.");
    }
  };

  const handleExtendBook = async (bookId: number) => {
    const target = rentals.find((r) => r.book.id === bookId);
    if (!target || !target.rentalId || target.extended) return;

    const prevRentals = rentals;
    const due = new Date(target.dueAt);
    due.setDate(due.getDate() + RENTAL_POLICY.extensionDays);
    const optimisticDue = due.toISOString().slice(0, 10);

    setRentals((prev) =>
      prev.map((r) =>
        r.book.id === bookId ? { ...r, dueAt: optimisticDue, extended: true } : r
      )
    );

    try {
      const supabase = createClient();
      const { data, error } = await supabase.rpc("extend_rental", {
        p_rental_id: target.rentalId,
      });
      if (error || !data?.ok) {
        setRentals(prevRentals);
        showNotice(data?.error ?? error?.message ?? "연장에 실패했습니다.");
        return;
      }
      const finalDue = String(data.due_at ?? optimisticDue).slice(0, 10);
      setRentals((prev) =>
        prev.map((r) =>
          r.book.id === bookId ? { ...r, dueAt: finalDue, extended: true } : r
        )
      );
      showNotice(`반납 예정일이 ${finalDue}로 연장되었어요`);
    } catch {
      setRentals(prevRentals);
      showNotice("연장 처리 중 오류가 발생했습니다.");
    }
  };

  return (
    <div className="flex min-h-screen flex-col overflow-x-hidden bg-[#FAFAF8] pb-16 text-stone-900 md:pb-0">
      {/* 고정 헤더 */}
      <header className="sticky top-0 z-30 border-b border-stone-200 bg-white/95 backdrop-blur">
        <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-4 py-3 sm:px-6">
          <button
            type="button"
            onClick={() => setActiveNav("home")}
            className="flex items-center gap-2.5 text-left"
          >
            <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-[#1E4D3B] text-lg font-bold text-white shadow-sm">
              숲
            </span>
            <div className="min-w-0">
              <span className="block whitespace-nowrap text-sm font-bold tracking-tight text-[#1E4D3B] sm:text-lg">
                인천광역시 책숲
              </span>
              <span className="hidden whitespace-nowrap text-xs text-stone-500 sm:block">
                인천광역시 공공 도서 대여 서비스
              </span>
            </div>
          </button>

          <nav className="hidden items-center gap-6 md:flex" aria-label="주 메뉴">
            {NAV_ITEMS.map((tab) => {
              const isActive = activeNav === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveNav(tab.id)}
                  className={`shrink-0 whitespace-nowrap border-b-2 py-2 text-base font-semibold transition-colors ${
                    isActive
                      ? "border-[#1E4D3B] text-[#1E4D3B]"
                      : "border-transparent text-stone-600 hover:text-stone-900"
                  }`}
                >
                  {tab.label}
                </button>
              );
            })}
          </nav>

          <div className="flex shrink-0 items-center gap-1 sm:gap-2">
            <button
              type="button"
              onClick={() => setLargeFont((prev) => !prev)}
              aria-pressed={largeFont}
              aria-label="글자 크기 키우기"
              className={`shrink-0 whitespace-nowrap rounded-full border px-2 py-1 text-[11px] font-bold transition-colors sm:px-2.5 sm:py-1.5 sm:text-xs ${
                largeFont
                  ? "border-[#1E4D3B] bg-[#1E4D3B] text-white"
                  : "border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              가+
            </button>

            <button
              type="button"
              onClick={() => setActiveNav("mypage")}
              className="flex shrink-0 items-center gap-1 whitespace-nowrap rounded-full bg-[#1E4D3B]/10 px-2 py-1 text-[11px] font-bold text-[#1E4D3B] hover:bg-[#1E4D3B]/15 sm:gap-1.5 sm:px-3 sm:py-1.5 sm:text-sm"
            >
              <span>대여 중</span>
              <span className="rounded-full bg-[#1E4D3B] px-1.5 py-0.5 text-[11px] text-white">
                {rentals.length}권
              </span>
            </button>

            <button
              type="button"
              aria-label="장바구니 열기"
              onClick={() => setCartOpen(true)}
              className="relative flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M3 3h2l.4 2M7 13h10l4-8H5.4M7 13L5.4 5M7 13l-2.293 2.293c-.63.63-.184 1.707.707 1.707H17m0 0a2 2 0 100 4 2 2 0 000-4zm-8 2a2 2 0 11-4 0 2 2 0 014 0z"
                />
              </svg>
              {cartItems.length > 0 && (
                <span
                  key={bounceKey}
                  className="animate-bounce absolute -right-1 -top-1 flex h-5 min-w-5 items-center justify-center rounded-full bg-[#D97706] px-1 text-[11px] font-extrabold text-white shadow"
                >
                  {cartItems.length}
                </span>
              )}
            </button>

            <button
              type="button"
              aria-label="알림"
              onClick={() => showNotice("새로운 반납 및 예약 알림이 없습니다.")}
              className="flex h-9 w-9 items-center justify-center rounded-full border border-stone-200 bg-white text-stone-600 hover:bg-stone-50"
            >
              <svg
                className="h-5 w-5"
                fill="none"
                viewBox="0 0 24 24"
                stroke="currentColor"
                strokeWidth={1.8}
              >
                <path
                  strokeLinecap="round"
                  strokeLinejoin="round"
                  d="M15 17h5l-1.405-1.405A2.032 2.032 0 0118 14.158V11a6.002 6.002 0 00-4-5.659V5a2 2 0 10-4 0v.341C7.67 6.165 6 8.388 6 11v3.159c0 .538-.214 1.055-.595 1.436L4 17h5m6 0v1a3 3 0 11-6 0v-1m6 0H9"
                />
              </svg>
            </button>

            {user ? (
              <div className="group relative">
                <button
                  type="button"
                  onClick={() => setActiveNav("mypage")}
                  aria-label="사용자 프로필"
                  className="flex h-9 w-9 items-center justify-center overflow-hidden rounded-full border border-stone-200 bg-[#1D6FA3] text-sm font-bold text-white shadow-sm"
                >
                  {user.user_metadata?.avatar_url ? (
                    // eslint-disable-next-line @next/next/no-img-element
                    <img
                      src={user.user_metadata.avatar_url as string}
                      alt="프로필 사진"
                      className="h-full w-full object-cover"
                    />
                  ) : (
                    (user.email?.[0] ?? "인").toUpperCase()
                  )}
                </button>

                {/* 호버 시 아래에 Sign out 팝오버 */}
                <div className="invisible absolute right-0 top-full z-40 pt-2 opacity-0 transition-all duration-150 group-hover:visible group-hover:opacity-100">
                  <div className="w-48 rounded-2xl border border-stone-200 bg-white p-3 shadow-lg">
                    <p className="truncate text-xs font-bold text-stone-900">
                      {(user.user_metadata?.full_name as string) ?? "인천시민"}
                    </p>
                    <p className="truncate text-[11px] text-stone-500">
                      {user.email}
                    </p>
                    <button
                      type="button"
                      onClick={async () => {
                        await signOut();
                        useCartStore.setState({ items: [] });
                        showNotice("로그아웃되었습니다.");
                      }}
                      className="mt-2.5 w-full rounded-xl bg-stone-100 px-3 py-2 text-xs font-semibold text-stone-700 hover:bg-stone-200"
                    >
                      Sign out
                    </button>
                  </div>
                </div>
              </div>
            ) : (
              <a
                href="#login"
                onClick={(e) => {
                  e.preventDefault();
                  setLoginModalOpen(true);
                }}
                className="shrink-0 whitespace-nowrap rounded-full border border-[#1E4D3B]/30 px-2.5 py-1 text-[11px] font-semibold text-[#1E4D3B] transition-colors hover:bg-[#1E4D3B]/10 sm:px-3 sm:py-1.5 sm:text-sm"
              >
                로그인
              </a>
            )}
          </div>
        </div>
      </header>

      {actionMessage && (
        <div className="fixed bottom-20 right-5 z-50 max-w-md rounded-xl bg-[#1E4D3B] px-4 py-3 text-sm font-medium text-white shadow-lg md:bottom-5">
          {actionMessage}
        </div>
      )}

      {/* 페이지 뷰: 마이페이지만 로그인 전에는 비워두고, 나머지 페이지는 모두 표시 */}
      <div className="flex-1">
        {activeNav === "home" && (
          <HomeView
            key={`home-${refreshKey}`}
            allCategories={allCategories}
            rentals={rentals}
            onSelectBook={setSelectedBook}
            onAddToCart={handleAddToCart}
            onAddManyToCart={handleAddManyToCart}
            onGoSearch={() => setActiveNav("search")}
            onGoMyPage={() => setActiveNav("mypage")}
          />
        )}
        {activeNav === "about" && <AboutView />}
        {activeNav === "search" && (
          <SearchView
            key={`search-${refreshKey}`}
            allCategories={allCategories}
            onSelectBook={setSelectedBook}
            onAddToCart={handleAddToCart}
          />
        )}
        {activeNav === "feed" && (
          <FeedView
            onSelectBook={setSelectedBook}
            onQuickRent={handleAddToCart}
            onRequireLogin={requireLogin}
          />
        )}
        {activeNav === "mypage" && (
          user ? (
            <MyPageView
              rentals={rentals}
              reservations={reservations}
              wishedBooks={wishedBooks}
              pastRentals={pastRentals}
              initialSubTab={initialMyPageSub}
              onReturnBook={handleReturnBook}
              onExtendBook={handleExtendBook}
              onSelectBook={setSelectedBook}
              onMoveWishToCart={handleAddToCart}
              onGoFeed={() => setActiveNav("feed")}
            />
          ) : (
            <main className="mx-auto w-full max-w-md px-4 py-20 text-center">
              <div className="rounded-3xl border border-stone-200 bg-white p-8 shadow-sm">
                <p className="text-lg font-bold text-stone-900">
                  로그인이 필요한 페이지입니다
                </p>
                <p className="mt-2 text-sm text-stone-500">
                  Google 계정으로 로그인하시면 나만의 서재와 대여·찜 목록을 확인하실 수 있습니다.
                </p>
                <button
                  type="button"
                  onClick={() => setLoginModalOpen(true)}
                  className="mt-5 w-full rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e]"
                >
                  로그인하기
                </button>
              </div>
            </main>
          )
        )}
      </div>

      {/* 도서 상세 모달 */}
      {selectedBook && (
        <BookModal
          book={selectedBook}
          isWished={wishedBooks.some((b) => b.id === selectedBook.id)}
          isInCart={cartItems.some((i) => i.bookKey === String(selectedBook.id))}
          onClose={() => setSelectedBook(null)}
          onSelectBook={setSelectedBook}
          onRent={async (book) => {
            if (!user) {
              requireLogin();
              return;
            }
            await handleAddToCart(book);
            setSelectedBook(null);
            setCartOpen(true);
          }}
          onReserve={handleReserveBook}
          onToggleWish={handleToggleWish}
          onToggleCart={handleToggleCart}
        />
      )}

      {/* 장바구니 슬라이드 드로어 */}
      <CartDrawer
        userId={user?.id ?? null}
        activeRentalCount={rentals.length}
        onBrowseBooks={() => setActiveNav("search")}
        onCheckout={() => {
          setCartOpen(false);
          if (!user) {
            try {
              window.localStorage.setItem(PENDING_CHECKOUT_KEY, "1");
            } catch {
              // 무시
            }
            setLoginModalOpen(true);
            showNotice("대여 신청을 위해 먼저 Google 로그인을 해주세요.");
            return;
          }
          setCheckoutOpen(true);
        }}
        onNotice={showNotice}
      />

      {/* 대여 신청(체크아웃) 모달 */}
      <CheckoutModal
        isOpen={checkoutOpen}
        onClose={() => setCheckoutOpen(false)}
        onSuccess={(rentedCount) => {
          const today = new Date();
          const due = new Date(today);
          due.setDate(due.getDate() + RENTAL_POLICY.rentalDays);
          const newRecords: RentalRecord[] = cartItems.map((item) => ({
            book: {
              id: Number(item.bookKey) || Date.now(),
              mergedIds: [Number(item.bookKey) || 0],
              rawTitle: item.title,
              parsedTitle: {
                tags: [],
                prefixNote: null,
                mainTitle: item.title,
                subtitle: null,
              },
              author: item.author,
              rawAuthor: item.author,
              publisher: item.publisher,
              publishedYear: null,
              totalCount: 1,
              availableCount: 0,
              category: "도서",
              readerGroup: "adult",
              coverUrl: item.coverUrl,
              coverPalette: { bg: "#E6EFEA", accent: "#1E4D3B", text: "#143528" },
            },
            rentedAt: today.toISOString().slice(0, 10),
            dueAt: due.toISOString().slice(0, 10),
            extended: false,
          }));
          setRentals((prev) => [...newRecords, ...prev]);
          setRefreshKey((k) => k + 1);
          showNotice(`대여 신청하신 책 ${rentedCount}권이 집 앞으로 배송 중입니다 🚚`);
        }}
        onNotice={showNotice}
      />

      {/* 로그인 팝업 모달 (Google 로그인 디자인) */}
      {loginModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="로그인"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4 backdrop-blur-xs"
          onClick={() => setLoginModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-stone-200 bg-[#FAFAF8] p-7 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-start justify-between">
              <div className="flex items-center gap-2.5">
                <span className="flex h-10 w-10 items-center justify-center rounded-xl bg-[#1E4D3B] text-lg font-bold text-white shadow-sm">
                  숲
                </span>
                <div>
                  <h2 className="text-lg font-bold text-[#1E4D3B]">
                    인천광역시 책숲
                  </h2>
                  <p className="text-xs text-stone-500">
                    인천광역시 공공 도서 배송 대여 서비스
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setLoginModalOpen(false)}
                aria-label="로그인 창 닫기"
                className="rounded-lg px-2 py-1 text-base font-bold text-stone-400 hover:bg-stone-200/60 hover:text-stone-700"
              >
                ✕
              </button>
            </div>

            <div className="mt-6 space-y-2 text-center">
              <p className="text-base font-bold text-stone-900">
                간편하게 시작하세요
              </p>
              <p className="text-sm text-stone-500">
                Google 계정으로 로그인하면 대여·배송 현황과 나만의 서재를 이용할 수 있습니다.
              </p>
            </div>

            <button
              type="button"
              onClick={async () => {
                try {
                  showNotice("Google 로그인 페이지로 이동합니다...");
                  await signInWithGoogle();
                } catch (err) {
                  setLoginModalOpen(false);
                  showNotice(
                    err instanceof Error
                      ? `Google 로그인 오류: ${err.message}`
                      : "Google 로그인을 시작할 수 없습니다."
                  );
                }
              }}
              className="mt-6 flex w-full items-center justify-center gap-3 rounded-2xl border border-stone-300 bg-white px-4 py-3.5 text-base font-semibold text-stone-800 shadow-sm transition-colors hover:bg-stone-50"
            >
              <svg className="h-5 w-5" viewBox="0 0 24 24" aria-hidden="true">
                <path
                  fill="#4285F4"
                  d="M23.745 12.27c0-.7-.06-1.4-.19-2.07H12v4.51h6.6c-.29 1.52-1.14 2.82-2.4 3.68v3.05h3.88c2.27-2.09 3.665-5.17 3.665-9.17z"
                />
                <path
                  fill="#34A853"
                  d="M12 24c3.24 0 5.95-1.08 7.93-2.91l-3.88-3.05c-1.08.72-2.45 1.16-4.05 1.16-3.12 0-5.77-2.11-6.72-4.96H1.29v3.14C3.26 21.3 7.31 24 12 24z"
                />
                <path
                  fill="#FBBC05"
                  d="M5.28 14.24c-.24-.72-.38-1.49-.38-2.24s.14-1.52.38-2.24V6.62H1.29C.47 8.24 0 10.06 0 12s.47 3.76 1.29 5.38l3.99-3.14z"
                />
                <path
                  fill="#EA4335"
                  d="M12 4.75c1.77 0 3.35.61 4.6 1.8l3.42-3.42C17.95 1.19 15.24 0 12 0 7.31 0 3.26 2.7 1.29 6.62l3.99 3.14c.95-2.85 3.6-4.96 6.72-4.96z"
                />
              </svg>
              Google로 계속하기
            </button>
          </div>
        </div>
      )}

      {/* 푸터 */}
      <SiteFooter />

      {/* 모바일 하단 탭바 */}
      <nav
        className="fixed bottom-0 left-0 right-0 z-30 flex border-t border-stone-200 bg-white/95 backdrop-blur md:hidden"
        aria-label="모바일 하단 메뉴"
      >
        {NAV_ITEMS.map((tab) => {
          const isActive = activeNav === tab.id;
          return (
            <button
              key={tab.id}
              type="button"
              onClick={() => setActiveNav(tab.id)}
              className={`flex flex-1 flex-col items-center justify-center border-t-2 py-2.5 text-xs font-semibold transition-colors ${
                isActive
                  ? "border-[#1E4D3B] text-[#1E4D3B]"
                  : "border-transparent text-stone-500 hover:text-stone-800"
              }`}
            >
              {tab.label}
            </button>
          );
        })}
      </nav>
    </div>
  );
}
