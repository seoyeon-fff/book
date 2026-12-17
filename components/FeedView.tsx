"use client";

import { useCallback, useEffect, useMemo, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import {
  BOOKS_TABLE,
  BookItem,
  BookRow,
  classifyReaderGroup,
  fetchBooks,
  formatPublisher,
  formatShortAuthor,
  getCoverPalette,
  parseBookTitle,
} from "@/services/books";
import BookCover from "@/components/BookCover";

interface FeedPost {
  id: string;
  userId: string;
  book: BookItem | null;
  quote: string;
  comment: string;
  authorLabel: string;
  likes: number;
  liked: boolean;
  bookmarked: boolean;
  createdAt: string;
  isEdited: boolean;
}

interface FeedViewProps {
  onSelectBook: (book: BookItem) => void;
  onQuickRent: (book: BookItem) => void;
  onRequireLogin?: () => void;
}

const MAX_QUOTE_LEN = 300;
const MAX_COMMENT_LEN = 200;

export default function FeedView({
  onSelectBook,
  onQuickRent,
  onRequireLogin,
}: FeedViewProps) {
  const { user } = useAuth();
  const [posts, setPosts] = useState<FeedPost[]>([]);
  const [loading, setLoading] = useState(true);
  const [sortBy, setSortBy] = useState<"latest" | "likes">("latest");
  const [filterMine, setFilterMine] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  // 글쓰기 모달 상태
  const [isModalOpen, setIsModalOpen] = useState(false);
  const [bookSearch, setBookSearch] = useState("");
  const [searchResults, setSearchResults] = useState<BookItem[]>([]);
  const [chosenBook, setChosenBook] = useState<BookItem | null>(null);
  const [quoteInput, setQuoteInput] = useState("");
  const [commentInput, setCommentInput] = useState("");
  const [saving, setSaving] = useState(false);

  // 수정 모달 상태
  const [editingPost, setEditingPost] = useState<FeedPost | null>(null);
  const [editQuote, setEditQuote] = useState("");
  const [editComment, setEditComment] = useState("");
  const [updating, setUpdating] = useState(false);

  // 삭제 확인 모달 상태
  const [deletingPost, setDeletingPost] = useState<FeedPost | null>(null);
  const [deleting, setDeleting] = useState(false);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  // ESC 키로 모달 닫기
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.key !== "Escape") return;
      if (deletingPost) setDeletingPost(null);
      else if (editingPost) setEditingPost(null);
      else if (isModalOpen) setIsModalOpen(false);
    };
    window.addEventListener("keydown", onKey);
    return () => window.removeEventListener("keydown", onKey);
  }, [deletingPost, editingPost, isModalOpen]);

  // 전체 feed_posts + feed_likes + feed_bookmarks 조회
  const loadFeed = useCallback(async () => {
    setLoading(true);
    try {
      const supabase = createClient();
      const { data: rows, error } = await supabase
        .from("feed_posts")
        .select("id, user_id, author_name, book_번호, content, created_at, updated_at")
        .order("created_at", { ascending: false });

      if (error) throw error;

      const postIds = (rows ?? []).map((r) => String(r.id));
      const bookIds = Array.from(
        new Set(
          (rows ?? [])
            .map((r) => r.book_번호 as number | null)
            .filter((id): id is number => id !== null)
        )
      );

      const bookMap = new Map<number, BookItem>();
      if (bookIds.length > 0) {
        const { data: bookRows } = await supabase
          .from(BOOKS_TABLE)
          .select("번호, 서명, 저자, 발행자, 발행연도, 수량, 유형")
          .in("번호", bookIds);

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

      // 공감 수 및 내 공감 여부 조회
      const likeCounts = new Map<string, number>();
      const myLikedIds = new Set<string>();
      if (postIds.length > 0) {
        const { data: likeRows } = await supabase
          .from("feed_likes")
          .select("post_id, user_id")
          .in("post_id", postIds);
        for (const lk of likeRows ?? []) {
          const pid = String(lk.post_id);
          likeCounts.set(pid, (likeCounts.get(pid) ?? 0) + 1);
          if (user?.id && String(lk.user_id) === user.id) {
            myLikedIds.add(pid);
          }
        }
      }

      // 내 북마크 여부 조회
      const bookmarkedIds = new Set<string>();
      if (user?.id) {
        const { data: bmRows } = await supabase
          .from("feed_bookmarks")
          .select("post_id")
          .eq("user_id", user.id);
        for (const bm of bmRows ?? []) {
          bookmarkedIds.add(String(bm.post_id));
        }
      }

      const mapped: FeedPost[] = (rows ?? []).map((r) => {
        const pid = String(r.id);
        const [quotePart, commentPart] = String(r.content ?? "").split("\n— ");
        const authorName = (r.author_name as string | null)?.trim();
        return {
          id: pid,
          userId: String(r.user_id),
          book: r.book_번호 ? bookMap.get(r.book_번호 as number) ?? null : null,
          quote: quotePart ?? "",
          comment: commentPart ?? "",
          authorLabel: authorName || "인천시민 독자가",
          likes: likeCounts.get(pid) ?? 0,
          liked: myLikedIds.has(pid),
          bookmarked: bookmarkedIds.has(pid),
          createdAt: String(r.created_at).slice(0, 10),
          isEdited: Boolean(r.updated_at),
        };
      });

      setPosts(mapped);
    } catch {
      setPosts([]);
    } finally {
      setLoading(false);
    }
  }, [user?.id]);

  useEffect(() => {
    loadFeed();
  }, [loadFeed]);

  const displayedPosts = useMemo(() => {
    let list = posts;
    if (filterMine && user?.id) {
      list = list.filter((p) => p.userId === user.id);
    }
    if (sortBy === "likes") {
      return [...list].sort((a, b) => b.likes - a.likes);
    }
    return list;
  }, [posts, filterMine, sortBy, user?.id]);

  const handleBookSearch = async () => {
    const res = await fetchBooks({
      page: 1,
      pageSize: 6,
      search: bookSearch,
      sort: "popular",
    });
    setSearchResults(res.items);
  };

  const handleSavePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onRequireLogin?.();
      return;
    }
    const cleanQuote = quoteInput.trim();
    const cleanComment = commentInput.trim();
    if (!chosenBook || !cleanQuote) {
      showToast("도서를 선택하고 인상 깊은 구절을 입력해 주세요.");
      return;
    }
    setSaving(true);

    const authorName =
      (user.user_metadata?.full_name as string | undefined) ??
      (user.user_metadata?.name as string | undefined) ??
      user.email?.split("@")[0] ??
      "인천시민 독자가";

    try {
      const supabase = createClient();
      const { error } = await supabase.from("feed_posts").insert({
        user_id: user.id,
        author_name: authorName,
        book_번호: chosenBook.id,
        content: cleanComment ? `${cleanQuote}\n— ${cleanComment}` : cleanQuote,
      });
      if (error) throw error;

      await loadFeed();
      showToast("문장 카드가 전체 피드에 등록되었습니다.");
      setIsModalOpen(false);
      setChosenBook(null);
      setQuoteInput("");
      setCommentInput("");
    } catch (err) {
      showToast(
        err instanceof Error
          ? `저장 실패: ${err.message}`
          : "문장 카드 저장에 실패했습니다."
      );
    } finally {
      setSaving(false);
    }
  };

  const handleUpdatePost = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editingPost || !user) return;
    const cleanQuote = editQuote.trim();
    const cleanComment = editComment.trim();
    if (!cleanQuote) {
      showToast("인용 구절은 비워둘 수 없습니다.");
      return;
    }
    setUpdating(true);

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("feed_posts")
        .update({
          content: cleanComment
            ? `${cleanQuote}\n— ${cleanComment}`
            : cleanQuote,
          updated_at: new Date().toISOString(),
        })
        .eq("id", editingPost.id)
        .eq("user_id", user.id);

      if (error) throw error;

      await loadFeed();
      setEditingPost(null);
      showToast("문장 기록이 수정되었습니다.");
    } catch {
      showToast("수정에 실패했습니다.");
    } finally {
      setUpdating(false);
    }
  };

  const handleConfirmDelete = async () => {
    if (!deletingPost) return;
    setDeleting(true);
    const targetId = deletingPost.id;
    const prev = posts;
    setPosts((p) => p.filter((item) => item.id !== targetId));

    try {
      const supabase = createClient();
      const { error } = await supabase
        .from("feed_posts")
        .delete()
        .eq("id", targetId);
      if (error) throw error;
      setDeletingPost(null);
      showToast("문장 카드를 삭제했습니다.");
    } catch {
      setPosts(prev);
      showToast("삭제에 실패했습니다.");
    } finally {
      setDeleting(false);
    }
  };

  const handleToggleLike = async (post: FeedPost) => {
    if (!user) {
      showToast("공감은 로그인 후 이용할 수 있습니다.");
      onRequireLogin?.();
      return;
    }

    const nextLiked = !post.liked;
    setPosts((prev) =>
      prev.map((p) =>
        p.id === post.id
          ? {
              ...p,
              liked: nextLiked,
              likes: Math.max(0, p.likes + (nextLiked ? 1 : -1)),
            }
          : p
      )
    );

    try {
      const supabase = createClient();
      if (nextLiked) {
        const { error } = await supabase
          .from("feed_likes")
          .insert({ user_id: user.id, post_id: post.id });
        if (error) throw error;
      } else {
        const { error } = await supabase
          .from("feed_likes")
          .delete()
          .eq("user_id", user.id)
          .eq("post_id", post.id);
        if (error) throw error;
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id
            ? {
                ...p,
                liked: !nextLiked,
                likes: Math.max(0, p.likes + (nextLiked ? -1 : 1)),
              }
            : p
        )
      );
      showToast("공감 처리에 실패했습니다.");
    }
  };

  const handleToggleBookmark = async (post: FeedPost) => {
    if (!user) {
      showToast("북마크는 로그인 후 이용할 수 있습니다.");
      onRequireLogin?.();
      return;
    }

    const nextState = !post.bookmarked;
    setPosts((prev) =>
      prev.map((p) => (p.id === post.id ? { ...p, bookmarked: nextState } : p))
    );

    try {
      const supabase = createClient();
      if (nextState) {
        const { error } = await supabase
          .from("feed_bookmarks")
          .insert({ user_id: user.id, post_id: post.id });
        if (error) throw error;
        showToast("피드를 북마크했습니다. 마이페이지에서 모아볼 수 있어요.");
      } else {
        const { error } = await supabase
          .from("feed_bookmarks")
          .delete()
          .eq("user_id", user.id)
          .eq("post_id", post.id);
        if (error) throw error;
        showToast("피드 북마크를 해제했습니다.");
      }
    } catch {
      setPosts((prev) =>
        prev.map((p) =>
          p.id === post.id ? { ...p, bookmarked: !nextState } : p
        )
      );
      showToast("북마크 저장에 실패했습니다.");
    }
  };

  return (
    <main className="mx-auto w-full max-w-5xl space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">책숲 문장 피드</h1>
          <p className="text-sm text-stone-500">
            인천 시민들이 밑줄 그은 오늘의 문장을 만나보세요.
          </p>
        </div>
        <button
          type="button"
          onClick={() => {
            if (!user) {
              showToast("문장 기록은 로그인 후 이용할 수 있습니다.");
              onRequireLogin?.();
              return;
            }
            setIsModalOpen(true);
          }}
          className="rounded-xl bg-[#1E4D3B] px-5 py-3 text-base font-semibold text-white shadow-sm hover:bg-[#173c2e]"
        >
          + 문장 기록하기
        </button>
      </div>

      {/* 정렬 및 필터 */}
      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-stone-200 bg-white px-4 py-3 shadow-sm">
        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setFilterMine(false)}
            className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${
              !filterMine
                ? "bg-[#1E4D3B] text-white"
                : "bg-stone-100 text-stone-700 hover:bg-stone-200"
            }`}
          >
            전체 글
          </button>
          {user && (
            <button
              type="button"
              onClick={() => setFilterMine(true)}
              className={`rounded-lg px-3.5 py-1.5 text-sm font-semibold ${
                filterMine
                  ? "bg-[#1E4D3B] text-white"
                  : "bg-stone-100 text-stone-700 hover:bg-stone-200"
              }`}
            >
              내 기록만 보기
            </button>
          )}
        </div>

        <div className="flex items-center gap-2">
          <button
            type="button"
            onClick={() => setSortBy("latest")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold sm:text-sm ${
              sortBy === "latest"
                ? "bg-[#1D6FA3]/15 text-[#1D6FA3]"
                : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            최신순
          </button>
          <button
            type="button"
            onClick={() => setSortBy("likes")}
            className={`rounded-lg px-3 py-1.5 text-xs font-semibold sm:text-sm ${
              sortBy === "likes"
                ? "bg-[#1D6FA3]/15 text-[#1D6FA3]"
                : "text-stone-600 hover:bg-stone-100"
            }`}
          >
            공감순
          </button>
        </div>
      </div>

      {notice && (
        <div className="rounded-xl bg-[#1E4D3B]/10 px-4 py-3 text-sm font-semibold text-[#1E4D3B]">
          {notice}
        </div>
      )}

      {loading ? (
        <div className="grid gap-4 md:grid-cols-2">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="h-52 animate-pulse rounded-2xl bg-stone-200" />
          ))}
        </div>
      ) : displayedPosts.length === 0 ? (
        <div className="rounded-2xl border border-stone-200 bg-white p-12 text-center">
          <p className="text-lg font-bold text-stone-800">
            {filterMine
              ? "아직 작성한 문장 기록이 없습니다."
              : "아직 등록된 문장 카드가 없습니다."}
          </p>
          <p className="mt-1 text-sm text-stone-500">
            우측 상단의 &apos;+ 문장 기록하기&apos; 버튼을 눌러 첫 번째 문장을 남겨보세요.
          </p>
        </div>
      ) : (
        <div className="grid gap-5 md:grid-cols-2">
          {displayedPosts.map((post) => (
            <article
              key={post.id}
              className="flex flex-col justify-between rounded-2xl border border-stone-200 bg-white p-6 shadow-sm"
            >
              <div>
                <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-stone-500">
                  <span className="font-semibold text-stone-700">
                    {post.authorLabel}
                  </span>
                  <div className="flex items-center gap-2">
                    <span>
                      {post.createdAt}
                      {post.isEdited && (
                        <span className="ml-1 text-stone-400">(수정됨)</span>
                      )}
                    </span>
                    {user?.id === post.userId && (
                      <>
                        <button
                          type="button"
                          onClick={() => {
                            setEditingPost(post);
                            setEditQuote(post.quote);
                            setEditComment(post.comment);
                          }}
                          className="font-semibold text-[#1D6FA3] hover:underline"
                        >
                          수정
                        </button>
                        <button
                          type="button"
                          onClick={() => setDeletingPost(post)}
                          className="font-semibold text-red-500 hover:underline"
                        >
                          삭제
                        </button>
                      </>
                    )}
                  </div>
                </div>

                <blockquote className="mt-4 rounded-xl bg-[#FAFAF8] p-4 text-base font-semibold leading-relaxed text-stone-900">
                  “{post.quote}”
                </blockquote>

                {post.comment && (
                  <p className="mt-3 text-sm text-stone-600">{post.comment}</p>
                )}
              </div>

              <div className="mt-5 space-y-3 border-t border-stone-100 pt-4">
                {post.book && (
                  <button
                    type="button"
                    onClick={() => onSelectBook(post.book!)}
                    className="flex w-full items-center gap-3 rounded-xl bg-stone-50 p-2.5 text-left hover:bg-stone-100"
                  >
                    <div className="w-10 shrink-0">
                      <BookCover
                        title={post.book.parsedTitle.mainTitle}
                        author={post.book.author}
                        coverUrl={post.book.coverUrl}
                      />
                    </div>
                    <div className="min-w-0 flex-1">
                      <p className="truncate text-sm font-bold text-stone-900">
                        {post.book.parsedTitle.mainTitle}
                      </p>
                      <p className="truncate text-xs text-stone-500">
                        {post.book.author} · {post.book.category}
                      </p>
                    </div>
                  </button>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div className="flex gap-2">
                    <button
                      type="button"
                      aria-pressed={post.liked}
                      onClick={() => handleToggleLike(post)}
                      className={`rounded-lg border px-3 py-1.5 text-xs font-semibold transition-colors ${
                        post.liked
                          ? "border-[#D97706] bg-[#D97706]/15 text-[#D97706]"
                          : "border-transparent bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      ♥ 공감 {post.likes}
                    </button>
                    <button
                      type="button"
                      aria-pressed={post.bookmarked}
                      onClick={() => handleToggleBookmark(post)}
                      className={`rounded-lg px-3 py-1.5 text-xs font-semibold transition-colors ${
                        post.bookmarked
                          ? "bg-[#1D6FA3]/15 text-[#1D6FA3]"
                          : "bg-stone-100 text-stone-700 hover:bg-stone-200"
                      }`}
                    >
                      {post.bookmarked ? "북마크됨" : "북마크"}
                    </button>
                  </div>

                  {post.book && (
                    <button
                      type="button"
                      onClick={() => onQuickRent(post.book!)}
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

      {/* 글쓰기 모달 */}
      {isModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="문장 기록하기"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setIsModalOpen(false)}
        >
          <div
            className="max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-stone-900">문장 기록하기</h2>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setIsModalOpen(false)}
                className="text-lg font-bold text-stone-500"
              >
                ✕
              </button>
            </div>

            <form onSubmit={handleSavePost} className="mt-4 space-y-4">
              <div>
                <label className="block text-sm font-semibold text-stone-700">
                  1. 도서 선택
                </label>
                <div className="mt-1.5 flex gap-2">
                  <input
                    type="text"
                    value={bookSearch}
                    onChange={(e) => setBookSearch(e.target.value)}
                    placeholder="책 제목 검색"
                    className="flex-1 rounded-xl border border-stone-300 px-3 py-2 text-sm"
                  />
                  <button
                    type="button"
                    onClick={handleBookSearch}
                    className="rounded-xl bg-[#1D6FA3] px-4 py-2 text-sm font-semibold text-white"
                  >
                    찾기
                  </button>
                </div>
                {searchResults.length > 0 && (
                  <div className="mt-2 max-h-36 space-y-1 overflow-y-auto rounded-xl border border-stone-200 p-2">
                    {searchResults.map((b) => (
                      <button
                        key={b.id}
                        type="button"
                        onClick={() => setChosenBook(b)}
                        className={`block w-full rounded-lg px-2.5 py-1.5 text-left text-xs ${
                          chosenBook?.id === b.id
                            ? "bg-[#1E4D3B] text-white"
                            : "hover:bg-stone-100"
                        }`}
                      >
                        {b.parsedTitle.mainTitle} ({b.author})
                      </button>
                    ))}
                  </div>
                )}
                {chosenBook && (
                  <p className="mt-1.5 text-xs font-bold text-[#1E4D3B]">
                    선택된 책: {chosenBook.parsedTitle.mainTitle}
                  </p>
                )}
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-stone-700">
                    2. 인상 깊은 구절
                  </label>
                  <span className="text-xs text-stone-400">
                    {quoteInput.length} / {MAX_QUOTE_LEN}
                  </span>
                </div>
                <textarea
                  required
                  maxLength={MAX_QUOTE_LEN}
                  rows={3}
                  value={quoteInput}
                  onChange={(e) => setQuoteInput(e.target.value)}
                  placeholder="책에서 발견한 문장을 적어주세요."
                  className="mt-1.5 w-full rounded-xl border border-stone-300 p-3 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-stone-700">
                    3. 나의 코멘트
                  </label>
                  <span className="text-xs text-stone-400">
                    {commentInput.length} / {MAX_COMMENT_LEN}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={MAX_COMMENT_LEN}
                  value={commentInput}
                  onChange={(e) => setCommentInput(e.target.value)}
                  placeholder="짧은 감상을 남겨보세요."
                  className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <button
                type="submit"
                disabled={saving || !chosenBook || !quoteInput.trim()}
                className="w-full rounded-xl bg-[#1E4D3B] py-3 text-base font-semibold text-white disabled:opacity-50"
              >
                {saving ? "저장 중..." : "피드에 올리기"}
              </button>
            </form>
          </div>
        </div>
      )}

      {/* 수정 모달 */}
      {editingPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="문장 기록 수정"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setEditingPost(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-xl font-bold text-stone-900">문장 기록 수정</h2>
              <button
                type="button"
                aria-label="수정 창 닫기"
                onClick={() => setEditingPost(null)}
                className="text-lg font-bold text-stone-500"
              >
                ✕
              </button>
            </div>

            {editingPost.book && (
              <p className="mt-2 text-xs font-semibold text-[#1E4D3B]">
                도서: {editingPost.book.parsedTitle.mainTitle} ({editingPost.book.author})
              </p>
            )}

            <form onSubmit={handleUpdatePost} className="mt-4 space-y-4">
              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-stone-700">
                    인상 깊은 구절
                  </label>
                  <span className="text-xs text-stone-400">
                    {editQuote.length} / {MAX_QUOTE_LEN}
                  </span>
                </div>
                <textarea
                  required
                  maxLength={MAX_QUOTE_LEN}
                  rows={3}
                  value={editQuote}
                  onChange={(e) => setEditQuote(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 p-3 text-sm"
                />
              </div>

              <div>
                <div className="flex items-center justify-between">
                  <label className="block text-sm font-semibold text-stone-700">
                    나의 코멘트
                  </label>
                  <span className="text-xs text-stone-400">
                    {editComment.length} / {MAX_COMMENT_LEN}
                  </span>
                </div>
                <input
                  type="text"
                  maxLength={MAX_COMMENT_LEN}
                  value={editComment}
                  onChange={(e) => setEditComment(e.target.value)}
                  className="mt-1.5 w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
              </div>

              <div className="flex gap-2">
                <button
                  type="button"
                  onClick={() => setEditingPost(null)}
                  className="rounded-xl border border-stone-300 px-5 py-3 text-sm font-semibold text-stone-700"
                >
                  취소
                </button>
                <button
                  type="submit"
                  disabled={updating || !editQuote.trim()}
                  className="flex-1 rounded-xl bg-[#1E4D3B] py-3 text-base font-semibold text-white disabled:opacity-50"
                >
                  {updating ? "저장 중..." : "저장하기"}
                </button>
              </div>
            </form>
          </div>
        </div>
      )}

      {/* 삭제 확인 모달 */}
      {deletingPost && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="문장 기록 삭제 확인"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setDeletingPost(null)}
        >
          <div
            className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <h2 className="text-lg font-bold text-stone-900">
              정말 이 문장 기록을 삭제할까요?
            </h2>
            <p className="mt-2 text-sm text-stone-500">
              삭제 후에는 되돌릴 수 없습니다.
            </p>
            <div className="mt-5 flex gap-2">
              <button
                type="button"
                onClick={() => setDeletingPost(null)}
                className="flex-1 rounded-xl border border-stone-300 py-2.5 text-sm font-semibold text-stone-700"
              >
                취소
              </button>
              <button
                type="button"
                disabled={deleting}
                onClick={handleConfirmDelete}
                className="flex-1 rounded-xl bg-red-600 py-2.5 text-sm font-semibold text-white hover:bg-red-700 disabled:opacity-50"
              >
                {deleting ? "삭제 중..." : "삭제하기"}
              </button>
            </div>
          </div>
        </div>
      )}
    </main>
  );
}
