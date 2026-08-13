"use client";

import { ArrowDownUp, Bookmark, ChevronDown, ChevronLeft, ChevronRight, ExternalLink, MapPin, RefreshCw, Search, X } from "lucide-react";
import { FormEvent, useEffect, useMemo, useState } from "react";
import { useRouter, useSearchParams } from "next/navigation";
import AppHeader from "../app-header";
import { compactFilters, filterJobs } from "../filter-utils";
import { emptyFilters, FilterIntent, Job } from "../types";
import { useOfferData } from "../use-offer-data";

type ManualFilters = {
  industry: string[];
  companyType: string[];
  batch: string[];
  location: string[];
};

type UpdatedSort = "newest" | "oldest";

const emptyManualFilters: ManualFilters = {
  industry: [],
  companyType: [],
  batch: [],
  location: [],
};

const jobsPerPage = 20;

function unique(values: string[]) {
  return [...new Set(values.filter(Boolean))].sort((a, b) => a.localeCompare(b, "zh-CN"));
}

function splitCombined(value: string) {
  return value.split(" / ").filter(Boolean);
}

function parseAssistantFilters(raw: string | null): FilterIntent {
  if (!raw) return emptyFilters;
  try {
    const parsed = JSON.parse(raw) as Partial<FilterIntent>;
    const arrayKeys: Array<keyof Pick<FilterIntent,
      "keywords" | "excludeKeywords" | "companies" | "excludeCompanies" | "cities" |
      "graduationYears" | "degrees" | "majors" | "industries" | "companyTypes" | "batches"
    >> = [
      "keywords", "excludeKeywords", "companies", "excludeCompanies", "cities",
      "graduationYears", "degrees", "majors", "industries", "companyTypes", "batches",
    ];
    const normalized = { ...emptyFilters, ...parsed } as FilterIntent;
    for (const key of arrayKeys) {
      normalized[key] = Array.isArray(parsed[key])
        ? parsed[key].filter((value): value is string => typeof value === "string")
        : [];
    }
    if (!["required", "not_required", "any"].includes(normalized.writtenTest)) normalized.writtenTest = "any";
    if (!["relevance", "recent"].includes(normalized.sort)) normalized.sort = "relevance";
    return normalized;
  } catch {
    return emptyFilters;
  }
}

