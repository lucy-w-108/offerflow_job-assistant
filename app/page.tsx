import type { Metadata } from "next";
import Dashboard from "./dashboard";

export const metadata: Metadata = {
  title: "OfferFlow · 本地求职工作台",
  description: "用自然语言筛选岗位，并在本地记录每一次投递进展。",
};

export default function Home() {
  return <Dashboard />;
}
