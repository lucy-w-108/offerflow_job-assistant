import type { Metadata } from "next";
import "./globals.css";

export const metadata: Metadata = {
  metadataBase: new URL(process.env.NEXT_PUBLIC_APP_URL ?? "http://localhost:3000"),
  title: "OfferFlow · 本地求职工作台",
  description: "自然语言岗位筛选与投递进度管理。",
  openGraph: {
    title: "OfferFlow · 本地求职工作台",
    description: "自然语言筛选 · 本地投递管理",
  },
  twitter: {
    card: "summary_large_image",
    title: "OfferFlow · 本地求职工作台",
    description: "自然语言筛选 · 本地投递管理",
  },
};

export default function RootLayout({
  children,
}: Readonly<{ children: React.ReactNode }>) {
  return (
    <html lang="zh-CN">
      <body>{children}</body>
    </html>
  );
}
