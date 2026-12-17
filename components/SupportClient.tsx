"use client";

import { useEffect, useRef, useState } from "react";
import Link from "next/link";
import { useRouter } from "next/navigation";
import { useAuth } from "@/contexts/AuthContext";
import { FaqItem, SUPPORT_FAQS } from "@/constants/legalContent";
import SiteFooter from "@/components/SiteFooter";

const CATEGORIES: ("전체" | FaqItem["category"])[] = [
  "전체",
  "대여·이용 요금",
  "결제·주문",
  "배송·반납",
  "로그인·개인정보",
];

export default function SupportClient() {
  const router = useRouter();
  const { user, signInWithGoogle } = useAuth();
  const headingRef = useRef<HTMLHeadingElement | null>(null);
  const [selectedCategory, setSelectedCategory] =
    useState<(typeof CATEGORIES)[number]>("전체");
  const [openIds, setOpenIds] = useState<string[]>(["max-books"]);

  useEffect(() => {
    headingRef.current?.focus();
  }, []);

  const filteredFaqs =
    selectedCategory === "전체"
      ? SUPPORT_FAQS
      : SUPPORT_FAQS.filter((item) => item.category === selectedCategory);

  const toggleItem = (id: string) => {
    setOpenIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const handleOrderHistoryClick = async () => {
    if (user) {
      router.push("/?tab=mypage&sub=rentals");
      return;
    }
    await signInWithGoogle();
  };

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
        <section className="rounded-3xl bg-[#1E4D3B] p-8 text-white shadow-sm">
          <h1
            ref={headingRef}
            tabIndex={-1}
            className="text-2xl font-extrabold focus:outline-none sm:text-3xl"
          >
            고객센터
          </h1>
          <p className="mt-2 text-base text-white/90">
            도서 대여부터 배송·반납까지, 궁금한 내용을 확인해 보세요.
          </p>
        </section>

        {/* 주문내역 바로가기 */}
        <section className="flex flex-col justify-between gap-4 rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:flex-row sm:items-center">
          <div>
            <h2 className="text-base font-bold text-stone-900">
              내 대여·결제 및 배송 현황이 궁금하신가요?
            </h2>
            <p className="mt-1 text-sm text-stone-500">
              {user
                ? "마이페이지 → 대여 관리 → 이전 배송 기록에서 바로 확인하실 수 있습니다."
                : "Google 로그인 후 마이페이지에서 주문내역과 배송 상태를 확인하실 수 있습니다."}
            </p>
          </div>
          <button
            type="button"
            onClick={handleOrderHistoryClick}
            className="shrink-0 rounded-xl bg-[#1E4D3B] px-5 py-3 text-sm font-bold text-white hover:bg-[#173c2e]"
          >
            {user ? "이전 배송 기록 보기" : "로그인하고 주문내역 보기"}
          </button>
        </section>

        {/* 카테고리 필터 */}
        <section className="space-y-4">
          <div className="flex flex-wrap gap-2">
            {CATEGORIES.map((cat) => (
              <button
                key={cat}
                type="button"
                onClick={() => setSelectedCategory(cat)}
                className={`rounded-full px-4 py-2 text-sm font-semibold transition-colors ${
                  selectedCategory === cat
                    ? "bg-[#1E4D3B] text-white"
                    : "border border-stone-200 bg-white text-stone-700 hover:bg-stone-50"
                }`}
              >
                {cat}
              </button>
            ))}
          </div>

          {/* FAQ 아코디언 */}
          <div className="space-y-3">
            {filteredFaqs.map((faq) => {
              const isOpen = openIds.includes(faq.id);
              const panelId = `faq-panel-${faq.id}`;
              return (
                <div
                  key={faq.id}
                  className="overflow-hidden rounded-2xl border border-stone-200 bg-white shadow-xs"
                >
                  <h3>
                    <button
                      type="button"
                      aria-expanded={isOpen}
                      aria-controls={panelId}
                      onClick={() => toggleItem(faq.id)}
                      className="flex w-full items-center justify-between gap-4 px-5 py-4 text-left text-base font-bold text-stone-900 hover:bg-stone-50 focus:outline-none focus-visible:ring-2 focus-visible:ring-[#1E4D3B]"
                    >
                      <span>
                        <span className="mr-2 rounded bg-[#1D6FA3]/10 px-2 py-0.5 text-xs font-bold text-[#1D6FA3]">
                          {faq.category}
                        </span>
                        {faq.question}
                      </span>
                      <span className="shrink-0 text-lg text-stone-400">
                        {isOpen ? "−" : "+"}
                      </span>
                    </button>
                  </h3>
                  {isOpen && (
                    <div
                      id={panelId}
                      className="border-t border-stone-100 bg-[#FAFAF8] px-5 py-4 text-sm leading-relaxed text-stone-700"
                    >
                      {faq.answer}
                    </div>
                  )}
                </div>
              );
            })}
          </div>
        </section>

        {/* 문의 안내 */}
        <section className="rounded-2xl border border-stone-200 bg-white p-6 text-sm text-stone-700 shadow-xs">
          <h2 className="text-base font-bold text-stone-900">문의 안내</h2>
          <dl className="mt-3 space-y-1.5">
            <div>
              <dt className="inline font-semibold text-stone-800">전화: </dt>
              <dd className="inline">0000-0000</dd>
            </div>
            <div>
              <dt className="inline font-semibold text-stone-800">이메일: </dt>
              <dd className="inline">
                <a
                  href="mailto:support@booksoop.example"
                  target="_blank"
                  rel="noopener noreferrer"
                  className="font-medium text-[#1D6FA3] underline"
                >
                  support@booksoop.example (새 창 열림)
                </a>
              </dd>
            </div>
            <div>
              <dt className="inline font-semibold text-stone-800">상담 시간: </dt>
              <dd className="inline">
                평일 09:00~18:00 (점심시간 12:00~13:00, 주말·공휴일 휴무)
              </dd>
            </div>
          </dl>
          <p className="mt-3 text-xs text-stone-500">
            ※ 위 연락처와 상담 시간은 화면 표시용 예시이며, 실제 문의는 접수되지
            않습니다.
          </p>
        </section>
      </main>

      <SiteFooter />
    </div>
  );
}
