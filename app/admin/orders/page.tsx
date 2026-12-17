"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminShell from "@/components/AdminShell";

interface OrderRow {
  id: string;
  order_id: string;
  user_id: string;
  plan: string;
  amount: number;
  status: string;
  payment_key: string | null;
  address: string;
  items: { book_key: string; title: string; author: string }[];
  created_at: string;
}

export default function AdminOrdersPage() {
  const [orders, setOrders] = useState<OrderRow[]>([]);
  const [statusFilter, setStatusFilter] = useState("all");
  const [searchOrderId, setSearchOrderId] = useState("");
  const [selectedOrder, setSelectedOrder] = useState<OrderRow | null>(null);
  const [cancelTarget, setCancelTarget] = useState<OrderRow | null>(null);
  const [cancelReason, setCancelReason] = useState("");
  const [notice, setNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadOrders = useCallback(async () => {
    const params = new URLSearchParams({
      type: "orders",
      status: statusFilter,
      search: searchOrderId,
    });
    const res = await fetch(`/api/admin/data?${params.toString()}`);
    const data = (await res.json()) as { orders?: OrderRow[] };
    setOrders(data.orders ?? []);
  }, [statusFilter, searchOrderId]);

  useEffect(() => {
    loadOrders();
  }, [loadOrders]);

  const handleCancelOrder = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget || !cancelReason.trim()) return;
    const res = await fetch("/api/admin/payments/cancel", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        orderId: cancelTarget.order_id,
        paymentKey: cancelTarget.payment_key,
        cancelReason,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      showToast(data.error ?? "결제 취소에 실패했습니다.");
      return;
    }
    setCancelTarget(null);
    setCancelReason("");
    setSelectedOrder(null);
    await loadOrders();
    showToast("결제 취소 및 대여 정리가 완료되었습니다.");
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <div className="flex flex-wrap items-center justify-between gap-4">
          <h1 className="text-2xl font-bold text-stone-900">주문·결제 관리</h1>
          <div className="flex flex-wrap gap-2">
            <select
              value={statusFilter}
              onChange={(e) => setStatusFilter(e.target.value)}
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            >
              <option value="all">전체 상태</option>
              <option value="paid">결제 완료 (paid)</option>
              <option value="pending">결제 대기 (pending)</option>
              <option value="verifying">확인 중 (verifying)</option>
              <option value="cancelled">취소됨 (cancelled)</option>
            </select>
            <input
              type="search"
              value={searchOrderId}
              onChange={(e) => setSearchOrderId(e.target.value)}
              placeholder="주문번호 검색"
              className="rounded-xl border border-stone-300 bg-white px-3 py-2 text-sm"
            />
          </div>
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
                <th className="px-4 py-3">주문번호</th>
                <th className="px-4 py-3">신청 일시</th>
                <th className="px-4 py-3">권수</th>
                <th className="px-4 py-3">이용 방식</th>
                <th className="px-4 py-3">금액</th>
                <th className="px-4 py-3">결제 상태</th>
                <th className="px-4 py-3">관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {orders.map((o) => (
                <tr key={o.id} className="hover:bg-stone-50">
                  <td className="px-4 py-3 font-mono text-xs">{o.order_id}</td>
                  <td className="px-4 py-3">{o.created_at.slice(0, 10)}</td>
                  <td className="px-4 py-3">{o.items?.length ?? 0}권</td>
                  <td className="px-4 py-3">
                    {o.plan === "monthly_pass" ? "월간 패스" : "단건 대여"}
                  </td>
                  <td className="px-4 py-3 font-bold">
                    {o.amount.toLocaleString()}원
                  </td>
                  <td className="px-4 py-3 font-semibold text-[#1E4D3B]">
                    {o.status}
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() => setSelectedOrder(o)}
                      className="rounded-lg bg-stone-100 px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-200"
                    >
                      상세
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* 주문 상세 패널 */}
        {selectedOrder && (
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <div className="flex items-center justify-between border-b border-stone-100 pb-3">
              <h2 className="text-lg font-bold text-stone-900">
                주문 상세 ({selectedOrder.order_id})
              </h2>
              <button
                type="button"
                onClick={() => setSelectedOrder(null)}
                className="text-sm font-bold text-stone-500"
              >
                닫기 ✕
              </button>
            </div>
            <div className="mt-4 space-y-3 text-sm">
              <p>
                <strong>배송지:</strong> {selectedOrder.address}
              </p>
              <p>
                <strong>결제 식별값:</strong>{" "}
                <span className="font-mono text-xs">
                  {selectedOrder.payment_key ?? "-"}
                </span>
              </p>
              <div>
                <strong>도서 목록:</strong>
                <ul className="mt-1 list-disc pl-5 text-stone-600">
                  {(selectedOrder.items ?? []).map((it) => (
                    <li key={it.book_key}>
                      {it.title} ({it.author})
                    </li>
                  ))}
                </ul>
              </div>
              {selectedOrder.status !== "cancelled" && (
                <button
                  type="button"
                  onClick={() => setCancelTarget(selectedOrder)}
                  className="mt-2 rounded-xl bg-red-600 px-4 py-2 text-xs font-bold text-white hover:bg-red-700"
                >
                  결제 취소
                </button>
              )}
            </div>
          </div>
        )}

        {/* 결제 취소 확인 모달 */}
        {cancelTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setCancelTarget(null)}
          >
            <div
              className="w-full max-w-md rounded-2xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h3 className="text-lg font-bold text-stone-900">
                테스트 결제 취소
              </h3>
              <form onSubmit={handleCancelOrder} className="mt-4 space-y-4">
                <input
                  type="text"
                  required
                  value={cancelReason}
                  onChange={(e) => setCancelReason(e.target.value)}
                  placeholder="취소 사유를 입력하세요"
                  className="w-full rounded-xl border border-stone-300 px-3 py-2 text-sm"
                />
                <div className="flex gap-2">
                  <button
                    type="button"
                    onClick={() => setCancelTarget(null)}
                    className="flex-1 rounded-xl border border-stone-300 py-2 text-sm font-semibold"
                  >
                    닫기
                  </button>
                  <button
                    type="submit"
                    className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-semibold text-white"
                  >
                    취소 확정
                  </button>
                </div>
              </form>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
