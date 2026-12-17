"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminShell from "@/components/AdminShell";

interface RentalItem {
  id: string;
  order_id: string | null;
  user_id: string;
  borrowerName: string;
  borrowerEmail: string;
  book_서명: string;
  status: string;
  rented_at: string;
  due_at: string;
  return_requested_at: string | null;
  extension_count?: number;
}

const STATUS_LABELS: Record<string, string> = {
  delivering: "배송 중",
  renting: "대여 중",
  return_requested: "수거 요청",
  returned: "반납 완료",
};

const NEXT_STATUS: Record<string, { next: string; label: string } | null> = {
  delivering: { next: "renting", label: "대여 중으로 변경" },
  renting: { next: "return_requested", label: "수거 요청으로 변경" },
  return_requested: { next: "returned", label: "반납 완료 처리" },
  returned: null,
};

export default function AdminRentalsPage() {
  const [tab, setTab] = useState<string>("delivering");
  const [rentals, setRentals] = useState<RentalItem[]>([]);
  const [selectedIds, setSelectedIds] = useState<string[]>([]);
  const [confirmBulkOpen, setConfirmBulkOpen] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadRentals = useCallback(async () => {
    const res = await fetch(`/api/admin/data?type=rentals&tab=${tab}`);
    const data = (await res.json()) as { rentals?: RentalItem[] };
    setRentals(data.rentals ?? []);
    setSelectedIds([]);
  }, [tab]);

  useEffect(() => {
    loadRentals();
  }, [loadRentals]);

  const handleBulkAdvance = async () => {
    const nextInfo = NEXT_STATUS[tab];
    if (!nextInfo || selectedIds.length === 0) return;

    for (const id of selectedIds) {
      await fetch("/api/admin/data", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({
          action: "update_rental_status",
          id,
          status: nextInfo.next,
        }),
      });
    }
    showToast(`${selectedIds.length}건의 상태를 변경했습니다.`);
    await loadRentals();
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-stone-900">배송·수거 관리</h1>
          {NEXT_STATUS[tab] && selectedIds.length > 0 && (
            <button
              type="button"
              onClick={() => {
                if (tab === "return_requested") setConfirmBulkOpen(true);
                else handleBulkAdvance();
              }}
              className="rounded-xl bg-[#1E4D3B] px-4 py-2 text-sm font-bold text-white"
            >
              선택 {selectedIds.length}건 → {NEXT_STATUS[tab]?.label}
            </button>
          )}
        </div>

        <div className="flex flex-wrap gap-2">
          {[
            { id: "delivering", label: "배송 중" },
            { id: "renting", label: "대여 중" },
            { id: "return_requested", label: "수거 요청" },
            { id: "returned", label: "반납 완료" },
            { id: "overdue", label: "연체 의심" },
          ].map((t) => (
            <button
              key={t.id}
              type="button"
              onClick={() => setTab(t.id)}
              className={`rounded-xl px-4 py-2 text-sm font-bold ${
                tab === t.id
                  ? "bg-[#1D6FA3] text-white"
                  : "border border-stone-200 bg-white text-stone-700"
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
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">대여자</th>
                <th className="px-4 py-3">도서명</th>
                <th className="px-4 py-3">주문번호</th>
                <th className="px-4 py-3">신청일</th>
                <th className="px-4 py-3">반납 예정일</th>
                {tab === "return_requested" && (
                  <th className="px-4 py-3">수거 요청 일시</th>
                )}
                <th className="px-4 py-3">상태</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {rentals.map((r) => (
                <tr key={r.id}>
                  <td className="px-4 py-3">
                    <p className="font-semibold text-stone-900">{r.borrowerName}</p>
                    <p className="text-[11px] text-stone-500">{r.borrowerEmail}</p>
                  </td>
                  <td className="px-4 py-3 font-semibold">{r.book_서명}</td>
                  <td className="px-4 py-3 font-mono text-xs text-stone-500">
                    {r.order_id ?? "-"}
                  </td>
                  <td className="px-4 py-3">{r.rented_at.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <span>{r.due_at.slice(0, 10)}</span>
                    {(r.extension_count ?? 0) > 0 && (
                      <span className="ml-1.5 rounded-full bg-[#1D6FA3]/15 px-2 py-0.5 text-[10px] font-bold text-[#1D6FA3]">
                        연장됨
                      </span>
                    )}
                  </td>
                  {tab === "return_requested" && (
                    <td className="px-4 py-3 text-xs text-stone-500">
                      {r.return_requested_at
                        ? r.return_requested_at.slice(0, 16).replace("T", " ")
                        : "-"}
                    </td>
                  )}
                  <td className="px-4 py-3 font-bold text-[#1E4D3B]">
                    {STATUS_LABELS[r.status] ?? r.status}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        {confirmBulkOpen && (
          <div
            role="dialog"
            aria-modal="true"
            aria-label="반납 완료 처리 확인"
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setConfirmBulkOpen(false)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-lg font-bold text-stone-900">
                선택한 {selectedIds.length}건을 반납 완료 처리할까요?
              </h2>
              <p className="mt-2 text-sm text-stone-500">
                반납 완료 처리 시 대여 가능 재고가 즉시 복원됩니다.
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setConfirmBulkOpen(false)}
                  className="flex-1 rounded-xl border border-stone-300 py-2 text-sm font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setConfirmBulkOpen(false);
                    handleBulkAdvance();
                  }}
                  className="flex-1 rounded-xl bg-[#1E4D3B] py-2 text-sm font-semibold text-white"
                >
                  반납 완료 처리
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
