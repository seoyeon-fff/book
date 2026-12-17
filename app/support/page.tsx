import type { Metadata } from "next";
import SupportClient from "@/components/SupportClient";

export const metadata: Metadata = {
  title: "고객센터 | 인천광역시 책숲",
  description:
    "인천광역시 책숲 고객센터 - 도서 대여, 배송·반납, 결제 관련 자주 묻는 질문",
};

export default function SupportPage() {
  return <SupportClient />;
}
