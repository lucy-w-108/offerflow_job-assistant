import type { Metadata } from "next";
import ApplicationsPage from "./applications-page";

export const metadata: Metadata = {
  title: "投递进度 · OfferFlow",
  description: "从收藏开始管理每个岗位的投递进度。",
};

export default function Page() {
  return <ApplicationsPage />;
}
