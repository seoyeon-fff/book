"use client";

import { useEffect, useState } from "react";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { createClient } from "@/lib/supabase/client";
import { useAuth } from "@/contexts/AuthContext";

const ADMIN_NAV = [
  { href: "/admin", label: "대시보드" },
  { href: "/admin/orders", label: "주문·결제" },
  { href: "/admin/rentals", label: "배송·수거" },
  { href: "/admin/books", label: "도서·재고" },
  { href: "/admin/feed", label: "피드 관리" },
  { href: "/admin/users", label: "회원 관리" },
] as const;

export default function AdminShell({
  children,
}: {
  children: React.ReactNode;
}) {
  const pathname = usePathname();
  const { user } = useAuth();
  const [verified, setVerified] = useState<boolean | null>(null);
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);

  useEffect(() => {
    fetch("/api/admin/verify-password")
      .then((res) => res.json())
      .then((data: { verified?: boolean }) => setVerified(Boolean(data.verified)))
      .catch(() => setVerified(false));
  }, []);

  const handlePasswordSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setSubmitting(true);
    setPwError(null);
    try {
      const res = await fetch("/api/admin/verify-password", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ password }),
      });
      const data = (await res.json()) as { ok?: boolean; error?: string };
      if (!res.ok || !data.ok) {
        setPwError(data.error ?? "비밀번호가 올바르지 않습니다.");
        return;
      }
      setVerified(true);
      setPassword("");
    } catch {
      setPwError("비밀번호 확인 중 오류가 발생했습니다.");
    } finally {
      setSubmitting(false);
    }
  };

  if (verified === null) {
    return (
      <div className="min-h-screen bg-[#FAFAF8] p-8">
        <div className="mx-auto max-w-6xl space-y-4">
          <div className="h-14 animate-pulse rounded-2xl bg-stone-200" />
          <div className="h-64 animate-pulse rounded-2xl bg-stone-200" />
        </div>
      </div>
    );
  }

  if (!verified) {
    return (
      <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] p-4">
        <div className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-7 text-center shadow-lg">
          <h1 className="text-xl font-bold text-[#1E4D3B]">관리자 페이지 접속</h1>
          <p className="mt-2 text-sm text-stone-500">
            관리자 비밀번호를 입력해 주세요.
          </p>
          <form onSubmit={handlePasswordSubmit} className="mt-5 space-y-3">
            <input
              type="password"
              required
              autoFocus
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              placeholder="비밀번호 입력"
              className="w-full rounded-xl border border-stone-300 px-3.5 py-2.5 text-sm focus:border-[#1E4D3B] focus:outline-none"
            />
            {pwError && (
              <p className="text-xs font-semibold text-red-600">{pwError}</p>
            )}
            <button
              type="submit"
              disabled={submitting}
              className="w-full rounded-xl bg-[#1E4D3B] py-3 text-base font-bold text-white hover:bg-[#173c2e] disabled:opacity-50"
            >
              {submitting ? "확인 중..." : "확인"}
            </button>
          </form>
          <Link
            href="/"
            className="mt-4 inline-block text-xs font-semibold text-stone-500 hover:underline"
          >
            홈으로 돌아가기
          </Link>
        </div>
      </div>
    );
  }

  return (
    <div className="min-h-screen bg-[#FAFAF8] text-stone-900 xl:flex">
      {/* 1280px+ 좌측 고정 사이드바 */}
      <aside className="hidden w-64 shrink-0 flex-col justify-between border-r border-stone-200 bg-white p-5 xl:flex">
        <div className="space-y-6">
          <div className="flex items-center gap-3">
            <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E4D3B] text-sm font-bold text-white">
              숲
            </span>
            <div>
              <p className="text-base font-bold text-[#1E4D3B]">
                인천광역시 책숲
              </p>
              <p className="text-[11px] text-stone-500">운영자 관리자</p>
            </div>
          </div>
          <nav className="space-y-1">
            {ADMIN_NAV.map((item) => {
              const active = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  className={`block rounded-xl px-3.5 py-2.5 text-sm font-bold transition-colors ${
                    active
                      ? "bg-[#1E4D3B] text-white"
                      : "text-stone-600 hover:bg-stone-100"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>
        <div className="space-y-2 border-t border-stone-100 pt-4">
          <p className="truncate text-xs text-stone-500">{user.email}</p>
          <Link
            href="/"
            className="block rounded-xl border border-stone-300 bg-white px-3.5 py-2 text-center text-xs font-semibold text-stone-700 hover:bg-stone-50"
          >
            서비스 홈으로
          </Link>
        </div>
      </aside>

      <div className="flex-1">
        {/* 1280px 미만 상단 탭바 */}
        <header className="sticky top-0 z-30 border-b border-stone-200 bg-white xl:hidden">
          <div className="mx-auto flex max-w-7xl flex-wrap items-center justify-between gap-4 px-4 py-3 sm:px-6">
            <div className="flex items-center gap-3">
              <span className="flex h-9 w-9 items-center justify-center rounded-xl bg-[#1E4D3B] text-sm font-bold text-white">
                숲
              </span>
              <div>
                <p className="text-base font-bold text-[#1E4D3B]">
                  인천광역시 책숲 관리자
                </p>
                <p className="text-[11px] text-stone-500">{user.email}</p>
              </div>
            </div>

            <nav className="flex flex-wrap items-center gap-1.5">
              {ADMIN_NAV.map((item) => {
                const active = pathname === item.href;
                return (
                  <Link
                    key={item.href}
                    href={item.href}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold transition-colors sm:text-sm ${
                      active
                        ? "bg-[#1E4D3B] text-white"
                        : "text-stone-600 hover:bg-stone-100"
                    }`}
                  >
                    {item.label}
                  </Link>
                );
              })}
            </nav>

            <Link
              href="/"
              className="rounded-xl border border-stone-300 bg-white px-3.5 py-1.5 text-xs font-semibold text-stone-700 hover:bg-stone-50 sm:text-sm"
            >
              서비스 홈
            </Link>
          </div>
        </header>

        <main className="mx-auto max-w-7xl px-4 py-8 sm:px-6">{children}</main>
      </div>
    </div>
  );
}
