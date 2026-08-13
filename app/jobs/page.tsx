import type { Metadata } from "next";
import JobsPage from "./jobs-page";

export const metadata: Metadata = {
  title: "岗位库 · OfferFlow",
  description: "浏览并筛选本地 SQLite 岗位数据库。",
};

export default function Page() {
  return <JobsPage />;
}