export default function JobsPage() {
  const { jobs, applications, toggleFavorite, refreshJobs } = useOfferData();
  const router = useRouter();
  const searchParams = useSearchParams();
  const [keyword, setKeyword] = useState("");
  const [filters, setFilters] = useState<ManualFilters>(emptyManualFilters);
  const [updatedSort, setUpdatedSort] = useState<UpdatedSort>("newest");
  const [isRefreshing, setIsRefreshing] = useState(false);
  const [refreshNotice, setRefreshNotice] = useState("");
  const [selectedJob, setSelectedJob] = useState<Job | null>(null);
  const [currentPage, setCurrentPage] = useState(1);
  const [pageInput, setPageInput] = useState("");
  const assistantFilters = useMemo(
    () => parseAssistantFilters(searchParams.get("assistant")),
    [searchParams],
  );
  const assistantLabels = compactFilters(assistantFilters);

  useEffect(() => {
    if (!selectedJob) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: globalThis.KeyboardEvent) => {
      if (event.key === "Escape") setSelectedJob(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [selectedJob]);

  const options = useMemo(() => ({
    industries: unique(jobs.flatMap((job) => splitCombined(job.industry))),
    companyTypes: unique(jobs.flatMap((job) => splitCombined(job.companyType))),
    batches: unique(jobs.flatMap((job) => splitCombined(job.batch))),
    locations: unique(jobs.flatMap((job) => job.locations)),
  }), [jobs]);

  const filteredJobs = useMemo(() => {
    const result = filterJobs(jobs, assistantFilters).filter((job) => {
      const searchable = `${job.company} ${job.role} ${job.major}`.toLowerCase();
      if (keyword && !searchable.includes(keyword.toLowerCase())) return false;
      if (filters.industry.length && !filters.industry.some((value) => splitCombined(job.industry).includes(value))) return false;
      if (filters.companyType.length && !filters.companyType.some((value) => splitCombined(job.companyType).includes(value))) return false;
      if (filters.batch.length && !filters.batch.some((value) => splitCombined(job.batch).includes(value))) return false;
      if (filters.location.length && !filters.location.some((value) => job.locations.includes(value))) return false;
      return true;
    });
    return result.toSorted((left, right) => {
      if (!left.updatedAt) return 1;
      if (!right.updatedAt) return -1;
      return updatedSort === "newest"
        ? right.updatedAt.localeCompare(left.updatedAt)
        : left.updatedAt.localeCompare(right.updatedAt);
    });
  }, [jobs, assistantFilters, keyword, filters, updatedSort]);
  const totalPages = Math.max(1, Math.ceil(filteredJobs.length / jobsPerPage));
  const visiblePage = Math.min(currentPage, totalPages);
  const paginatedJobs = filteredJobs.slice((visiblePage - 1) * jobsPerPage, visiblePage * jobsPerPage);
  const pageItems = paginationItems(visiblePage, totalPages);

  function toggleFilter(key: keyof ManualFilters, value: string) {
    setCurrentPage(1);
    setFilters((current) => ({
      ...current,
      [key]: current[key].includes(value)
        ? current[key].filter((item) => item !== value)
        : [...current[key], value],
    }));
  }

  function clearAllFilters() {
    setCurrentPage(1);
    setFilters(emptyManualFilters);
    setKeyword("");
    router.replace("/jobs");
  }

  async function handleRefresh() {
    setCurrentPage(1);
    setIsRefreshing(true);
    setRefreshNotice("");
    try {
      const result = await refreshJobs();
      setRefreshNotice(result.changed > 0
        ? `更新 ${result.changed} 条，当前 ${result.jobs} 条`
        : `已是最新，当前 ${result.jobs} 条`);
    } catch (error) {
      setRefreshNotice(error instanceof Error ? error.message : "岗位更新失败");
    } finally {
      setIsRefreshing(false);
    }
  }

  function jumpToPage(event: FormEvent) {
    event.preventDefault();
    const requestedPage = Number.parseInt(pageInput, 10);
    if (!Number.isFinite(requestedPage)) return;
    const targetPage = Math.min(Math.max(requestedPage, 1), totalPages);
    setCurrentPage(targetPage);
    setPageInput(String(targetPage));
  }

  const manualActiveCount = Object.values(filters).reduce((total, values) => total + values.length, 0);
  const assistantActive = searchParams.has("assistant");
  const activeCount = manualActiveCount + assistantLabels.length + (keyword ? 1 : 0);
  const selectedApplication = selectedJob
    ? applications.find((item) => item.jobId === selectedJob.id && item.origin === "favorite")
    : undefined;

  return (
    <main className="app-page">
      <AppHeader active="jobs" />
      <div className="page-content library-page">
        <section className="page-title-row">
          <div><p className="eyebrow"><span className="eyebrow-dot" />SQLite / JOB DATABASE</p><h1>岗位库</h1></div>
          <div className="database-summary">
            <button className="refresh-jobs" onClick={handleRefresh} disabled={isRefreshing}>
              <RefreshCw size={13} className={isRefreshing ? "is-spinning" : ""} />
              {isRefreshing ? "正在更新" : "刷新岗位"}
            </button>
            <div className="database-count"><strong>{filteredJobs.length}</strong><span>/ {jobs.length} 个岗位</span></div>
            <span className={refreshNotice.includes("失败") ? "refresh-notice is-error" : "refresh-notice"} role="status">{refreshNotice}</span>
          </div>
        </section>

        {assistantActive && (
          <section className="assistant-filter-context" aria-label="来自工作台的筛选条件">
            <span>来自工作台</span>
            <div>{assistantLabels.length > 0 ? assistantLabels.map((label) => <i key={label}>{label}</i>) : <i>显示全部岗位</i>}</div>
            <button onClick={() => router.replace("/jobs")}><X size={13} />移除工作台条件</button>
          </section>
        )}

        <section className="manual-filter-bar" aria-label="岗位筛选器">
          <label className="keyword-search"><Search size={17} /><input value={keyword} onChange={(event) => { setKeyword(event.target.value); setCurrentPage(1); }} placeholder="搜索公司、岗位或专业" /></label>
          <MultiSelectFilter label="行业" values={filters.industry} options={options.industries} onToggle={(value) => toggleFilter("industry", value)} onClear={() => { setFilters((current) => ({ ...current, industry: [] })); setCurrentPage(1); }} />
          <MultiSelectFilter label="公司性质" values={filters.companyType} options={options.companyTypes} onToggle={(value) => toggleFilter("companyType", value)} onClear={() => { setFilters((current) => ({ ...current, companyType: [] })); setCurrentPage(1); }} />
          <MultiSelectFilter label="批次" values={filters.batch} options={options.batches} onToggle={(value) => toggleFilter("batch", value)} onClear={() => { setFilters((current) => ({ ...current, batch: [] })); setCurrentPage(1); }} />
          <MultiSelectFilter label="工作地点" values={filters.location} options={options.locations} onToggle={(value) => toggleFilter("location", value)} onClear={() => { setFilters((current) => ({ ...current, location: [] })); setCurrentPage(1); }} />
          <button className="updated-sort" onClick={() => { setUpdatedSort((current) => current === "newest" ? "oldest" : "newest"); setCurrentPage(1); }} aria-label={`更新时间排序，当前${updatedSort === "newest" ? "最新优先" : "最早优先"}`}>
            <ArrowDownUp size={14} /><span>更新时间</span><strong>{updatedSort === "newest" ? "最新优先" : "最早优先"}</strong>
          </button>
          <button className="clear-filter" disabled={activeCount === 0 && !assistantActive} onClick={clearAllFilters}><X size={14} />清空 {activeCount || ""}</button>
        </section>

        <section className="job-database">
          <div className="database-header">
            <span>公司 / 岗位</span><span>行业</span><span>公司性质</span><span>批次</span><span>工作地点</span><span>截止时间</span><span>操作</span>
          </div>
          {paginatedJobs.map((job) => {
            const application = applications.find((item) => item.jobId === job.id && item.origin === "favorite");
            const canToggle = !application || application.status === "ready";
            const actionLabel = !application
              ? "收藏"
              : application.status === "ready"
                ? "取消收藏"
                : "跟踪中";
            return (
              <article className="database-row" key={job.id}>
                <button className="database-row-open" aria-label={`查看 ${job.company} ${job.role} 的完整岗位信息`} onClick={() => setSelectedJob(job)} />
                <div className="database-job"><div className="square-logo" style={{ background: job.color }}>{job.logo}</div><div><h2>{job.role}</h2><p>{job.company}</p></div></div>
                <span>{job.industry}</span>
                <span>{job.companyType}</span>
                <span>{job.batch}</span>
                <span className="locations"><MapPin size={13} />{job.locations.join(" / ")}</span>
                <span>{job.deadline}<small>更新 {job.updatedAt.slice(0, 10)}</small></span>
                <button className={application ? "tracked database-favorite" : "database-favorite"} onClick={() => toggleFavorite(job.id)} disabled={!canToggle}><Bookmark size={14} fill={application ? "currentColor" : "none"} />{actionLabel}</button>
              </article>
            );
          })}
          {filteredJobs.length === 0 && <div className="empty-row">没有符合当前筛选条件的岗位。</div>}
        </section>
        {filteredJobs.length > 0 && (
          <nav className="job-pagination" aria-label="岗位库分页">
            <span>第 {(visiblePage - 1) * jobsPerPage + 1}–{Math.min(visiblePage * jobsPerPage, filteredJobs.length)} 条，共 {filteredJobs.length} 条</span>
            <div className="pagination-pages">
              <button disabled={visiblePage === 1} onClick={() => setCurrentPage(visiblePage - 1)} aria-label="上一页"><ChevronLeft size={14} /></button>
              {pageItems.map((item, index) => item === "ellipsis"
                ? <i key={`ellipsis-${index}`}>…</i>
                : <button className={item === visiblePage ? "active" : ""} aria-current={item === visiblePage ? "page" : undefined} key={item} onClick={() => setCurrentPage(item)}>{item}</button>)}
              <button disabled={visiblePage === totalPages} onClick={() => setCurrentPage(visiblePage + 1)} aria-label="下一页"><ChevronRight size={14} /></button>
            </div>
            <div className="pagination-meta">
              <strong>{visiblePage} / {totalPages} 页</strong>
              <form onSubmit={jumpToPage}>
                <label>跳至 <input type="number" min="1" max={totalPages} inputMode="numeric" value={pageInput} onChange={(event) => setPageInput(event.target.value)} aria-label="输入目标页码" /> 页</label>
                <button type="submit" disabled={!pageInput}>跳转</button>
              </form>
            </div>
          </nav>
        )}
      </div>
      {selectedJob && (
        <div className="job-modal-backdrop">
          <button className="job-modal-dismiss" aria-label="关闭岗位详情" onClick={() => setSelectedJob(null)} />
          <section className="job-modal" role="dialog" aria-modal="true" aria-labelledby="job-modal-title">
            <header className="job-modal-head">
              <div><span>完整岗位信息</span><strong>{selectedJob.company}</strong></div>
              <button onClick={() => setSelectedJob(null)} aria-label="关闭岗位详情"><X size={18} /></button>
            </header>
            <div className="job-modal-body">
              <div className="job-detail-hero">
                <div className="square-logo" style={{ background: selectedJob.color }}>{selectedJob.logo}</div>
                <div><p>{selectedJob.companyType} · {selectedJob.industry}</p><h2 id="job-modal-title">{selectedJob.role}</h2></div>
              </div>
              <dl className="job-detail-grid">
                <div><dt>公司名称</dt><dd>{selectedJob.company}</dd></div>
                <div><dt>招聘批次</dt><dd>{selectedJob.batch}</dd></div>
                <div><dt>截止时间</dt><dd>{selectedJob.deadline}</dd></div>
                <div className="is-wide"><dt>工作地点</dt><dd>{selectedJob.locations.length ? selectedJob.locations.join(" / ") : "未明确"}</dd></div>
                <div><dt>更新时间</dt><dd>{selectedJob.updatedAt || "未明确"}</dd></div>
                <div className="is-wide"><dt>专业要求</dt><dd>{selectedJob.major}</dd></div>
                <div><dt>届次</dt><dd>{selectedJob.graduationYears.length ? selectedJob.graduationYears.join(" / ") : "未明确"}</dd></div>
                <div><dt>学历要求</dt><dd>{selectedJob.degree}</dd></div>
                <div><dt>笔试情况</dt><dd>{selectedJob.writtenTest ? "有笔试" : "未标明有笔试"}</dd></div>
                <div><dt>数据来源</dt><dd>{selectedJob.source === "feishu" ? "飞书多维表格" : selectedJob.source || "本地岗位库"}</dd></div>
              </dl>
            </div>
            <footer className="job-modal-actions">
              <button className={selectedApplication ? "modal-favorite is-tracked" : "modal-favorite"} disabled={Boolean(selectedApplication && selectedApplication.status !== "ready")} onClick={() => toggleFavorite(selectedJob.id)}>
                <Bookmark size={15} fill={selectedApplication ? "currentColor" : "none"} />
                {!selectedApplication ? "收藏岗位" : selectedApplication.status === "ready" ? "取消收藏" : "已在投递进度中"}
              </button>
              <div>
                {selectedJob.announcementUrl && <a href={selectedJob.announcementUrl} target="_blank" rel="noreferrer">查看公告 <ExternalLink size={14} /></a>}
                {selectedJob.applicationUrl && <a className="primary-link" href={selectedJob.applicationUrl} target="_blank" rel="noreferrer">前往投递 <ExternalLink size={14} /></a>}
              </div>
            </footer>
          </section>
        </div>
      )}
    </main>
  );
}

function paginationItems(current: number, total: number): Array<number | "ellipsis"> {
  if (total <= 7) return Array.from({ length: total }, (_, index) => index + 1);
  const pages = new Set([1, total, current - 1, current, current + 1]);
  const sorted = [...pages].filter((page) => page >= 1 && page <= total).sort((left, right) => left - right);
  const items: Array<number | "ellipsis"> = [];
  for (const page of sorted) {
    const previous = items.at(-1);
    if (typeof previous === "number" && page - previous > 1) items.push("ellipsis");
    items.push(page);
  }
  return items;
}

function MultiSelectFilter({ label, values, options, onToggle, onClear }: {
  label: string;
  values: string[];
  options: string[];
  onToggle: (value: string) => void;
  onClear: () => void;
}) {
  const [query, setQuery] = useState("");
  const selectedLabel = values.length === 0 ? "全部" : values.length === 1 ? values[0] : `已选 ${values.length} 项`;
  const filteredOptions = options.filter((option) => option.toLocaleLowerCase("zh-CN").includes(query.trim().toLocaleLowerCase("zh-CN")));
  return (
    <details className="filter-select multi-filter">
      <summary><span>{label}</span><strong>{selectedLabel}</strong><ChevronDown size={14} /></summary>
      <div className="multi-filter-menu">
        <div className="multi-filter-menu-head"><span>{label}（可多选）</span><button type="button" disabled={values.length === 0} onClick={onClear}>清除此项</button></div>
        <label className="multi-filter-search"><Search size={13} /><input value={query} onChange={(event) => setQuery(event.target.value)} placeholder={`搜索${label}`} aria-label={`搜索${label}选项`} /></label>
        <div className="multi-filter-options">
          {filteredOptions.map((option) => (
            <label key={option}>
              <input type="checkbox" checked={values.includes(option)} onChange={() => onToggle(option)} />
              <span>{option}</span>
            </label>
          ))}
          {filteredOptions.length === 0 && <p className="multi-filter-empty">没有匹配的选项</p>}
        </div>
      </div>
    </details>
  );
}
