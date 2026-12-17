"use client";

import { useEffect, useState } from "react";
import { RENTAL_POLICY } from "@/constants/policy";
import { CategoryStat, fetchBookStats } from "@/services/books";

const CHART_COLORS = [
  "#1E4D3B",
  "#1D6FA3",
  "#D97706",
  "#0D9488",
  "#6366F1",
  "#EA580C",
  "#64748B",
];

export default function AboutView() {
  const [totalBooks, setTotalBooks] = useState<number>(0);
  const [categories, setCategories] = useState<CategoryStat[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const loadStats = async () => {
    setLoading(true);
    setError(null);
    try {
      const stats = await fetchBookStats();
      setTotalBooks(stats.totalBooks);
      setCategories(stats.categories);
    } catch (err) {
      setError(
        err instanceof Error ? err.message : "통계를 불러오지 못했습니다."
      );
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    loadStats();
  }, []);

  const radius = 70;
  const circumference = 2 * Math.PI * radius;
  let accumulated = 0;

  return (
    <main className="mx-auto w-full max-w-5xl space-y-10 px-4 py-10 sm:px-6">
      {/* 서비스 컨셉 & 도서 순환 케어 시스템 */}
      <section className="rounded-3xl bg-[#1E4D3B] p-8 text-white shadow-md sm:p-12">
        <span className="inline-block rounded-full bg-white/15 px-3 py-1 text-xs font-bold">
          인천광역시 배송·수거 종이책 대여 서비스
        </span>
        <h1 className="mt-4 text-2xl font-extrabold leading-snug sm:text-3xl">
          “책장에 쌓아두지 마세요. 읽고 싶을 때 집 앞으로 받아보고, 편하게 반납하세요”
        </h1>
        <p className="mt-4 max-w-3xl text-base text-white/90">
          「인천광역시 책숲」은 대여 전용 공공 도서 서비스입니다.
          반납 수거된 모든 도서는{" "}
          <strong className="text-amber-300">
            도서 순환 케어 시스템(UV 살균 · 오존 소독 · 페이지 검수)
          </strong>
          을 거쳐 언제나 새 책처럼 깨끗한 상태로 다음 독자에게 전달됩니다.
        </p>
      </section>

      {/* 대여 및 반납 4단계 프로세스 카드 */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
          대여 및 반납 4단계 프로세스
        </h2>
        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
          {[
            {
              step: "1단계",
              title: "읽고 싶은 장바구니에 담기",
              desc: `1회 최대 ${RENTAL_POLICY.maxRentalsPerUser}권까지 묶음 대여가 가능합니다.`,
            },
            {
              step: "2단계",
              title: "집 앞으로 안전하게 배송",
              desc: "전용 리턴 백에 담아 인천광역시 내 집 앞까지 배송해 드립니다.",
            },
            {
              step: "3단계",
              title: `집에서 ${RENTAL_POLICY.rentalDays}일간 여유롭게 종이책 독서`,
              desc: `필요 시 ${RENTAL_POLICY.maxExtensions}회(${RENTAL_POLICY.extensionDays}일) 반납일 연장이 가능합니다.`,
            },
            {
              step: "4단계",
              title: "반납 신청 후 문 앞에 두면 자동 수거",
              desc: "배송받은 전용 가방에 넣어 문 앞에 두면 기사님이 회수합니다.",
            },
          ].map((item) => (
            <div
              key={item.step}
              className="rounded-2xl border border-stone-200 bg-white p-5 shadow-sm"
            >
              <span className="text-xs font-bold text-[#1D6FA3]">
                {item.step}
              </span>
              <h3 className="mt-2 text-base font-bold text-stone-900">
                {item.title}
              </h3>
              <p className="mt-2 text-sm leading-relaxed text-stone-600">
                {item.desc}
              </p>
            </div>
          ))}
        </div>
      </section>

      {/* 순수 대여 이용 방식 안내 (비교 카드) */}
      <section className="space-y-4">
        <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
          대여 이용 방식 안내
        </h2>
        <div className="grid gap-5">
          <div className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm">
            <p className="text-2xl font-extrabold text-[#1E4D3B]">
              {RENTAL_POLICY.rentalFeeWon.toLocaleString()}원{" "}
              <span className="text-sm font-medium text-stone-500">
                / 1회 대여
              </span>
            </p>
            <ul className="mt-4 space-y-2 text-sm text-stone-600">
              <li>• 필요할 때마다 원하는 권수만큼 묶음 대여</li>
              <li>• {RENTAL_POLICY.rentalDays}일 대여 + 1회 {RENTAL_POLICY.extensionDays}일 연장 가능</li>
              <li>• 전용 리턴 백 왕복 배송·수거 별도</li>
            </ul>
          </div>
        </div>
      </section>

      {/* 소장 통계 (Supabase 집계 + 도넛 차트) */}
      <section className="rounded-2xl border border-stone-200 bg-white p-6 shadow-sm sm:p-8">
        <div className="flex flex-wrap items-end justify-between gap-2">
          <div>
            <h2 className="text-xl font-bold text-stone-900 sm:text-2xl">
              소장 도서 통계
            </h2>
          </div>
          {!loading && !error && (
            <p className="text-lg font-bold text-[#1E4D3B]">
              총 {totalBooks.toLocaleString()}권
            </p>
          )}
        </div>

        {loading ? (
          <div className="mt-6 h-48 animate-pulse rounded-xl bg-stone-100" />
        ) : error ? (
          <div className="mt-6 rounded-xl bg-red-50 p-6 text-center">
            <p className="text-sm font-semibold text-red-800">{error}</p>
            <button
              type="button"
              onClick={loadStats}
              className="mt-3 rounded-lg bg-[#1E4D3B] px-4 py-2 text-sm font-semibold text-white"
            >
              다시 시도
            </button>
          </div>
        ) : (
          <div className="mt-6 flex flex-col items-center gap-8 md:flex-row">
            <svg width="180" height="180" viewBox="0 0 180 180" className="shrink-0">
              {categories.map((cat, idx) => {
                const ratio = totalBooks > 0 ? cat.count / totalBooks : 0;
                const dash = ratio * circumference;
                const offset = -accumulated;
                accumulated += dash;
                return (
                  <circle
                    key={cat.category}
                    cx="90"
                    cy="90"
                    r={radius}
                    fill="transparent"
                    stroke={CHART_COLORS[idx % CHART_COLORS.length]}
                    strokeWidth="26"
                    strokeDasharray={`${dash} ${circumference - dash}`}
                    strokeDashoffset={offset}
                    transform="rotate(-90 90 90)"
                  />
                );
              })}
              <text
                x="90"
                y="86"
                textAnchor="middle"
                className="fill-stone-500 text-xs font-medium"
              >
                총 소장
              </text>
              <text
                x="90"
                y="106"
                textAnchor="middle"
                className="fill-stone-900 text-lg font-extrabold"
              >
                {totalBooks}권
              </text>
            </svg>

            <div className="grid w-full flex-1 grid-cols-1 gap-2.5 sm:grid-cols-2">
              {categories.map((cat, idx) => {
                const pct =
                  totalBooks > 0 ? ((cat.count / totalBooks) * 100).toFixed(1) : "0";
                return (
                  <div
                    key={cat.category}
                    className="flex items-center justify-between rounded-xl border border-stone-100 bg-[#FAFAF8] px-3.5 py-2.5 text-sm"
                  >
                    <div className="flex items-center gap-2">
                      <span
                        className="h-3 w-3 rounded-full"
                        style={{
                          backgroundColor: CHART_COLORS[idx % CHART_COLORS.length],
                        }}
                      />
                      <span className="font-semibold text-stone-800">
                        {cat.category}
                      </span>
                    </div>
                    <span className="font-mono text-xs font-bold text-stone-600">
                      {cat.count}권 ({pct}%)
                    </span>
                  </div>
                );
              })}
            </div>
          </div>
        )}
      </section>
    </main>
  );
}
