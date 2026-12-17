import { create } from "zustand";
import { RENTAL_POLICY } from "@/constants/policy";
import { BookItem } from "@/services/books";
import {
  AddCartItemInput,
  addToCart,
  fetchCartItems,
  removeFromCart,
} from "@/services/cart";

const LOCAL_CART_KEY = "incheon_bookforest_cart";

export interface CartEntry {
  bookKey: string;
  title: string;
  author: string;
  publisher: string;
  coverUrl: string;
  availableCount: number;
  isbn?: string | null;
}

interface CartState {
  items: CartEntry[];
  isOpen: boolean;
  bounceKey: number;
  setOpen: (open: boolean) => void;
  loadLocal: () => void;
  syncOnLogin: (
    userId: string,
    activeRentalCount: number
  ) => Promise<string | null>;
  addItem: (
    book: BookItem,
    options: {
      userId: string | null;
      activeRentalIds: number[];
    }
  ) => Promise<{ ok: boolean; message: string; reason?: "out_of_stock" | "limit" | "duplicate" }>;
  addMany: (
    books: BookItem[],
    options: {
      userId: string | null;
      activeRentalIds: number[];
    }
  ) => Promise<string>;
  removeItem: (bookKey: string, userId: string | null) => Promise<string | null>;
  clearCart: () => void;
}

function readLocalCart(): CartEntry[] {
  if (typeof window === "undefined") return [];
  try {
    const raw = window.localStorage.getItem(LOCAL_CART_KEY);
    return raw ? (JSON.parse(raw) as CartEntry[]) : [];
  } catch {
    return [];
  }
}

function writeLocalCart(items: CartEntry[]) {
  if (typeof window === "undefined") return;
  try {
    window.localStorage.setItem(LOCAL_CART_KEY, JSON.stringify(items));
  } catch {
    // localStorage 접근 불가 시 무시
  }
}

function toCartEntry(book: BookItem): CartEntry {
  return {
    bookKey: String(book.id),
    title: book.parsedTitle.mainTitle,
    author: book.author,
    publisher: book.publisher,
    coverUrl: book.coverUrl ?? "",
    availableCount: book.availableCount,
    isbn: null,
  };
}

