import type { Metadata } from "next";
import "./globals.css";
export const metadata: Metadata = {
  title: "온들마을 생태 아카이브",
  description: "우리 마을의 생태 이야기를, 우리 손으로 기록하다."
};
export default function RootLayout({ children }: Readonly<{children: React.ReactNode}>) {
  return <html lang="ko"><body>{children}</body></html>;
}
