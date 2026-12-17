"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import { BOOKS_TABLE, fetchActiveRentalCounts } from "@/services/books";
import AdminShell from "@/components/AdminShell";

interface AdminBookItem {
  번호: number;
  서명: string;
  유형: string;
  수량: number;
  activeCount: number;
  availableCount: number;
}

export default function AdminBooksPage() {
  const [books, setBooks] = useState<AdminBookItem[]>([]);
  const [search, setSearch] = useState("");
  const [onlyZero, setOnlyZero] = useState(false);
  const [sortByRentals, setSortByRentals] = useState(false);

  const loadBooks = useCallback(async () => {
    const supabase = createClient();
    let query = supabase
      .from(BOOKS_TABLE)
      .select("번호, 서명, 유형, 수량")
      .order("번호", { ascending: true })
      .range(0, 99);

    if (search.trim()) {
      query = query.ilike("서명", `%${search.trim()}%`);
    }

    const [{ data }, activeMap] = await Promise.all([
      query,
      fetchActiveRentalCounts(),
    ]);

    let mapped: AdminBookItem[] = (data ?? []).map((row) => {
      const id = Number(row.번호);
      const total = Math.max(0, Number(row.수량 ?? 0));
      const active = activeMap.get(id) ?? 0;
      return {
        번호: id,
        서명: String(row.서명 ?? ""),
        유형: String(row.유형 ?? "기타"),
        수량: total,
        activeCount: active,
        availableCount: Math.max(0, total - active),
      };
    });

    if (onlyZero) {
      mapped = mapped.filter((b) => b.availableCount === 0);
    }
    if (sortByRentals) {
      mapped.sort((a, b) => b.activeCount - a.activeCount);
    }
    setBooks(mapped);
  }, [search, onlyZero, sortByRentals]);

  useEffect(() => {
    loadBooks();
  }, [loadBooks]);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-stone-900">도서·재고 현황</h1>
          <div className="flex flex-wrap items-center gap-2">
            <input
              type="search"
              value={search}
              onChange={(e) => setSearch(e.target.value)}
              placeholder="도서명 검색"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
            <button
              type="button"
              onClick={() => setOnlyZero((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                onlyZero
                  ? "border-[#D97706] bg-[#D97706]/10 text-[#D97706]"
                  : "border-stone-200 bg-white text-stone-700"
              }`}
            >
              재고 0인 도서만
            </button>
            <button
              type="button"
              onClick={() => setSortByRentals((v) => !v)}
              className={`rounded-xl border px-3 py-2 text-xs font-bold ${
                sortByRentals
                  ? "border-[#1E4D3B] bg-[#1E4D3B]/10 text-[#1E4D3B]"
                  : "border-stone-200 bg-white text-stone-700"
              }`}
            >
              대여 많은 순
            </button>
          </div>
        </div>

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">번호</th>
                <th className="px-4 py-3">서명</th>
                <th className="px-4 py-3">유형</th>
                <th className="px-4 py-3">보유 수량</th>
                <th className="px-4 py-3">미반납 대여</th>
                <th className="px-4 py-3">대여 가능</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {books.map((b) => (
                <tr key={b.번호}>
                  <td className="px-4 py-3 font-mono">{b.번호}</td>
                  <td className="px-4 py-3 font-semibold">{b.서명}</td>
                  <td className="px-4 py-3">{b.유형}</td>
                  <td className="px-4 py-3">{b.수량}권</td>
                  <td className="px-4 py-3 text-[#D97706]">{b.activeCount}권</td>
                  <td className="px-4 py-3 font-bold text-[#1E4D3B]">
                    {b.availableCount}권
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </div>
    </AdminShell>
  );
}