export const useCartStore = create<CartState>((set, get) => ({
  items: [],
  isOpen: false,
  bounceKey: 0,

  setOpen: (open) => set({ isOpen: open }),

  loadLocal: () => {
    set({ items: readLocalCart() });
  },

  syncOnLogin: async (userId, activeRentalCount) => {
    const localItems = readLocalCart();
    let dbItems: CartEntry[] = [];
    try {
      const rows = await fetchCartItems(userId);
      dbItems = rows.map((r) => ({
        bookKey: r.book_key,
        title: r.title,
        author: r.author ?? "저자 미상",
        publisher: r.publisher ?? "",
        coverUrl: r.cover_url ?? "",
        availableCount: 1,
        isbn: r.isbn,
      }));
    } catch {
      return null;
    }

    const maxAllowed = Math.max(
      0,
      RENTAL_POLICY.maxRentalsPerUser - activeRentalCount
    );
    const merged = [...dbItems];
    let skippedOverLimit = 0;

    for (const local of localItems) {
      if (merged.some((m) => m.bookKey === local.bookKey)) continue;
      if (merged.length >= maxAllowed) {
        skippedOverLimit++;
        continue;
      }
      try {
        const input: AddCartItemInput = {
          book_key: local.bookKey,
          title: local.title,
          author: local.author,
          publisher: local.publisher,
          cover_url: local.coverUrl,
          isbn: local.isbn,
        };
        await addToCart(userId, input);
        merged.push(local);
      } catch {
        // 중복 등 실패 시 건너뜀
      }
    }

    writeLocalCart([]);
    set({ items: merged });

    if (skippedOverLimit > 0) {
      return `장바구니 최대 가능 권수(${maxAllowed}권)를 초과한 ${skippedOverLimit}권은 제외되었습니다.`;
    }
    return null;
  },

  addItem: async (book, { userId, activeRentalIds }) => {
    const { items } = get();
    const bookKey = String(book.id);

    if (activeRentalIds.includes(book.id)) {
      return {
        ok: false,
        reason: "duplicate",
        message: `"${book.parsedTitle.mainTitle}"은(는) 이미 대여 중인 도서입니다.`,
      };
    }

    if (items.some((i) => i.bookKey === bookKey)) {
      return {
        ok: false,
        reason: "duplicate",
        message: `"${book.parsedTitle.mainTitle}"은(는) 이미 장바구니에 담겨 있습니다.`,
      };
    }

    if (book.availableCount <= 0) {
      return {
        ok: false,
        reason: "out_of_stock",
        message: `"${book.parsedTitle.mainTitle}"은(는) 현재 재고가 없어 예약하기를 이용해 주세요.`,
      };
    }

    const maxAllowed = Math.max(
      0,
      RENTAL_POLICY.maxRentalsPerUser - activeRentalIds.length
    );
    if (items.length >= maxAllowed) {
      return {
        ok: false,
        reason: "limit",
        message: `1회 최대 ${RENTAL_POLICY.maxRentalsPerUser}권까지 대여할 수 있습니다. (현재 대여 중 ${activeRentalIds.length}권)`,
      };
    }

    const prevItems = items;
    const entry = toCartEntry(book);
    const nextItems = [entry, ...prevItems];

    // 낙관적 업데이트
    set((s) => ({ items: nextItems, bounceKey: s.bounceKey + 1 }));

    if (!userId) {
      writeLocalCart(nextItems);
      return {
        ok: true,
        message: `"${book.parsedTitle.mainTitle}"을(를) 장바구니에 담았습니다.`,
      };
    }

    try {
      await addToCart(userId, {
        book_key: entry.bookKey,
        title: entry.title,
        author: entry.author,
        publisher: entry.publisher,
        cover_url: entry.coverUrl,
        isbn: entry.isbn,
      });
      return {
        ok: true,
        message: `"${book.parsedTitle.mainTitle}"을(를) 장바구니에 담았습니다.`,
      };
    } catch (err) {
      // 실패 시 롤백
      set({ items: prevItems });
      return {
        ok: false,
        message:
          err instanceof Error
            ? err.message
            : "장바구니 저장에 실패하여 원래 상태로 되돌렸습니다.",
      };
    }
  },

  addMany: async (books, options) => {
    let added = 0;
    let already = 0;
    let unavailable = 0;

    for (const book of books) {
      const res = await get().addItem(book, options);
      if (res.ok) {
        added++;
      } else if (res.reason === "duplicate") {
        already++;
      } else {
        unavailable++;
      }
    }

    const details: string[] = [];
    if (already > 0) details.push(`${already}권은 이미 담김`);
    if (unavailable > 0) details.push(`${unavailable}권은 대여 불가`);

    if (added === 0 && details.length > 0) {
      return `담을 수 있는 도서가 없습니다 (${details.join(", ")})`;
    }
    return details.length > 0
      ? `${added}권을 담았어요 (${details.join(", ")})`
      : `${added}권을 장바구니에 담았어요`;
  },

  removeItem: async (bookKey, userId) => {
    const prevItems = get().items;
    const nextItems = prevItems.filter((i) => i.bookKey !== bookKey);
    set({ items: nextItems });

    if (!userId) {
      writeLocalCart(nextItems);
      return null;
    }

    try {
      await removeFromCart(userId, bookKey);
      return null;
    } catch {
      set({ items: prevItems });
      return "장바구니 삭제에 실패하여 원래 상태로 되돌렸습니다.";
    }
  },

  clearCart: () => {
    writeLocalCart([]);
    set({ items: [] });
  },
}));
