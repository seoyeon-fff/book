"use client";

import { useEffect, useState } from "react";
import { fetchBookCoverByTitle, getCachedBookCover } from "@/services/kakaoBooks";

interface BookCoverProps {
  title: string;
  author?: string;
  coverUrl?: string;
  bgColor?: string;
  accentColor?: string;
  textColor?: string;
  className?: string;
}

export default function BookCover({
  title,
  author = "저자 미상",
  coverUrl = "",
  bgColor = "#E6EFEA",
  accentColor = "#1E4D3B",
  textColor = "#143528",
  className = "",
}: BookCoverProps) {
  const [resolvedUrl, setResolvedUrl] = useState(
    () => coverUrl || getCachedBookCover(title)
  );
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    setFailed(false);
    if (coverUrl) {
      setResolvedUrl(coverUrl);
      return;
    }
    const cached = getCachedBookCover(title);
    if (cached) {
      setResolvedUrl(cached);
      return;
    }
    let mounted = true;
    fetchBookCoverByTitle(title).then((url) => {
      if (mounted && url) setResolvedUrl(url);
    });
    return () => {
      mounted = false;
    };
  }, [coverUrl, title]);

  const showImage = Boolean(resolvedUrl) && !failed;

  return (
    <div
      className={`group/cover relative aspect-[1/1.45] w-full overflow-hidden rounded-r-lg rounded-l-[3px] shadow-[4px_6px_14px_rgba(0,0,0,0.18)] transition-transform duration-300 hover:-translate-y-1.5 hover:-rotate-1 ${className}`}
      style={{ backgroundColor: bgColor, color: textColor }}
    >
      {showImage ? (
        // eslint-disable-next-line @next/next/no-img-element
        <img
          src={resolvedUrl}
          alt={`${title} 책 표지`}
          decoding="async"
          onError={() => setFailed(true)}
          className="h-full w-full object-cover"
        />
      ) : (
        /* 클래식 양장본 디자인 대체 표지 */
        <div className="flex h-full w-full flex-col justify-between border border-black/10 p-3.5">
          <div
            className="h-1.5 w-10 rounded-full opacity-80"
            style={{ backgroundColor: accentColor }}
          />
          <div className="my-auto space-y-1.5">
            <p className="line-clamp-3 text-sm font-extrabold leading-snug tracking-tight">
              {title}
            </p>
            <p className="truncate text-xs font-medium opacity-75">{author}</p>
          </div>
          <div className="border-t border-black/10 pt-1.5 text-[10px] font-semibold opacity-60">
            인천광역시 책숲
          </div>
        </div>
      )}

      {/* 종이책 왼쪽 가장자리 책등(Spine) 접힘 음영 & 하이라이트 */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute inset-y-0 left-0 w-3 bg-gradient-to-r from-black/25 via-white/20 to-transparent"
      />
    </div>
  );
}
