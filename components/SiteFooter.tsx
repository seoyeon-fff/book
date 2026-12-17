"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";

const FOOTER_LINKS = [
  { href: "/support", label: "고객센터" },
  { href: "/terms", label: "이용약관" },
  { href: "/privacy", label: "개인정보처리방침" },
] as const;

export default function SiteFooter() {
  const pathname = usePathname();
  const router = useRouter();
  const [pwModalOpen, setPwModalOpen] = useState(false);
  const [password, setPassword] = useState("");
  const [pwError, setPwError] = useState<string | null>(null);
  const [verifying, setVerifying] = useState(false);

  const handleVerifyPassword = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!password.trim()) return;
    setVerifying(true);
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
      setPwModalOpen(false);
      setPassword("");
      router.push("/admin");
    } catch {
      setPwError("비밀번호 확인 중 오류가 발생했습니다.");
    } finally {
      setVerifying(false);
    }
  };

  return (
    <footer className="mt-16 border-t border-stone-200/80 bg-white">
      <div className="mx-auto max-w-6xl px-4 py-10 sm:px-6">
        <div className="flex flex-col justify-between gap-6 border-b border-stone-100 pb-6 sm:flex-row sm:items-center">
          <Link href="/" className="flex items-center gap-3">
            <span className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl bg-[#1E4D3B] text-sm font-bold text-white">
              숲
            </span>
            <div>
              <p className="text-sm font-bold text-stone-900">
                인천광역시 책숲
              </p>
              <p className="text-xs text-stone-500">
                인천광역시 공공 도서 배송 대여 서비스
              </p>
            </div>
          </Link>

          <nav
            aria-label="푸터 안내 메뉴"
            className="flex flex-wrap items-center gap-4 text-xs font-medium text-stone-600 sm:gap-5 sm:text-sm"
          >
            <button
              type="button"
              onClick={() => {
                setPwError(null);
                setPassword("");
                setPwModalOpen(true);
              }}
              className={`rounded px-1 py-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B] ${
                pathname?.startsWith("/admin")
                  ? "border-b-2 border-[#1E4D3B] font-bold text-[#1E4D3B]"
                  : "hover:text-[#1E4D3B]"
              }`}
            >
              관리자 페이지
            </button>

            <Link
              href={FOOTER_LINKS[0].href}
              aria-current={
                pathname === FOOTER_LINKS[0].href ? "page" : undefined
              }
              className={`rounded px-1 py-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B] ${
                pathname === FOOTER_LINKS[0].href
                  ? "border-b-2 border-[#1E4D3B] font-bold text-[#1E4D3B]"
                  : "hover:text-[#1E4D3B]"
              }`}
            >
              {FOOTER_LINKS[0].label}
            </Link>

            {FOOTER_LINKS.slice(1).map((item) => {
              const isCurrent = pathname === item.href;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  aria-current={isCurrent ? "page" : undefined}
                  className={`rounded px-1 py-0.5 transition-colors focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B] ${
                    isCurrent
                      ? "border-b-2 border-[#1E4D3B] font-bold text-[#1E4D3B]"
                      : item.href === "/privacy"
                      ? "font-semibold text-stone-800 hover:text-[#1E4D3B]"
                      : "hover:text-[#1E4D3B]"
                  }`}
                >
                  {item.label}
                </Link>
              );
            })}
          </nav>
        </div>

        <div className="pt-6 text-center text-xs text-stone-500 sm:text-left">
          Copyright 인천광역시 책숲 by Noh Seoyeon
        </div>
      </div>

      {/* 관리자 비밀번호 입력 모달 */}
      {pwModalOpen && (
        <div
          role="dialog"
          aria-modal="true"
          aria-label="관리자 비밀번호 확인"
          className="fixed inset-0 z-50 flex items-center justify-center bg-black/50 p-4"
          onClick={() => setPwModalOpen(false)}
        >
          <div
            className="w-full max-w-sm rounded-3xl border border-stone-200 bg-white p-6 shadow-xl"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between">
              <h2 className="text-lg font-bold text-stone-900">
                관리자 페이지 접속
              </h2>
              <button
                type="button"
                aria-label="닫기"
                onClick={() => setPwModalOpen(false)}
                className="text-lg font-bold text-stone-400 hover:text-stone-700"
              >
                ✕
              </button>
            </div>
            <p className="mt-1.5 text-xs text-stone-500">
              관리자 비밀번호를 입력해 주세요.
            </p>

            <form onSubmit={handleVerifyPassword} className="mt-4 space-y-3">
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
                disabled={verifying}
                className="w-full rounded-xl bg-[#1E4D3B] py-2.5 text-sm font-bold text-white hover:bg-[#173c2e] disabled:opacity-50"
              >
                {verifying ? "확인 중..." : "확인"}
              </button>
            </form>
          </div>
        </div>
      )}
    </footer>
  );
}
