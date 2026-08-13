import type { Metadata } from "next";
import InterviewsPage from "./interviews-page";

export const metadata: Metadata = {
  title: "模拟面试 · OfferFlow",
  description: "基于目标岗位进行本地 Codex 模拟面试与复盘。",
};

export default function Page() {
  return <InterviewsPage />;
}
