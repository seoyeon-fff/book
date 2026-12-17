import type { Metadata } from "next";
import { PRIVACY_SECTIONS } from "@/constants/legalContent";
import LegalDocumentView from "@/components/LegalDocumentView";

export const metadata: Metadata = {
  title: "개인정보처리방침 | 인천광역시 책숲",
  description: "인천광역시 책숲 개인정보처리방침 (운영자 검토용 초안)",
};

export default function PrivacyPage() {
  return (
    <LegalDocumentView
      title="개인정보처리방침"
      subtitle="「인천광역시 책숲」에서 처리하는 개인정보 항목과 목적, 보호 조치에 관한 안내 초안입니다."
      sections={PRIVACY_SECTIONS}
    />
  );
}
