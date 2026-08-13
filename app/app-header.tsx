import { Bell, CircleHelp, Mic2, UserRound } from "lucide-react";
import Link from "next/link";

type ActivePage = "dashboard" | "jobs" | "applications" | "interviews";

export default function AppHeader({ active }: { active: ActivePage }) {
  return (
    <header className="site-header">
      <Link className="brand" href="/" aria-label="OfferFlow 工作台">
        <span className="brand-mark">O</span>
        OfferFlow
      </Link>
      <nav className="top-nav" aria-label="主导航">
        <Link className={`nav-item ${active === "dashboard" ? "active" : ""}`} href="/">工作台</Link>
        <Link className={`nav-item ${active === "jobs" ? "active" : ""}`} href="/jobs">岗位库</Link>
        <Link className={`nav-item ${active === "applications" ? "active" : ""}`} href="/applications">投递进度</Link>
        <Link className={`nav-item ${active === "interviews" ? "active" : ""}`} href="/interviews"><Mic2 size={12} />模拟面试</Link>
      </nav>
      <div className="header-actions">
        <button className="icon-button" aria-label="帮助"><CircleHelp size={18} /></button>
        <button className="icon-button" aria-label="通知"><Bell size={18} /></button>
        <button className="icon-button" aria-label="个人设置"><UserRound size={18} /></button>
      </div>
    </header>
  );
}
