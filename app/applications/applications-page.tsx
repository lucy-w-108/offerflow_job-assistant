"use client";

import {
  ArrowRight,
  BriefcaseBusiness,
  CalendarClock,
  ExternalLink,
  FileText,
  MapPin,
  Pencil,
  Plus,
  Trash2,
  X,
} from "lucide-react";
import { FormEvent, useEffect, useState } from "react";
import AppHeader from "../app-header";
import SearchableSelect from "../searchable-select";
import { Application, ApplicationInput, ApplicationStatus, Job, statusColumns } from "../types";
import { useOfferData } from "../use-offer-data";

type EditorState = {
  application: Application | null;
  draft: ApplicationInput;
};

function makeDraft(job?: Job, application?: Application): ApplicationInput {
  return {
    jobId: application?.jobId || job?.id || "",
    status: application?.status || "ready",
    department: application?.department || "",
    baseLocation: application?.baseLocation || "",
    roleName: application?.roleName || job?.role || "",
    jobDescription: application?.jobDescription || "",
    notes: application?.notes || "",
    applicationUrl: application?.applicationUrl || job?.applicationUrl || "",
    nextActionAt: application?.nextActionAt?.slice(0, 16) || "",
  };
}

function safeExternalUrl(value: string) {
  try {
    const url = new URL(value);
    return url.protocol === "http:" || url.protocol === "https:" ? url.toString() : "";
  } catch {
    return "";
  }
}

