"use client";

import { useEffect, useRef } from "react";
import Link from "next/link";
import { DocSection, LEGAL_META } from "@/constants/legalContent";
import SiteFooter from "@/components/SiteFooter";

interface LegalDocumentViewProps {
  title: string;
  subtitle: string;
  sections: DocSection[];
}

export default function LegalDocumentView({
  title,
  subtitle,
  sections,
}: LegalDocumentViewProps) {
  const headingRef = useRef<HTMLHeadingElement | null>(null);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  return (
    <div className="flex min-h-screen flex-col bg-[#FAFAF8] text-stone-900">
      <header className="border-b border-stone-200 bg-white">
        <div className="mx-auto flex max-w-4xl items-center justify-between px-4 py-4 sm:px-6">
          <Link
            href="/"
            className="text-sm font-bold text-[#1E4D3B] hover:underline"
          >
            ← 홈으로 돌아가기
          </Link>
          <span className="text-xs font-semibold text-stone-500">
            인천광역시 책숲
          </span>
        </div>
      </header>

      <main className="mx-auto w-full max-w-4xl flex-1 space-y-8 px-4 py-10 sm:px-6">
        {/* 상단 초안 배지 및 제목 */}
        <section className="rounded-3xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
          <div className="flex flex-wrap items-center gap-2">
            <span className="rounded-full bg-[#D97706]/15 px-3 py-1 text-xs font-bold text-[#D97706]">
              {LEGAL_META.draftBadge}
            </span>
            <span className="text-xs text-stone-500">
              {LEGAL_META.version} · {LEGAL_META.effectiveDate}
            </span>
          </div>
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="mt-4 text-2xl font-extrabold text-stone-900 focus:outline-none sm:text-3xl"
          >
            {title}
          </h1>
          <p className="mt-2 text-sm text-stone-600 sm:text-base">{subtitle}</p>

          {/* 목차 */}
          <nav
            aria-label="문서 목차"
            className="mt-6 rounded-2xl bg-[#FAFAF8] p-4"
          >
            <p className="text-xs font-bold text-stone-500">목차</p>
            <ul className="mt-2 grid gap-2 sm:grid-cols-2">
              {sections.map((sec) => (
                <li key={sec.id}>
                  <a
                    href={`#${sec.id}`}
                    className="text-sm font-semibold text-[#1E4D3B] hover:underline"
                  >
                    {sec.title}
                  </a>
                </li>
              ))}
            </ul>
          </nav>
        </section>

        {/* 조항 본문 */}
        <div className="space-y-4">
          {sections.map((sec) => (
            <section
              key={sec.id}
              id={sec.id}
              className="scroll-mt-8 rounded-2xl border border-stone-200 bg-white p-6 shadow-xs"
            >
              <h2 className="text-lg font-bold text-stone-900">{sec.title}</h2>
              <div className="mt-3 space-y-2 text-sm leading-relaxed text-stone-700 sm:text-base">
                {sec.paragraphs.map((p, idx) => (
                  <p key={idx}>{p}</p>
                ))}
              </div>
            </section>
          ))}
        </div>
      </main>

      <SiteFooter />
    </div>
  );
}
