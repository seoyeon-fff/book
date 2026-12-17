import { createClient } from "@/lib/supabase/client";

export const BOOKS_TABLE = "book1" as const;

// 추후 Supabase Auth 연동 시 auth.getUser()의 user.id로 대체
export const TEMP_USER_ID = "incheon-citizen-demo";

export type ReaderGroupId = "all" | "kids" | "teen" | "adult" | "foreign";

export type SortOption = "popular" | "newest" | "title";

export interface BookRow {
  번호: number;
  서명: string | null;
  저자: string | null;
  발행자: string | null;
  발행연도: number | null;
  수량: number | null;
  유형: string | null;
}

export interface ParsedTitle {
  tags: string[];
  prefixNote: string | null;
  mainTitle: string;
  subtitle: string | null;
}

export interface BookItem {
  id: number;
  mergedIds: number[];
  rawTitle: string;
  parsedTitle: ParsedTitle;
  author: string;
  rawAuthor: string;
  publisher: string;
  publishedYear: number | null;
  totalCount: number;
  availableCount: number;
  category: string;
  readerGroup: Exclude<ReaderGroupId, "all">;
  coverUrl?: string;
  coverPalette: {
    bg: string;
    accent: string;
    text: string;
  };
}

export interface BookQueryParams {
  page?: number;
  pageSize?: number;
  search?: string;
  readerGroup?: ReaderGroupId;
  category?: string | null;
  onlyNew?: boolean;
  onlyAvailable?: boolean;
  yearFrom?: number | null;
  yearTo?: number | null;
  sort?: SortOption;
  allCategories?: string[];
}

export interface BookQueryResult {
  items: BookItem[];
  totalCount: number;
  page: number;
  pageSize: number;
}

export const READER_GROUPS: {
  id: ReaderGroupId;
  label: string;
  description: string;
}[] = [
  { id: "all", label: "전체", description: "인천광역시 책숲 모든 도서" },
  { id: "kids", label: "유아·어린이", description: "유아(0~7세), 어린이(초등), 초등참고서" },
  { id: "teen", label: "청소년", description: "청소년 추천 및 교양 도서" },
  { id: "adult", label: "성인", description: "일반 교양·문학·실용 도서" },
  { id: "foreign", label: "원서", description: "서양도서 및 일본도서" },
];

export function classifyReaderGroup(category: string | null): Exclude<ReaderGroupId, "all"> {
  const value = (category ?? "").trim();
  if (
    value.includes("유아") ||
    value.includes("어린이") ||
    value.includes("초등")
  ) {
    return "kids";
  }
  if (value.includes("청소년")) {
    return "teen";
  }
  if (
    value.includes("서양") ||
    value.includes("일본") ||
    value.includes("원서")
  ) {
    return "foreign";
  }
  return "adult";
}

export function parseBookTitle(raw: string | null): ParsedTitle {
  let text = (raw ?? "제목 없음").trim();

  // [점자도서], [책놀터] 등 대괄호 태그 추출
  const tags: string[] = [];
  text = text.replace(/\[([^\]]+)\]/g, (_, tag: string) => {
    const cleaned = tag.trim();
    if (cleaned) tags.push(cleaned);
    return "";
  }).trim();

  // 앞의 괄호 수식어 추출 예: (큰글자책) 제목
  let prefixNote: string | null = null;
  const prefixMatch = text.match(/^\(([^)]+)\)\s*(.+)$/);
  if (prefixMatch) {
    prefixNote = prefixMatch[1].trim();
    text = prefixMatch[2].trim();
  }

  // " : " 뒤 부제 분리
  let mainTitle = text;
  let subtitle: string | null = null;
  const colonIdx = text.indexOf(" : ");
  if (colonIdx !== -1) {
    mainTitle = text.slice(0, colonIdx).trim();
    subtitle = text.slice(colonIdx + 3).trim() || null;
  }

  return { tags, prefixNote, mainTitle: mainTitle || "제목 없음", subtitle };
}

export function formatShortAuthor(raw: string | null): string {
  const text = (raw ?? "").trim();
  if (!text) return "저자 미상";
  const first = text.split(/[;,/]/)[0]?.trim() ?? "";
  return first || "저자 미상";
}

export function formatPublisher(raw: string | null): string {
  let text = (raw ?? "").trim();
  if (!text) return "발행처 미상";
  // "서울:", "파주 :" 같은 지역 접두어 제거
  text = text.replace(/^[가-힣A-Za-z\s]{1,10}:\s*/, "");
  // 끝의 콜론 제거
  text = text.replace(/[:\s]+$/, "");
  return text || "발행처 미상";
}

function hashString(str: string): number {
  let hash = 0;
  for (let i = 0; i < str.length; i++) {
    hash = (hash << 5) - hash + str.charCodeAt(i);
    hash |= 0;
  }
  return Math.abs(hash);
}

