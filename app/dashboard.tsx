"use client";

import {
  AlertCircle,
  ArrowRight,
  Bookmark,
  BriefcaseBusiness,
  CalendarDays,
  ChevronLeft,
  ChevronRight,
  Clock3,
  Command,
  MapPin,
  Sparkles,
  X,
} from "lucide-react";
import { FormEvent, KeyboardEvent, useEffect, useMemo, useState } from "react";
import Link from "next/link";
import AppHeader from "./app-header";
import { compactFilters, filterJobs, localParse } from "./filter-utils";
import { Application, emptyFilters, FilterIntent, Job, localApi, statusColumns } from "./types";
import { useOfferData } from "./use-offer-data";

const quickPrompts = [
  "上海或杭州 · 算法岗位",
  "央国企 · 不要笔试",
  "深圳 · 嵌入式开发",
  "硕士 · 半导体行业",
];

type PipelineItem = {
  application: Application;
  job: Job;
};

const pipelineStatuses = new Set(["applied", "written", "interview", "offer"]);

function toDateKey(value: string) {
  const date = new Date(value);
  if (Number.isNaN(date.getTime())) return "";
  return `${date.getFullYear()}-${String(date.getMonth() + 1).padStart(2, "0")}-${String(date.getDate()).padStart(2, "0")}`;
}

function formatTodoTime(value: string, nowValue: number) {
  const date = new Date(value);
  const now = new Date(nowValue);
  const today = new Date(now.getFullYear(), now.getMonth(), now.getDate());
  const target = new Date(date.getFullYear(), date.getMonth(), date.getDate());
  const dayDiff = Math.round((target.getTime() - today.getTime()) / 86_400_000);
  const time = date.toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false });
  if (dayDiff < 0) return `已逾期 ${Math.abs(dayDiff)} 天`;
  if (dayDiff === 0) return `今天 ${time}`;
  if (dayDiff === 1) return `明天 ${time}`;
  return date.toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit", hour12: false });
}

function sortTodos(left: PipelineItem, right: PipelineItem, now: number) {
  const leftTime = new Date(left.application.nextActionAt || "").getTime();
  const rightTime = new Date(right.application.nextActionAt || "").getTime();
  const leftPast = leftTime < now;
  const rightPast = rightTime < now;
  if (leftPast !== rightPast) return leftPast ? -1 : 1;
  return leftPast ? rightTime - leftTime : leftTime - rightTime;
}

