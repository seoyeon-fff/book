"use client";

import { useCallback, useEffect, useState } from "react";
import Link from "next/link";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";
import { BOOKS_TABLE, fetchActiveRentalCounts } from "@/services/books";

type AdminTab = "orders" | "rentals" | "inventory" | "feeds" | "users";

interface AdminOrderRow {
  id: string;
  order_id: string;
  user_id: string;
  plan: string;
  amount: number;
  status: string;
  address: string;
  created_at: string;
}

interface AdminRentalRow {
  id: string;
  order_id: string | null;
  user_id: string;
  book_번호: number;
  book_서명: string;
  status: string;
  rented_at: string;
  due_at: string;
}

interface AdminBookRow {
  번호: number;
  서명: string | null;
  저자: string | null;
  유형: string | null;
  수량: number | null;
  activeCount: number;
}

interface AdminFeedRow {
  id: string;
  author_name: string | null;
  content: string;
  created_at: string;
}

interface AdminUserRow {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  created_at: string;
}

export default function AdminClient() {
  const { user, loading: authLoading } = useAuth();
  const [isAdmin, setIsAdmin] = useState<boolean | null>(null);
  const [activeTab, setActiveTab] = useState<AdminTab>("orders");
  const [notice, setNotice] = useState<string | null>(null);

  const [orders, setOrders] = useState<AdminOrderRow[]>([]);
  const [rentals, setRentals] = useState<AdminRentalRow[]>([]);
  const [books, setBooks] = useState<AdminBookRow[]>([]);
  const [feeds, setFeeds] = useState<AdminFeedRow[]>([]);
  const [users, setUsers] = useState<AdminUserRow[]>([]);
  const [loadingData, setLoadingData] = useState(false);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  useEffect(() => {
    if (authLoading) return;
    if (!user) {
      setIsAdmin(false);
      return;
    }
    const supabase = createClient();
    supabase.rpc("is_admin").then(({ data, error }) => {
      setIsAdmin(!error && Boolean(data));
    });
  }, [user, authLoading]);

  const loadTabData = useCallback(async () => {
    if (!isAdmin) return;
    setLoadingData(true);
    try {
      const supabase = createClient();
      if (activeTab === "orders") {
        const { data } = await supabase
          .from("orders")
          .select("id, order_id, user_id, plan, amount, status, address, created_at")
          .order("created_at", { ascending: false })
          .limit(50);
        setOrders((data ?? []) as AdminOrderRow[]);
      } else if (activeTab === "rentals") {
        const { data } = await supabase
          .from("rentals")
          .select("id, order_id, user_id, book_번호, book_서명, status, rented_at, due_at")
          .order("rented_at", { ascending: false })
          .limit(50);
        setRentals((data ?? []) as AdminRentalRow[]);
      } else if (activeTab === "inventory") {
        const [{ data: bookRows }, activeMap] = await Promise.all([
          supabase
            .from(BOOKS_TABLE)
            .select("번호, 서명, 저자, 유형, 수량")
            .order("번호", { ascending: true })
            .limit(50),
          fetchActiveRentalCounts(),
        ]);
        setBooks(
          (bookRows ?? []).map((b) => ({
            번호: Number(b.번호),
            서명: b.서명 as string | null,
            저자: b.저자 as string | null,
            유형: b.유형 as string | null,
            수량: b.수량 as number | null,
            activeCount: activeMap.get(Number(b.번호)) ?? 0,
          }))
        );
      } else if (activeTab === "feeds") {
        const { data } = await supabase
          .from("feed_posts")
          .select("id, author_name, content, created_at")
          .order("created_at", { ascending: false })
          .limit(50);
        setFeeds((data ?? []) as AdminFeedRow[]);
      } else if (activeTab === "users") {
        const { data } = await supabase
          .from("users")
          .select("id, email, full_name, role, created_at")
          .order("created_at", { ascending: false })
          .limit(50);
        setUsers((data ?? []) as AdminUserRow[]);
      }
    } finally {
      setLoadingData(false);
    }
  }, [isAdmin, activeTab]);

  useEffect(() => {
    loadTabData();
  }, [loadTabData]);

  const handleUpdateRentalStatus = async (rentalId: string, status: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("admin_update_rental_status", {
      p_rental_id: rentalId,
      p_status: status,
    });
    if (error || !data?.ok) {
      showToast(data?.error ?? error?.message ?? "상태 변경에 실패했습니다.");
      return;
    }
    setRentals((prev) =>
      prev.map((r) => (r.id === rentalId ? { ...r, status } : r))
    );
    showToast("배송·수거 상태가 변경되었습니다.");
  };

  const handleDeleteFeed = async (postId: string) => {
    const supabase = createClient();
    const { data, error } = await supabase.rpc("admin_delete_feed_post", {
      p_post_id: postId,
    });
    if (error || !data?.ok) {
      showToast(data?.error ?? error?.message ?? "피드 삭제에 실패했습니다.");
      return;
    }
    setFeeds((prev) => prev.filter((f) => f.id !== postId));
    showToast("피드 게시글을 삭제했습니다.");
  };

  if (authLoading || isAdmin === null) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] text-stone-600">
        관리자 권한을 확인하는 중입니다...
      </div>
    );
  }

  if (!user || !isAdmin) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] p-4">
        <div className="w-full max-w-md rounded-3xl border border-stone-200 bg-white p-8 text-center shadow-sm">
          <h1 className="text-xl font-bold text-stone-900">
            접근 권한이 없습니다
          </h1>
          <p className="mt-2 text-sm text-stone-500">
            운영자(admin) 권한이 부여된 계정으로 로그인해야 이용할 수 있습니다.
          </p>
          <Link
            href="/"
            className="mt-6 inline-block rounded-xl bg-[#1E4D3B] px-6 py-3 text-sm font-bold text-white"
          >
            홈으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-7xl items-center justify-between px-4 py-4 sm:px-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E4D3B] text-sm font-bold text-white">
              숲
            </span>
            <div>
              <h1 className="text-lg font-bold text-[#1E4D3B]">
                인천광역시 책숲 관리자
              </h1>
              <p className="text-xs text-stone-500">{user.email}</p>
            </div>
          </div>
          <Link
            href="/"
            className="rounded-xl border border-stone-300 bg-white px-4 py-2 text-sm font-semibold text-stone-700 hover:bg-stone-50"
          >
            서비스로 돌아가기
          </Link>
        </div>
      </header>

      <main className="mx-auto max-w-7xl space-y-6 px-4 py-8 sm:px-6">
        <div className="flex flex-wrap gap-2">
          {(
            [
              { id: "orders", label: "주문·결제" },
              { id: "rentals", label: "배송·수거 상태" },
              { id: "inventory", label: "도서 재고" },
              { id: "feeds", label: "피드 관리" },
              { id: "users", label: "회원 목록" },
            ] as { id: AdminTab; label: string }[]
          ).map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setActiveTab(t.id)}
              className={`rounded-xl px-4 py-2.5 text-sm font-bold ${
                activeTab === t.id
                  ? "bg-[#1E4D3B] text-white"
                  : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
              }`}
            >
              {t.label}
            </button>
          ))}
        </div>

        {notice && (
          <div className="rounded-xl bg-[#1E4D3B]/10 px-4 py-3 text-sm font-semibold text-[#1E4D3B]">
            {notice}
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          {loadingData ? (
            <div className="p-8 text-center text-sm text-stone-500">
              데이터를 불러오는 중...
            </div>
          ) : activeTab === "orders" ? (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">주문번호</th>
                  <th className="px-4 py-3">이용 방식</th>
                  <th className="px-4 py-3">금액</th>
                  <th className="px-4 py-3">결제 상태</th>
                  <th className="px-4 py-3">배송지</th>
                  <th className="px-4 py-3">신청일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {orders.map((o) => (
                  <tr key={o.id}>
                    <td className="px-4 py-3 font-mono text-xs">{o.order_id}</td>
                    <td className="px-4 py-3">
                      {o.plan === "monthly_pass" ? "월간 패스" : "단건 대여"}
                    </td>
                    <td className="px-4 py-3 font-bold">
                      {o.amount.toLocaleString()}원
                    </td>
                    <td className="px-4 py-3 font-semibold text-[#1E4D3B]">
                      {o.status}
                    </td>
                    <td className="max-w-xs truncate px-4 py-3 text-stone-600">
                      {o.address}
                    </td>
                    <td className="px-4 py-3 text-stone-500">
                      {o.created_at.slice(0, 10)}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === "rentals" ? (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">도서명</th>
                  <th className="px-4 py-3">주문번호</th>
                  <th className="px-4 py-3">신청일</th>
                  <th className="px-4 py-3">반납 예정일</th>
                  <th className="px-4 py-3">배송·수거 상태</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {rentals.map((r) => (
                  <tr key={r.id}>
                    <td className="px-4 py-3 font-semibold">{r.book_서명}</td>
                    <td className="px-4 py-3 font-mono text-xs text-stone-500">
                      {r.order_id ?? "-"}
                    </td>
                    <td className="px-4 py-3">{r.rented_at.slice(0, 10)}</td>
                    <td className="px-4 py-3">{r.due_at.slice(0, 10)}</td>
                    <td className="px-4 py-3">
                      <select
                        value={r.status}
                        onChange={(e) =>
                          handleUpdateRentalStatus(r.id, e.target.value)
                        }
                        className="rounded-lg border border-stone-300 bg-white px-2.5 py-1.5 text-xs font-semibold"
                      >
                        <option value="delivering">배송 중 (delivering)</option>
                        <option value="renting">대여 중 (renting)</option>
                        <option value="return_requested">
                          수거 요청 (return_requested)
                        </option>
                        <option value="returned">반납 완료 (returned)</option>
                      </select>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : activeTab === "inventory" ? (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">번호</th>
                  <th className="px-4 py-3">서명</th>
                  <th className="px-4 py-3">유형</th>
                  <th className="px-4 py-3">보유 수량</th>
                  <th className="px-4 py-3">대여 중</th>
                  <th className="px-4 py-3">대여 가능</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {books.map((b) => {
                  const total = Math.max(0, b.수량 ?? 0);
                  const avail = Math.max(0, total - b.activeCount);
                  return (
                    <tr key={b.번호}>
                      <td className="px-4 py-3 font-mono">{b.번호}</td>
                      <td className="px-4 py-3 font-semibold">{b.서명}</td>
                      <td className="px-4 py-3">{b.유형}</td>
                      <td className="px-4 py-3">{total}권</td>
                      <td className="px-4 py-3 text-[#D97706]">{b.activeCount}권</td>
                      <td className="px-4 py-3 font-bold text-[#1E4D3B]">
                        {avail}권
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          ) : activeTab === "feeds" ? (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">작성자</th>
                  <th className="px-4 py-3">내용</th>
                  <th className="px-4 py-3">작성일</th>
                  <th className="px-4 py-3">관리</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {feeds.map((f) => (
                  <tr key={f.id}>
                    <td className="px-4 py-3 font-semibold">
                      {f.author_name ?? "인천시민 독자가"}
                    </td>
                    <td className="max-w-md truncate px-4 py-3">{f.content}</td>
                    <td className="px-4 py-3">{f.created_at.slice(0, 10)}</td>
                    <td className="px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleDeleteFeed(f.id)}
                        className="rounded-lg bg-red-50 px-3 py-1 text-xs font-bold text-red-600 hover:bg-red-100"
                      >
                        삭제
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          ) : (
            <table className="w-full text-left text-xs sm:text-sm">
              <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                <tr>
                  <th className="px-4 py-3">이메일</th>
                  <th className="px-4 py-3">이름</th>
                  <th className="px-4 py-3">권한</th>
                  <th className="px-4 py-3">가입일</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-stone-100">
                {users.map((u) => (
                  <tr key={u.id}>
                    <td className="px-4 py-3">{u.email}</td>
                    <td className="px-4 py-3 font-semibold">
                      {u.full_name ?? "-"}
                    </td>
                    <td className="px-4 py-3">
                      <span
                        className={`rounded-full px-2 py-0.5 text-xs font-bold ${
                          u.role === "admin"
                            ? "bg-[#1E4D3B]/15 text-[#1E4D3B]"
                            : "bg-stone-100 text-stone-600"
                        }`}
                      >
                        {u.role}
                      </span>
                    </td>
                    <td className="px-4 py-3">{u.created_at.slice(0, 10)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          )}
        </div>
      </main>
    </div>
  );
}
