"use client";

import { useCallback, useEffect, useState } from "react";
import { createClient } from "@/lib/supabase/client";
import AdminShell from "@/components/AdminShell";

interface AdminFeedItem {
  id: string;
  author_name: string | null;
  content: string;
  is_hidden: boolean;
  created_at: string;
}

export default function AdminFeedPage() {
  const [feeds, setFeeds] = useState<AdminFeedItem[]>([]);
  const [deleteTarget, setDeleteTarget] = useState<AdminFeedItem | null>(null);
  const [notice, setNotice] = useState<string | null>(null);

  const showToast = (msg: string) => {
    setNotice(msg);
    setTimeout(() => setNotice(null), 3500);
  };

  const loadFeeds = useCallback(async () => {
    const res = await fetch("/api/admin/data?type=feeds");
    const data = (await res.json()) as { feeds?: AdminFeedItem[] };
    setFeeds(data.feeds ?? []);
  }, []);

  useEffect(() => {
    loadFeeds();
  }, [loadFeeds]);

  const handleToggleHidden = async (item: AdminFeedItem) => {
    const res = await fetch("/api/admin/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({
        action: "toggle_feed_hidden",
        id: item.id,
        hidden: !item.is_hidden,
      }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      showToast(data.error ?? "처리에 실패했습니다.");
      return;
    }
    setFeeds((prev) =>
      prev.map((f) =>
        f.id === item.id ? { ...f, is_hidden: !item.is_hidden } : f
      )
    );
    showToast(!item.is_hidden ? "게시글을 숨김 처리했습니다." : "숨김을 해제했습니다.");
  };

  const handleDelete = async () => {
    if (!deleteTarget) return;
    const res = await fetch("/api/admin/data", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ action: "delete_feed", id: deleteTarget.id }),
    });
    const data = await res.json();
    if (!res.ok || !data.ok) {
      showToast(data.error ?? "삭제에 실패했습니다.");
      return;
    }
    setFeeds((prev) => prev.filter((f) => f.id !== deleteTarget.id));
    setDeleteTarget(null);
    showToast("게시글을 영구 삭제했습니다.");
  };

  return (
    <AdminShell>
      <div className="space-y-6">
        <h1 className="text-2xl font-bold text-stone-900">피드 관리</h1>

        {notice && (
          <div className="rounded-xl bg-[#1E4D3B]/10 px-4 py-3 text-sm font-semibold text-[#1E4D3B]">
            {notice}
          </div>
        )}

        <div className="overflow-x-auto rounded-2xl border border-stone-200 bg-white shadow-sm">
          <table className="w-full text-left text-xs sm:text-sm">
            <thead className="border-b border-stone-200 bg-stone-50 text-stone-600">
              <tr>
                <th className="px-4 py-3">작성자</th>
                <th className="px-4 py-3">내용</th>
                <th className="px-4 py-3">상태</th>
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
                  <td className="px-4 py-3">
                    {f.is_hidden ? (
                      <span className="rounded-full bg-amber-100 px-2 py-0.5 text-xs font-bold text-amber-800">
                        숨김
                      </span>
                    ) : (
                      <span className="rounded-full bg-[#1E4D3B]/10 px-2 py-0.5 text-xs font-bold text-[#1E4D3B]">
                        공개
                      </span>
                    )}
                  </td>
                  <td className="px-4 py-3">{f.created_at.slice(0, 10)}</td>
                  <td className="flex gap-2 px-4 py-3">
                    <button
                      type="button"
                      onClick={() => handleToggleHidden(f)}
                      className="rounded-lg bg-stone-100 px-2.5 py-1 text-xs font-bold text-stone-700 hover:bg-stone-200"
                    >
                      {f.is_hidden ? "숨김 해제" : "숨김"}
                    </button>
                    <button
                      type="button"
                      onClick={() => setDeleteTarget(f)}
                      className="rounded-lg bg-red-50 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-100"
                    >
                      영구 삭제
                    </button>
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {deleteTarget && (
          <div
            className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
            onClick={() => setDeleteTarget(null)}
          >
            <div
              className="w-full max-w-sm rounded-2xl bg-white p-6 shadow-xl"
              onClick={(e) => e.stopPropagation()}
            >
              <h2 className="text-lg font-bold text-stone-900">
                게시글을 영구 삭제할까요?
              </h2>
              <p className="mt-2 text-sm text-stone-500">
                삭제 후에는 복구할 수 없습니다.
              </p>
              <div className="mt-5 flex gap-2">
                <button
                  type="button"
                  onClick={() => setDeleteTarget(null)}
                  className="flex-1 rounded-xl border border-stone-300 py-2 text-sm font-semibold"
                >
                  취소
                </button>
                <button
                  type="button"
                  onClick={handleDelete}
                  className="flex-1 rounded-xl bg-red-600 py-2 text-sm font-semibold text-white"
                >
                  삭제
                </button>
              </div>
            </div>
          </div>
        )}
      </div>
    </AdminShell>
  );
}