const COVER_PALETTES: Record<
  Exclude<ReaderGroupId, "all">,
  { bg: string; accent: string; text: string }[]
> = {
  kids: [
    { bg: "#FEF3C7", accent: "#D97706", text: "#78350F" },
    { bg: "#FFEDD5", accent: "#EA580C", text: "#7C2D12" },
    { bg: "#FEF9C3", accent: "#CA8A04", text: "#713F12" },
  ],
  teen: [
    { bg: "#DBEAFE", accent: "#1D6FA3", text: "#1E3A8A" },
    { bg: "#E0F2FE", accent: "#0284C7", text: "#0C4A6E" },
    { bg: "#CCFBF1", accent: "#0D9488", text: "#134E4A" },
  ],
  adult: [
    { bg: "#E6EFEA", accent: "#1E4D3B", text: "#143528" },
    { bg: "#F0EDE6", accent: "#57534E", text: "#292524" },
    { bg: "#ECFDF5", accent: "#047857", text: "#064E3B" },
  ],
  foreign: [
    { bg: "#E0E7FF", accent: "#1D6FA3", text: "#1E1B4B" },
    { bg: "#F1F5F9", accent: "#334155", text: "#0F172A" },
    { bg: "#E2E8F0", accent: "#1E4D3B", text: "#1E293B" },
  ],
};

export function getCoverPalette(
  title: string,
  group: Exclude<ReaderGroupId, "all">
) {
  const list = COVER_PALETTES[group];
  const idx = hashString(title) % list.length;
  return list[idx];
}

export async function fetchActiveRentalCounts(): Promise<Map<number, number>> {
  const map = new Map<number, number>();
  try {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("get_active_rental_counts");
    if (error || !data) return map;
    for (const row of data as { book_번호: number; active_count: number }[]) {
      map.set(Number(row.book_번호), Number(row.active_count) || 0);
    }
  } catch {
    // RPC 미생성 시 0권으로 폴백
  }
  return map;
}

function mergeDuplicateBooks(
  rows: BookRow[],
  activeCounts: Map<number, number>
): BookItem[] {
  const map = new Map<string, BookItem>();

  for (const row of rows) {
    const parsedTitle = parseBookTitle(row.서명);
    const author = formatShortAuthor(row.저자);
    const key = `${parsedTitle.mainTitle}::${author}`;
    const qty = Math.max(0, row.수량 ?? 0);
    const active = activeCounts.get(row.번호) ?? 0;
    const category = (row.유형 ?? "기타").trim() || "기타";
    const readerGroup = classifyReaderGroup(category);

    const existing = map.get(key);
    if (existing) {
      existing.mergedIds.push(row.번호);
      existing.totalCount += qty;
      existing.availableCount = Math.max(
        0,
        existing.availableCount + qty - active
      );
      existing.id = Math.min(existing.id, row.번호);
    } else {
      map.set(key, {
        id: row.번호,
        mergedIds: [row.번호],
        rawTitle: row.서명 ?? "",
        parsedTitle,
        author,
        rawAuthor: row.저자 ?? "",
        publisher: formatPublisher(row.발행자),
        publishedYear: row.발행연도,
        totalCount: qty,
        availableCount: Math.max(0, qty - active),
        category,
        readerGroup,
        coverPalette: getCoverPalette(parsedTitle.mainTitle, readerGroup),
      });
    }
  }

  return Array.from(map.values());
}

/**
 * Supabase에서 실제 존재하는 유형 목록을 조회합니다.
 */
export async function fetchBookCategories(): Promise<string[]> {
  const supabase = createClient();
  const { data, error } = await supabase
    .from(BOOKS_TABLE)
    .select("유형");

  if (error) {
    throw new Error(error.message);
  }

  const set = new Set<string>();
  for (const row of data ?? []) {
    const val = (row.유형 ?? "").trim();
    if (val) set.add(val);
  }
  return Array.from(set).sort((a, b) => a.localeCompare(b, "ko"));
}

/**
 * Supabase에서 도서 목록을 페이지 단위(range)로 조회합니다.
 * 검색(ilike), 필터(eq/in), 정렬(order)을 Supabase 쿼리에서 처리합니다.
 */
