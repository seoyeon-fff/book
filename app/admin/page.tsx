"use client";

import { useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminShell from "@/components/AdminShell";

interface DashboardStats {
  todayOrders: number;
  monthOrders: number;
  paidSum: number;
  verifyingOrders: number;
  delivering: number;
  renting: number;
  returnRequested: number;
  overdue: number;
}

interface AuditLogRow {
  id: string;
  action: string;
  target_type: string;
  target_id: string;
  created_at: string;
}

export default function AdminDashboardPage() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [logs, setLogs] = useState<AuditLogRow[]>([]);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    fetch("/api/admin/data?type=dashboard")
      .then((res) => res.json())
      .then((data: { stats?: DashboardStats; logs?: AuditLogRow[] }) => {
        if (data.stats) setStats(data.stats);
        setLogs(data.logs ?? []);
      })
      .finally(() => setLoading(false));
  }, []);

  return (
    <AdminShell>
      <div className="space-y-6">
        <div>
          <h1 className="text-2xl font-bold text-stone-900">관리자 대시보드</h1>
          <p className="text-sm text-stone-500">
            인천광역시 책숲 실시간 주문·배송·재고 현황
          </p>
        </div>

        {loading ? (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="h-28 animate-pulse rounded-2xl bg-stone-200" />
            ))}
          </div>
        ) : (
          <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
            {[
              { label: "오늘 주문", value: `${stats?.todayOrders ?? 0}건`, color: "text-[#1E4D3B]" },
              { label: "이번 달 주문", value: `${stats?.monthOrders ?? 0}건`, color: "text-[#1E4D3B]" },
              { label: "결제 승인 합계 (테스트)", value: `${(stats?.paidSum ?? 0).toLocaleString()}원`, color: "text-[#1D6FA3]" },
              { label: "결제 확인 중", value: `${stats?.verifyingOrders ?? 0}건`, color: "text-[#D97706]" },
              { label: "배송 중", value: `${stats?.delivering ?? 0}건`, color: "text-[#1D6FA3]" },
              { label: "대여 중", value: `${stats?.renting ?? 0}건`, color: "text-[#1E4D3B]" },
              { label: "수거 요청", value: `${stats?.returnRequested ?? 0}건`, color: "text-[#D97706]" },
              { label: "연체 의심", value: `${stats?.overdue ?? 0}건`, color: "text-red-600" },
            ].map((kpi) => (
              <div
                key={kpi.label}
                className="rounded-2xl border border-stone-200 bg-white p-5 shadow-xs"
              >
                <p className="text-xs font-semibold text-stone-500">{kpi.label}</p>
                <p className={`mt-2 text-2xl font-extrabold ${kpi.color}`}>
                  {kpi.value}
                </p>
              </div>
            ))}
          </div>
        )}
        {/* 최근 처리 이력 10건 */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-xs">
          <h2 className="text-lg font-bold text-stone-900">
            최근 처리 이력 (감사 로그)
          </h2>
          {logs.length === 0 ? (
            <p className="mt-3 text-sm text-stone-500">
              기록된 관리자 처리 이력이 없습니다.
            </p>
          ) : (
            <div className="mt-4 overflow-x-auto">
              <table className="w-full text-left text-xs sm:text-sm">
                <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
                  <tr>
                    <th className="px-3 py-2">작업</th>
                    <th className="px-3 py-2">대상</th>
                    <th className="px-3 py-2">대상 ID</th>
                    <th className="px-3 py-2">처리 시각</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-stone-100">
                  {logs.map((l) => (
                    <tr key={l.id}>
                      <td className="px-3 py-2 font-semibold text-[#1E4D3B]">
                        {l.action}
                      </td>
                      <td className="px-3 py-2">{l.target_type}</td>
                      <td className="px-3 py-2 font-mono text-xs text-stone-500">
                        {l.target_id}
                      </td>
                      <td className="px-3 py-2 text-stone-500">
                        {l.created_at.slice(0, 19).replace("T", " ")}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      </div>
    </AdminShell>
  );
}
