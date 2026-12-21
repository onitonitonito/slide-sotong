import type { Metadata } from "next";
import type { ReactNode } from "react";
import { Providers } from "./providers";
import "./globals.css";

export const metadata: Metadata = {
  title: "slide-sotong — 발표 후 실시간 소통",
  description:
    "발표 후 QR로 접속해 로그인 없이 질문과 의견을 남기고 실시간 토론하는 페이지",
};

export default function RootLayout({ children }: { children: ReactNode }) {
  return (
    <html lang="ko">
      <body>
        <Providers>{children}</Providers>
      </body>
    </html>
  );
}
