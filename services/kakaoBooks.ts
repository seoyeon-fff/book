export interface KakaoBookDocument {
  title: string;
  contents: string;
  url: string;
  isbn: string;
  datetime: string;
  authors: string[];
  publisher: string;
  translators: string[];
  price: number;
  sale_price: number;
  thumbnail: string;
  status: string;
}

export interface KakaoBookItem {
  title: string;
  authors: string[];
  publisher: string;
  contents: string;
  isbn: string;
  coverUrl: string;
  publishedYear: number | null;
}

export const INITIAL_CURATION_KEYWORDS = [
  "달러구트 꿈 백화점",
  "불편한 편의점",
  "물고기는 존재하지 않는다",
  "작별하지 않는다",
  "모순",
  "구의 증명",
  "아몬드",
  "긴긴밤",
  "메리골드 마음 세탁소",
  "어서 오세요, 휴남동 서점입니다",
  "사피엔스",
  "도둑맞은 집중력",
  "세이노의 가르침",
  "트렌드 코리아 2026",
  "역행자",
  "원씽",
  "타이탄의 도구들",
  "나는 메트로폴리탄 미술관의 경비원입니다",
] as const;

/**
 * 카카오 책 검색 API의 120x174 썸네일 URL에서 고화질 원본 표지 URL을 추출합니다.
 */
export function getHighResBookCover(thumbnailUrl: string): string {
  const trimmed = (thumbnailUrl ?? "").trim();
  if (!trimmed) return "";

  // 카카오 CDN 리사이즈 파라미터만 고화질로 변경해 빠른 CDN 캐시를 그대로 활용합니다.
  if (trimmed.includes("R120x174")) {
    return trimmed.replace(/R120x174/g, "R300x0");
  }

  return trimmed;
}

function getKakaoApiKey(): string {
  return (process.env.NEXT_PUBLIC_KAKAO_REST_API_KEY ?? "").trim();
}

export async function searchKakaoBooks(
  query: string,
  size = 10
): Promise<KakaoBookItem[]> {
  const apiKey = getKakaoApiKey();
  const trimmed = query.trim();
  if (!apiKey || !trimmed) return [];

  const url = `https://dapi.kakao.com/v3/search/book?query=${encodeURIComponent(
    trimmed
  )}&size=${size}`;

  const res = await fetch(url, {
    headers: {
      Authorization: `KakaoAK ${apiKey}`,
    },
  });

  if (!res.ok) {
    throw new Error(`카카오 책 검색 API 오류 (${res.status})`);
  }

  const json = (await res.json()) as { documents?: KakaoBookDocument[] };
  return (json.documents ?? []).map((doc) => {
    const yearMatch = doc.datetime?.match(/^(\d{4})/);
    return {
      title: doc.title,
      authors: doc.authors,
      publisher: doc.publisher,
      contents: doc.contents,
      isbn: doc.isbn,
      coverUrl: getHighResBookCover(doc.thumbnail),
      publishedYear: yearMatch ? Number(yearMatch[1]) : null,
    };
  });
}

const coverCache = new Map<string, string>();
const inFlightCovers = new Map<string, Promise<string>>();
const LOCAL_COVER_CACHE_KEY = "incheon_bookforest_cover_cache_v1";

function readCoverFromStorage(key: string): string | null {
  if (typeof window === "undefined") return null;
  try {
    const raw = window.localStorage.getItem(LOCAL_COVER_CACHE_KEY);
    if (!raw) return null;
    const map = JSON.parse(raw) as Record<string, string>;
    return typeof map[key] === "string" ? map[key] : null;
  } catch {
    return null;
  }
}

function writeCoverToStorage(key: string, url: string) {
  if (typeof window === "undefined" || !url) return;
  try {
    const raw = window.localStorage.getItem(LOCAL_COVER_CACHE_KEY);
    const map = raw ? (JSON.parse(raw) as Record<string, string>) : {};
    map[key] = url;
    window.localStorage.setItem(LOCAL_COVER_CACHE_KEY, JSON.stringify(map));
  } catch {
    // 저장 용량 초과 등 무시
  }
}

export function getCachedBookCover(title: string): string {
  const key = title.trim();
  if (!key) return "";
  if (coverCache.has(key)) return coverCache.get(key) ?? "";
  const stored = readCoverFromStorage(key);
  if (stored !== null) {
    coverCache.set(key, stored);
    return stored;
  }
  return "";
}

/**
 * 도서 제목으로 카카오 책 검색 API를 호출해 고화질 표지 URL을 가져옵니다 (메모리 + localStorage + 중복 요청 방지 캐시).
 */
export async function fetchBookCoverByTitle(title: string): Promise<string> {
  const key = title.trim();
  if (!key) return "";
  if (coverCache.has(key)) return coverCache.get(key) ?? "";

  const stored = readCoverFromStorage(key);
  if (stored !== null) {
    coverCache.set(key, stored);
    return stored;
  }

  const existingPromise = inFlightCovers.get(key);
  if (existingPromise) return existingPromise;

  const promise = (async () => {
    try {
      const items = await searchKakaoBooks(key, 1);
      const url = items[0]?.coverUrl ?? "";
      coverCache.set(key, url);
      if (url) writeCoverToStorage(key, url);
      return url;
    } catch {
      return "";
    } finally {
      inFlightCovers.delete(key);
    }
  })();

  inFlightCovers.set(key, promise);
  return promise;
}

/**
 * 초기 큐레이션 키워드 목록으로 실제 책 표지 데이터를 불러옵니다.
 */
export async function fetchInitialKakaoCurations(): Promise<KakaoBookItem[]> {
  const apiKey = getKakaoApiKey();
  if (!apiKey) return [];

  const results = await Promise.allSettled(
    INITIAL_CURATION_KEYWORDS.map((kw) => searchKakaoBooks(kw, 1))
  );

  const books: KakaoBookItem[] = [];
  for (const r of results) {
    if (r.status === "fulfilled" && r.value[0]) {
      books.push(r.value[0]);
    }
  }
  return books;
}