export default function Dashboard() {
  const { jobs, applications, toggleFavorite } = useOfferData();
  const [query, setQuery] = useState("上海或杭州，偏算法或软件方向");
  const [filters, setFilters] = useState<FilterIntent>(emptyFilters);
  const [isThinking, setIsThinking] = useState(false);
  const [toast, setToast] = useState("");
  const [renderedAt] = useState(() => Date.now());
  const [calendarOpen, setCalendarOpen] = useState(false);
  const [calendarMonth, setCalendarMonth] = useState(() => new Date(new Date().getFullYear(), new Date().getMonth(), 1));

  useEffect(() => {
    if (!toast) return;
    const timer = window.setTimeout(() => setToast(""), 2600);
    return () => window.clearTimeout(timer);
  }, [toast]);

  useEffect(() => {
    if (!calendarOpen) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setCalendarOpen(false);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [calendarOpen]);

  const filteredJobs = useMemo(() => filterJobs(jobs, filters), [jobs, filters]);
  const activeFilterLabels = compactFilters(filters);
  const jobsHref = {
    pathname: "/jobs",
    query: { assistant: JSON.stringify(filters) },
  };
  const appliedCount = applications.filter((item) =>
    ["applied", "written", "interview", "offer"].includes(item.status),
  ).length;
  const pipelineItems = useMemo(() => applications.flatMap((application) => {
    if (!pipelineStatuses.has(application.status)) return [];
    const job = jobs.find((candidate) => candidate.id === application.jobId);
    return job ? [{ application, job }] : [];
  }), [applications, jobs]);
  const recentTodos = useMemo(() => pipelineItems.filter((item) => item.application.nextActionAt).toSorted((left, right) => sortTodos(left, right, renderedAt)), [pipelineItems, renderedAt]);

  function openCalendar() {
    const firstUpcoming = recentTodos.find((item) => new Date(item.application.nextActionAt || "").getTime() >= Date.now()) || recentTodos[0];
    const target = firstUpcoming?.application.nextActionAt ? new Date(firstUpcoming.application.nextActionAt) : new Date();
    setCalendarMonth(new Date(target.getFullYear(), target.getMonth(), 1));
    setCalendarOpen(true);
  }

  async function runSearch(event?: FormEvent) {
    event?.preventDefault();
    if (!query.trim()) {
      setFilters(emptyFilters);
      return;
    }
    setIsThinking(true);
    try {
      const response = await fetch(`${localApi}/api/parse-filter`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ query }),
      });
      if (!response.ok) throw new Error("Codex bridge unavailable");
      const data = await response.json() as { filters: FilterIntent; mode: string };
      setFilters(data.filters);
      setToast(data.mode === "codex" ? "Codex 已理解你的筛选条件" : "已使用本地规则完成筛选");
    } catch {
      setFilters(localParse(query));
      setToast("Codex 服务未连接，已使用本地规则完成筛选");
    } finally {
      setIsThinking(false);
    }
  }

  function handleSearchKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") runSearch();
  }

  function removeFilter(label: string) {
    const without = (items: string[]) => items.filter((item) => item !== label);
    setFilters((current) => ({
      ...current,
      keywords: without(current.keywords),
      cities: without(current.cities),
      graduationYears: without(current.graduationYears),
      degrees: without(current.degrees),
      industries: without(current.industries),
      companyTypes: without(current.companyTypes),
      batches: without(current.batches),
      writtenTest: label === "不要笔试" || label === "需要笔试" ? "any" : current.writtenTest,
    }));
  }

  return (
    <main className="app-page">
      <AppHeader active="dashboard" />
      <div className="page-content dashboard-page">
        <section className="dashboard-hero">
          <div>
            <p className="eyebrow"><span className="eyebrow-dot" />SQLite 岗位库已连接</p>
            <h1>今天离 <span>Offer</span> 更近一点。</h1>
          </div>
          <div className="hero-metrics">
            <div><strong>{jobs.length}</strong><span><BriefcaseBusiness size={14} />岗位</span></div>
            <div><strong>{applications.length}</strong><span><Bookmark size={14} />跟踪中</span></div>
            <div><strong>{appliedCount}</strong><span><ArrowRight size={14} />已投递</span></div>
          </div>
        </section>

        <section className="workspace-grid">
          <div className="panel assistant-panel">
            <div className="panel-head">
              <div><p className="panel-kicker">01 / AI FILTER</p><h2>筛选助手</h2></div>
              <span className="agent-state"><span />Codex Ready</span>
            </div>
            <p className="panel-description">用一句话描述想找的公司、城市、行业或岗位方向。</p>
            <form onSubmit={runSearch} className="assistant-form">
              <textarea
                value={query}
                onChange={(event) => setQuery(event.target.value)}
                onKeyDown={handleSearchKey}
                placeholder="例如：找上海或杭州、偏算法、央国企优先的岗位"
                aria-label="用自然语言描述筛选条件"
              />
              <div className="assistant-form-footer">
                <span><Command size={12} /> + Enter</span>
                <button type="submit" disabled={isThinking}><Sparkles size={15} />{isThinking ? "正在理解" : "开始筛选"}</button>
              </div>
            </form>
            <div className="quick-prompts">
              {quickPrompts.map((prompt) => <button key={prompt} onClick={() => setQuery(prompt)}>{prompt}</button>)}
            </div>
            {activeFilterLabels.length > 0 && (
              <div className="active-filter-block">
                <span>已识别条件</span>
                <div>{activeFilterLabels.map((label) => <button key={label} onClick={() => removeFilter(label)}>{label}<X size={12} /></button>)}</div>
              </div>
            )}
          </div>

          <div className="panel progress-overview">
            <div className="panel-head">
              <div><p className="panel-kicker">02 / APPLICATION PIPELINE</p><h2>投递进度</h2></div>
              <Link href="/applications">查看全部 <ArrowRight size={14} /></Link>
            </div>
            <p className="panel-description">收藏即进入待投递，共跟踪 {applications.length} 个机会。</p>
            <div className="pipeline-overview">
              {statusColumns.map((column, index) => {
                const count = applications.filter((item) => item.status === column.key).length;
                const width = applications.length ? Math.max(5, (count / applications.length) * 100) : 5;
                return (
                  <div className="pipeline-row" key={column.key}>
                    <span className="pipeline-index">0{index + 1}</span>
                    <span className="pipeline-label">{column.label}</span>
                    <div className="pipeline-track"><span style={{ width: `${width}%`, background: column.color }} /></div>
                    <strong>{count}</strong>
                  </div>
                );
              })}
            </div>
            <div className="progress-summary">
              <div><span>收藏转投递</span><strong>{applications.length ? Math.round((appliedCount / applications.length) * 100) : 0}%</strong></div>
              <div><span>进入面试</span><strong>{applications.filter((item) => ["interview", "offer"].includes(item.status)).length}</strong></div>
              <div className="dark-stat"><span>Offer</span><strong>{applications.filter((item) => item.status === "offer").length}</strong></div>
            </div>
          </div>

          <div className="panel todo-overview">
            <div className="panel-head">
              <div><p className="panel-kicker">03 / NEXT ACTION</p><h2>最近待办 <small>{recentTodos.length} 项</small></h2></div>
              <button onClick={openCalendar}><CalendarDays size={15} />查看日历 <ArrowRight size={14} /></button>
            </div>
            <p className="panel-description">按下一步时间排序，逾期事项优先。</p>
            <div className="todo-preview-list">
              {recentTodos.slice(0, 4).map(({ application, job }) => {
                const status = statusColumns.find((column) => column.key === application.status);
                const isOverdue = new Date(application.nextActionAt || "").getTime() < renderedAt;
                return (
                  <article key={application.id}>
                    <time className={isOverdue ? "overdue" : ""} dateTime={application.nextActionAt || ""}><Clock3 size={13} />{formatTodoTime(application.nextActionAt || "", renderedAt)}</time>
                    <div><h3>{application.roleName || job.role}</h3><p>{job.company}{application.department ? ` · ${application.department}` : ""}</p></div>
                    <footer><span style={{ borderColor: status?.color }}>{status?.label}</span><Link href="/applications" aria-label={`查看 ${job.company} 的投递进度`}><ArrowRight size={14} /></Link></footer>
                  </article>
                );
              })}
              {recentTodos.length === 0 && <div className="todo-empty"><CalendarDays size={20} /><span>还没有安排下一步时间</span><p>在投递进度中编辑记录，即可设置待办。</p></div>}
            </div>
          </div>
        </section>

        <section className="panel search-preview">
          <div className="panel-head">
            <div><p className="panel-kicker">SEARCH RESULT</p><h2>匹配结果 <small>{filteredJobs.length} 个岗位</small></h2></div>
            <Link href={jobsHref}>查看全部匹配 <ArrowRight size={14} /></Link>
          </div>
          <div className="preview-table">
            {filteredJobs.slice(0, 5).map((job) => {
              const application = applications.find((item) => item.jobId === job.id && item.origin === "favorite");
              const canToggle = !application || application.status === "ready";
              const actionLabel = !application
                ? "收藏"
                : application.status === "ready"
                  ? "取消收藏"
                  : statusColumns.find((column) => column.key === application.status)?.label ?? "跟踪中";
              return (
                <article key={job.id} className="preview-job">
                  <div className="square-logo" style={{ background: job.color }}>{job.logo}</div>
                  <div><h3>{job.role}</h3><p>{job.company}</p></div>
                  <span><MapPin size={13} />{job.locations.slice(0, 2).join(" / ")}</span>
                  <span>{job.industry}</span>
                  <button className={application ? "tracked" : ""} onClick={() => toggleFavorite(job.id)} disabled={!canToggle}>
                    <Bookmark size={14} fill={application ? "currentColor" : "none"} />{actionLabel}
                  </button>
                </article>
              );
            })}
            {filteredJobs.length === 0 && <div className="empty-row">没有匹配的岗位，请减少一个筛选条件。</div>}
          </div>
        </section>
      </div>
      {calendarOpen && <PipelineCalendar month={calendarMonth} items={pipelineItems} todayKey={toDateKey(new Date(renderedAt).toISOString())} onMonthChange={setCalendarMonth} onClose={() => setCalendarOpen(false)} />}
      {toast && <div className="toast" role="status">{toast}</div>}
    </main>
  );
}

