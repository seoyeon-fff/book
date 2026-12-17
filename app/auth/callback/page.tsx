"use client";

import { useEffect } from "react";
import { useRouter } from "next/navigation";
import { createClient } from "@/lib/supabase/client";

export default function AuthCallbackPage() {
  const router = useRouter();

  useEffect(() => {
    const supabase = createClient();

    const finishLogin = async () => {
      const searchParams = new URLSearchParams(window.location.search);
      const code = searchParams.get("code");

      if (code) {
        await supabase.auth.exchangeCodeForSession(code);
      } else if (window.location.hash) {
        const hashParams = new URLSearchParams(
          window.location.hash.replace(/^#/, "")
        );
        const accessToken = hashParams.get("access_token");
        const refreshToken = hashParams.get("refresh_token");
        if (accessToken && refreshToken) {
          await supabase.auth.setSession({
            access_token: accessToken,
            refresh_token: refreshToken,
          });
        }
      } else {
        await supabase.auth.getSession();
      }

      router.replace("/");
    };

    finishLogin();
  }, [router]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-[#FAFAF8] text-stone-700">
      <p className="text-base font-semibold">로그인 처리 중입니다...</p>
    </div>
  );
}
