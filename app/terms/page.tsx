import type { Metadata } from "next";
import { TERMS_SECTIONS } from "@/constants/legalContent";
import LegalDocumentView from "@/components/LegalDocumentView";

export const metadata: Metadata = {
  title: "이용약관 | 인천광역시 책숲",
  description: "인천광역시 책숲 공공 도서 배송 대여 서비스 이용약관 (초안)",
};

export default function TermsPage() {
  return (
    <LegalDocumentView
      title="이용약관"
      subtitle="「인천광역시 책숲」 공공 도서 배송 대여 서비스 이용에 관한 기본 약관 초안입니다."
      sections={TERMS_SECTIONS}
    />
  );
}