function PipelineCalendar({ month, items, todayKey, onMonthChange, onClose }: {
  month: Date;
  items: PipelineItem[];
  todayKey: string;
  onMonthChange: (month: Date) => void;
  onClose: () => void;
}) {
  const firstWeekday = new Date(month.getFullYear(), month.getMonth(), 1).getDay();
  const calendarStart = new Date(month.getFullYear(), month.getMonth(), 1 - firstWeekday);
  const days = Array.from({ length: 42 }, (_, index) => new Date(calendarStart.getFullYear(), calendarStart.getMonth(), calendarStart.getDate() + index));
  const scheduled = items.filter((item) => item.application.nextActionAt);
  const unscheduled = items.filter((item) => !item.application.nextActionAt);
  const eventsByDay = new Map<string, PipelineItem[]>();
  for (const item of scheduled) {
    const key = toDateKey(item.application.nextActionAt || "");
    if (!key) continue;
    eventsByDay.set(key, [...(eventsByDay.get(key) || []), item]);
  }
  return (
    <div className="job-modal-backdrop">
      <button className="job-modal-dismiss" aria-label="关闭流程日历" onClick={onClose} />
      <section className="pipeline-calendar-modal" role="dialog" aria-modal="true" aria-labelledby="pipeline-calendar-title">
        <header className="job-modal-head">
          <div><span>APPLICATION CALENDAR</span><strong id="pipeline-calendar-title">流程日历</strong></div>
          <button onClick={onClose} aria-label="关闭流程日历"><X size={18} /></button>
        </header>
        <div className="pipeline-calendar-toolbar">
          <div><strong>{month.getFullYear()} 年 {month.getMonth() + 1} 月</strong><span>{scheduled.length} 项已安排 · {unscheduled.length} 项待安排</span></div>
          <div>
            <button onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() - 1, 1))} aria-label="上个月"><ChevronLeft size={16} /></button>
            <button onClick={() => onMonthChange(new Date(new Date().getFullYear(), new Date().getMonth(), 1))}>今天</button>
            <button onClick={() => onMonthChange(new Date(month.getFullYear(), month.getMonth() + 1, 1))} aria-label="下个月"><ChevronRight size={16} /></button>
          </div>
        </div>
        <div className="pipeline-calendar-layout">
          <div className="pipeline-calendar">
            <div className="calendar-weekdays">{["日", "一", "二", "三", "四", "五", "六"].map((day) => <span key={day}>{day}</span>)}</div>
            <div className="calendar-days">
              {days.map((day) => {
                const key = toDateKey(day.toISOString());
                const dayEvents = eventsByDay.get(key) || [];
                const outside = day.getMonth() !== month.getMonth();
                return (
                  <div className={`${outside ? "outside" : ""} ${key === todayKey ? "today" : ""}`} key={key}>
                    <time dateTime={key}>{day.getDate()}</time>
                    {dayEvents.slice(0, 3).map(({ application, job }) => {
                      const status = statusColumns.find((column) => column.key === application.status);
                      return <Link href="/applications" key={application.id} style={{ borderLeftColor: status?.color }} title={`${job.company} · ${application.roleName || job.role}`}><strong>{job.company}</strong><span>{new Date(application.nextActionAt || "").toLocaleTimeString("zh-CN", { hour: "2-digit", minute: "2-digit", hour12: false })} · {application.roleName || job.role}</span></Link>;
                    })}
                    {dayEvents.length > 3 && <small>还有 {dayEvents.length - 3} 项</small>}
                  </div>
                );
              })}
            </div>
          </div>
          <aside className="unscheduled-applications">
            <div><AlertCircle size={15} /><strong>待安排下一步</strong><span>{unscheduled.length}</span></div>
            <p>以下记录已经进入投递流程，但尚未填写下一步时间。</p>
            <div className="unscheduled-list">
              {unscheduled.map(({ application, job }) => <Link href="/applications" key={application.id}><span>{statusColumns.find((column) => column.key === application.status)?.label}</span><strong>{application.roleName || job.role}</strong><small>{job.company}{application.department ? ` · ${application.department}` : ""}</small></Link>)}
              {unscheduled.length === 0 && <div className="calendar-all-set">所有流程记录都已安排。</div>}
            </div>
          </aside>
        </div>
      </section>
    </div>
  );
}