export async function fetchBooks(
  params: BookQueryParams = {}
): Promise<BookQueryResult> {
  const {
    page = 1,
    pageSize = 24,
    search = "",
    readerGroup = "all",
    category = null,
    onlyNew = false,
    onlyAvailable = false,
    yearFrom = null,
    yearTo = null,
    sort = "popular",
    allCategories = [],
  } = params;

  const supabase = createClient();
  let query = supabase
    .from(BOOKS_TABLE)
    .select("번호, 서명, 저자, 발행자, 발행연도, 수량, 유형", { count: "exact" });

  const trimmedSearch = search.trim();
  const isChosung = /^[ㄱ-ㅎ\s]+$/.test(trimmedSearch);

  // 일반 검색 (ilike) — 초성 전용 검색은 아래에서 클라이언트 필터링
  if (trimmedSearch && !isChosung) {
    query = query.or(
      `서명.ilike.%${trimmedSearch}%,저자.ilike.%${trimmedSearch}%,발행자.ilike.%${trimmedSearch}%`
    );
  }

  // 세부 유형 필터 (eq) 또는 독자 그룹 필터 (in)
  if (category) {
    query = query.eq("유형", category);
  } else if (readerGroup !== "all" && allCategories.length > 0) {
    const matchingCategories = allCategories.filter(
      (cat) => classifyReaderGroup(cat) === readerGroup
    );
    if (matchingCategories.length > 0) {
      query = query.in("유형", matchingCategories);
    }
  }

  // 신간 필터 (최근 2년 기준)
  if (onlyNew) {
    const currentYear = new Date().getFullYear();
    query = query.gte("발행연도", currentYear - 2);
  }

  if (yearFrom !== null) {
    query = query.gte("발행연도", yearFrom);
  }
  if (yearTo !== null) {
    query = query.lte("발행연도", yearTo);
  }
  if (onlyAvailable) {
    query = query.gt("수량", 0);
  }

  // 정렬 (order)
  if (sort === "newest") {
    query = query.order("발행연도", { ascending: false, nullsFirst: false });
  } else if (sort === "title") {
    query = query.order("서명", { ascending: true });
  } else {
    query = query.order("번호", { ascending: true });
  }

  const needsClientSortOrFilter =
    (trimmedSearch && isChosung) || sort === "title";

  const [activeCounts, queryResult] = await Promise.all([
    fetchActiveRentalCounts(),
    needsClientSortOrFilter
      ? query.range(0, 999)
      : query.range((page - 1) * pageSize, (page - 1) * pageSize + pageSize - 1),
  ]);

  const { data, error, count } = queryResult;
  if (error) {
    throw new Error(error.message);
  }

  if (needsClientSortOrFilter) {
    let merged = mergeDuplicateBooks(
      (data ?? []) as BookRow[],
      activeCounts
    );
    if (trimmedSearch && isChosung) {
      merged = merged.filter(
        (b) =>
          matchesChosung(b.parsedTitle.mainTitle, trimmedSearch) ||
          matchesChosung(b.author, trimmedSearch) ||
          matchesChosung(b.publisher, trimmedSearch)
      );
    }
    if (sort === "title") {
      merged.sort((a, b) =>
        a.parsedTitle.mainTitle.localeCompare(b.parsedTitle.mainTitle, "ko")
      );
    }
    const from = (page - 1) * pageSize;
    return {
      items: merged.slice(from, from + pageSize),
      totalCount: merged.length,
      page,
      pageSize,
    };
  }

  const items = mergeDuplicateBooks((data ?? []) as BookRow[], activeCounts);

  return {
    items,
    totalCount: count ?? items.length,
    page,
    pageSize,
  };
}

const CHOSUNG_LIST = [
  "ㄱ", "ㄲ", "ㄴ", "ㄷ", "ㄸ", "ㄹ", "ㅁ", "ㅂ", "ㅃ",
  "ㅅ", "ㅆ", "ㅇ", "ㅈ", "ㅉ", "ㅊ", "ㅋ", "ㅌ", "ㅍ", "ㅎ",
];

function extractChosung(text: string): string {
  let result = "";
  for (const ch of text) {
    const code = ch.charCodeAt(0);
    if (code >= 0xac00 && code <= 0xd7a3) {
      const idx = Math.floor((code - 0xac00) / 588);
      result += CHOSUNG_LIST[idx] ?? ch;
    } else {
      result += ch;
    }
  }
  return result;
}

function matchesChosung(target: string, chosungQuery: string): boolean {
  const cleanQuery = chosungQuery.replace(/\s+/g, "");
  const cleanTarget = extractChosung(target).replace(/\s+/g, "");
  return cleanTarget.includes(cleanQuery);
}

export interface CategoryStat {
  category: string;
  count: number;
}

export async function fetchBookStats(): Promise<{
  totalBooks: number;
  categories: CategoryStat[];
}> {
  const supabase = createClient();
  const { data, error } = await supabase.from(BOOKS_TABLE).select("유형");
  if (error) throw new Error(error.message);

  const counts = new Map<string, number>();
  for (const row of data ?? []) {
    const cat = (row.유형 ?? "기타").trim() || "기타";
    counts.set(cat, (counts.get(cat) ?? 0) + 1);
  }

  const categories = Array.from(counts.entries())
    .map(([category, count]) => ({ category, count }))
    .sort((a, b) => b.count - a.count);

  return {
    totalBooks: data?.length ?? 0,
    categories,
  };
}
