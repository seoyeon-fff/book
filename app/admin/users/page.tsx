"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminShell from "@/components/AdminShell";

interface AdminUserItem {
  id: string;
  email: string | null;
  full_name: string | null;
  role: string;
  created_at: string;
}

export default function AdminUsersPage() {
  const [users, setUsers] = useState<AdminUserItem[]>([]);
  const [notice, setNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadUsers = useCallback(async () => {
    const res = await fetch("/api/admin/data?type=users");
    const data = (await res.json()) as { users?: AdminUserItem[] };
    setUsers(data.users ?? []);
  }, []);

  useEffect(() => {
    loadUsers();
  }, [loadUsers]);

  const handleRoleChange = async (userId: string, nextRole: "user" | "admin") => {
    const res = await fetch("/api/admin/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "set_user_role", id: userId, role: nextRole }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      showToast(data.error ?? "권한 변경에 실패했습니다.");
      return;
    }
    setUsers((prev) =>
      prev.map((u) => (u.id === userId ? { ...u, role: nextRole } : u))
    );
    showToast("회원 권한이 변경되었습니다.");
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-stone-900">회원 관리</h1>

        {notice && (
          <div className="rounded-xl bg-[#1E4D3B]/10 px-4 py-3 text-sm font-semibold text-[#1E4D3B]">
            {notice}
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">표시명</th>
                <th className="px-4 py-3">이메일</th>
                <th className="px-4 py-3">가입일</th>
                <th className="px-4 py-3">역할</th>
                <th className="px-4 py-3">권한 관리</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-stone-100">
              {users.map((u) => (
                <tr key={u.id}>
                  <td className="px-4 py-3 font-semibold">
                    {u.full_name ?? "인천시민"}
                  </td>
                  <td className="px-4 py-3">{u.email ?? "-"}</td>
                  <td className="px-4 py-3">{u.created_at.slice(0, 10)}</td>
                  <td className="px-4 py-3">
                    <span
                      className={`rounded-full px-2.5 py-0.5 text-xs font-bold ${
                        u.role === "admin"
                          ? "bg-[#1E4D3B]/15 text-[#1E4D3B]"
                          : "bg-stone-100 text-stone-600"
                      }`}
                    >
                      {u.role}
                    </span>
                  </td>
                  <td className="px-4 py-3">
                    <button
                      type="button"
                      onClick={() =>
                        handleRoleChange(
                          u.id,
                          u.role === "admin" ? "user" : "admin"
                        )
                      }
                      className="rounded-lg border border-stone-300 px-3 py-1 text-xs font-semibold text-stone-700 hover:bg-stone-50"
                    >
                      {u.role === "admin" ? "일반 회원으로 변경" : "관리자 지정"}
                    </button>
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