export default function ApplicationsPage() {
  const {
    jobs,
    applications,
    createApplication,
    updateApplication,
    advanceApplication,
    removeApplication,
  } = useOfferData();
  const [editor, setEditor] = useState<EditorState | null>(null);
  const [saving, setSaving] = useState(false);
  const [notice, setNotice] = useState("");
  const applicationLink = editor ? safeExternalUrl(editor.draft.applicationUrl) : "";

  useEffect(() => {
    if (!editor) return;
    const previousOverflow = document.body.style.overflow;
    const closeOnEscape = (event: KeyboardEvent) => {
      if (event.key === "Escape") setEditor(null);
    };
    document.body.style.overflow = "hidden";
    window.addEventListener("keydown", closeOnEscape);
    return () => {
      document.body.style.overflow = previousOverflow;
      window.removeEventListener("keydown", closeOnEscape);
    };
  }, [editor]);

  function openNew(job?: Job) {
    const target = job || jobs[0];
    setNotice("");
    setEditor({ application: null, draft: makeDraft(target) });
  }

  function openEdit(application: Application) {
    const job = jobs.find((candidate) => candidate.id === application.jobId);
    setNotice("");
    setEditor({ application, draft: makeDraft(job, application) });
  }

  function updateDraft(updates: Partial<ApplicationInput>) {
    setEditor((current) => current ? { ...current, draft: { ...current.draft, ...updates } } : null);
  }

  function selectJob(jobId: string) {
    const job = jobs.find((candidate) => candidate.id === jobId);
    updateDraft({
      jobId,
      roleName: job?.role || "",
      baseLocation: "",
      applicationUrl: job?.applicationUrl || "",
    });
  }

  async function save(event: FormEvent) {
    event.preventDefault();
    if (!editor || !editor.draft.jobId || !editor.draft.roleName.trim()) return;
    setSaving(true);
    setNotice("");
    try {
      if (editor.application) {
        await updateApplication(editor.application.id, editor.draft);
      } else {
        await createApplication({ ...editor.draft, origin: "manual" });
      }
      setEditor(null);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "保存投递失败");
    } finally {
      setSaving(false);
    }
  }

  return (
    <main className="app-page">
      <AppHeader active="applications" />
      <div className="page-content applications-page">
        <section className="page-title-row">
          <div><p className="eyebrow"><span className="eyebrow-dot" />FROM READY TO OFFER</p><h1>投递进度</h1></div>
          <div className="application-metrics">
            <div><strong>{applications.length}</strong><span>全部投递</span></div>
            <div><strong>{applications.filter((item) => ["applied", "written", "interview", "offer"].includes(item.status)).length}</strong><span>已投递</span></div>
            <div><strong>{applications.filter((item) => item.status === "offer").length}</strong><span>Offer</span></div>
          </div>
        </section>

        <section className="full-pipeline-summary">
          {statusColumns.map((column, index) => <div key={column.key}><span>0{index + 1}</span><strong>{applications.filter((item) => item.status === column.key).length}</strong><p>{column.label}</p><i style={{ background: column.color }} /></div>)}
        </section>

        <section className="application-board">
          {statusColumns.map((column, columnIndex) => {
            const items = applications.filter((item) => item.status === column.key);
            return (
              <div className="application-column" key={column.key}>
                <header><span style={{ background: column.color }} /><h2>{column.label}</h2><strong>{items.length}</strong></header>
                <div className="application-column-body">
                  {items.map((item) => {
                    const job = jobs.find((candidate) => candidate.id === item.jobId);
                    if (!job) return null;
                    return (
                      <article className="application-card" key={item.id}>
                        <div className="application-card-top">
                          <div className="square-logo" style={{ background: job.color }}>{job.logo}</div>
                          <div className="application-card-actions">
                            <button aria-label={`新增一条 ${job.company} 投递`} onClick={() => openNew(job)} title="新增同公司投递"><Plus size={14} /></button>
                            <button aria-label={`编辑 ${job.company} 投递`} onClick={() => openEdit(item)} title="编辑投递"><Pencil size={13} /></button>
                            <button aria-label={`移除 ${job.company} 投递`} onClick={() => removeApplication(item.id)} title="删除投递"><Trash2 size={14} /></button>
                          </div>
                        </div>
                        <h3>{item.roleName || job.role}</h3>
                        <p>{job.company}{item.department ? ` · ${item.department}` : ""}</p>
                        <div className="application-card-meta">
                          <span><MapPin size={12} />{item.baseLocation || "Base 未填写"}</span>
                          {item.nextActionAt && <span><CalendarClock size={12} />下一步 {item.nextActionAt.replace("T", " ")}</span>}
                          {item.jobDescription && <span><FileText size={12} />已填写岗位 JD</span>}
                          {!item.nextActionAt && !item.jobDescription && <span><BriefcaseBusiness size={12} />{job.batch}</span>}
                        </div>
                        {columnIndex < statusColumns.length - 1 && <button className="advance-stage" onClick={() => advanceApplication(item.id)}>推进到{statusColumns[columnIndex + 1].label}<ArrowRight size={14} /></button>}
                      </article>
                    );
                  })}
                  {items.length === 0 && <div className="empty-column">暂无投递</div>}
                </div>
              </div>
            );
          })}
        </section>
      </div>

      {editor && (
        <div className="job-modal-backdrop">
          <button className="job-modal-dismiss" aria-label="关闭投递编辑器" onClick={() => setEditor(null)} />
          <form className="job-modal application-editor" role="dialog" aria-modal="true" aria-labelledby="application-editor-title" onSubmit={save}>
            <header className="job-modal-head">
              <div><span>APPLICATION RECORD</span><strong id="application-editor-title">{editor.application ? "编辑这次投递" : "新增一次投递"}</strong></div>
              <button type="button" onClick={() => setEditor(null)} aria-label="关闭投递编辑器"><X size={18} /></button>
            </header>
            <div className="application-editor-body">
              <p>同一家公司可以建立多条记录。部门、实际岗位名和 JD 会直接用于针对性模拟面试。</p>
              <div className="application-editor-grid">
                <div className="application-field is-wide"><span>公司 / 基础岗位</span><SearchableSelect ariaLabel="搜索公司或基础岗位" value={editor.draft.jobId} onChange={selectJob} options={jobs.map((job) => ({ value: job.id, label: `${job.company} · ${job.role}`, keywords: `${job.company} ${job.role} ${job.industry} ${job.locations.join(" ")}` }))} /></div>
                <div className="application-field"><span>当前阶段</span><SearchableSelect ariaLabel="搜索投递阶段" value={editor.draft.status} onChange={(value) => updateDraft({ status: value as ApplicationStatus })} options={statusColumns.map((column) => ({ value: column.key, label: column.label }))} /></div>
                <label><span>具体部门</span><input value={editor.draft.department} onChange={(event) => updateDraft({ department: event.target.value })} placeholder="例如：智能驾驶事业部" /></label>
                <label className="is-wide"><span>Base 地点</span><input value={editor.draft.baseLocation} onChange={(event) => updateDraft({ baseLocation: event.target.value })} placeholder="例如：上海 / 杭州" /></label>
                <label className="is-wide"><span>实际岗位名称</span><input value={editor.draft.roleName} onChange={(event) => updateDraft({ roleName: event.target.value })} placeholder="例如：感知算法工程师" required /></label>
                <label className="is-wide"><span>岗位 JD</span><textarea value={editor.draft.jobDescription} onChange={(event) => updateDraft({ jobDescription: event.target.value })} placeholder="粘贴岗位职责、任职要求和加分项；模拟面试会以此为主要依据。" /></label>
                <label><span>下一步时间</span><input type="datetime-local" value={editor.draft.nextActionAt || ""} onChange={(event) => updateDraft({ nextActionAt: event.target.value })} /></label>
                <label><span>备注与联系人</span><textarea className="is-compact" value={editor.draft.notes} onChange={(event) => updateDraft({ notes: event.target.value })} placeholder="内推人、招聘方、面试安排或准备重点" /></label>
              </div>
              {notice && <div className="application-editor-notice" role="alert">{notice}</div>}
            </div>
            <footer className="job-modal-actions">
              <button type="button" onClick={() => setEditor(null)}>取消</button>
              <div>
                {applicationLink && <a href={applicationLink} target="_blank" rel="noreferrer">前往投递 <ExternalLink size={14} /></a>}
                <button className="primary-action" type="submit" disabled={saving || !editor.draft.jobId || !editor.draft.roleName.trim()}>{saving ? "正在保存" : "保存投递"}</button>
              </div>
            </footer>
          </form>
        </div>
      )}
    </main>
  );
}
