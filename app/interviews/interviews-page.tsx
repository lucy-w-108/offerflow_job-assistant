"use client";

import { useEffect, useMemo, useState } from "react";
import { ArrowRight, Clock3, History, Trash2 } from "lucide-react";
import AppHeader from "../app-header";
import { localApi } from "../types";
import { useOfferData } from "../use-offer-data";
import InterviewReport from "./interview-report";
import InterviewRoom from "./interview-room";
import InterviewSetup from "./interview-setup";
import { InterviewDifficulty, InterviewSession, InterviewType, difficultyLabels, interviewTypeLabels } from "./interview-types";

type SetupValue = {
  applicationId: string;
  type: InterviewType;
  difficulty: InterviewDifficulty;
  questionCount: number;
};

export default function InterviewsPage() {
  const { jobs, applications } = useOfferData();
  const interviewTargets = useMemo(() => applications.flatMap((application) => {
    const job = jobs.find((candidate) => candidate.id === application.jobId);
    return job ? [{ application, job }] : [];
  }), [applications, jobs]);
  const [interviews, setInterviews] = useState<InterviewSession[]>([]);
  const [selected, setSelected] = useState<InterviewSession | null>(null);
  const [setup, setSetup] = useState<SetupValue>({ applicationId: "", type: "general", difficulty: "standard", questionCount: 5 });
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState("");

  useEffect(() => {
    fetch(`${localApi}/api/interviews`).then((response) => response.json()).then((data: { interviews: InterviewSession[] }) => setInterviews(data.interviews)).catch(() => undefined);
  }, []);

  const selectedApplicationId = setup.applicationId || interviewTargets[0]?.application.id || "";

  async function request(path: string, options?: RequestInit) {
    const response = await fetch(`${localApi}${path}`, options);
    const data = await response.json() as { interview?: InterviewSession; interviews?: InterviewSession[]; error?: string; shouldFinish?: boolean };
    if (!response.ok) throw new Error(data.error || "模拟面试服务暂时不可用");
    return data;
  }

  function updateList(interview: InterviewSession) {
    setInterviews((current) => [interview, ...current.filter((item) => item.id !== interview.id)]);
  }

  async function start() {
    setBusy(true);
    setNotice("");
    try {
      const data = await request("/api/interviews", {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ ...setup, applicationId: selectedApplicationId }),
      });
      if (data.interview) {
        setSelected(data.interview);
        updateList(data.interview);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "创建面试失败");
    } finally {
      setBusy(false);
    }
  }

  async function answer(value: string, skipped = false) {
    if (!selected) return;
    setBusy(true);
    setNotice("");
    try {
      const data = await request(`/api/interviews/${encodeURIComponent(selected.id)}/answers`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ answer: value, skipped }),
      });
      if (data.interview) {
        setSelected(data.interview);
        updateList(data.interview);
      }
      if (data.shouldFinish) {
        await finish(selected.id);
      } else {
        setBusy(false);
      }
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "提交回答失败");
      setBusy(false);
    }
  }

  async function finish(sessionId = selected?.id) {
    if (!sessionId) return;
    setBusy(true);
    setNotice("面试已结束，评分官和面试教练正在并行复盘…");
    try {
      const data = await request(`/api/interviews/${encodeURIComponent(sessionId)}/finish`, { method: "POST" });
      if (data.interview) {
        setSelected(data.interview);
        updateList(data.interview);
      }
      setNotice("");
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "生成报告失败");
    } finally {
      setBusy(false);
    }
  }

  async function openInterview(interview: InterviewSession) {
    setBusy(true);
    try {
      const data = await request(`/api/interviews/${encodeURIComponent(interview.id)}`);
      if (data.interview) setSelected(data.interview);
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "读取面试失败");
    } finally {
      setBusy(false);
    }
  }

  async function removeInterview(id: string) {
    await request(`/api/interviews/${encodeURIComponent(id)}`, { method: "DELETE" });
    setInterviews((current) => current.filter((item) => item.id !== id));
    if (selected?.id === id) setSelected(null);
  }

  function restart() {
    if (selected) {
      const applicationId = selected.applicationId || applications.find((application) => application.jobId === selected.jobId)?.id || "";
      setSetup((current) => ({ ...current, applicationId, type: selected.type, difficulty: selected.difficulty, questionCount: selected.questionCount }));
    }
    setSelected(null);
  }

  const completedCount = interviews.filter((item) => item.status === "completed").length;
  const scoredInterviews = interviews.filter((item) => item.mode === "codex" && typeof item.overallScore === "number");
  const averageScore = Math.round(scoredInterviews.reduce((total, interview) => total + (interview.overallScore ?? 0), 0) / Math.max(1, scoredInterviews.length));

  return (
    <main className="app-page">
      <AppHeader active="interviews" />
      <div className="page-content interviews-page">
        <section className="page-title-row interview-title-row">
          <div><p className="eyebrow"><span className="eyebrow-dot" />CODEX INTERVIEW LAB</p><h1>模拟面试</h1></div>
          <div className="application-metrics"><div><strong>{interviews.length}</strong><span>全部练习</span></div><div><strong>{completedCount}</strong><span>已完成</span></div><div><strong>{averageScore}</strong><span>平均分</span></div></div>
        </section>

        {notice && <div className="interview-notice" role="status">{busy && <span />} {notice}</div>}

        {selected?.status === "active" ? (
          <InterviewRoom interview={selected} busy={busy} onAnswer={answer} onFinish={() => finish()} />
        ) : selected?.report ? (
          <InterviewReport interview={selected} onBack={() => setSelected(null)} onRestart={restart} />
        ) : (
          <div className="interview-home-grid">
            <InterviewSetup targets={interviewTargets} value={{ ...setup, applicationId: selectedApplicationId }} busy={busy} onChange={setSetup} onStart={start} />
            <section className="interview-history panel">
              <div className="panel-head"><div><p className="panel-kicker">02 / HISTORY</p><h2>练习记录</h2></div><History size={18} /></div>
              <div className="interview-history-list">
                {interviews.map((interview) => (
                  <article key={interview.id}>
                    <div className="square-logo" style={{ background: interview.job.color }}>{interview.job.logo}</div>
                    <div><h3>{interview.job.role}</h3><p>{interview.job.company}</p><span><Clock3 size={11} />{new Date(interview.startedAt).toLocaleString("zh-CN", { month: "2-digit", day: "2-digit", hour: "2-digit", minute: "2-digit" })} · {interviewTypeLabels[interview.type]} · {difficultyLabels[interview.difficulty]}</span></div>
                    <strong>{interview.status === "completed" ? "已完成" : `${interview.currentQuestion}/${interview.questionCount}`}</strong>
                    <button aria-label={`打开 ${interview.job.company} 面试`} onClick={() => openInterview(interview)}><ArrowRight size={14} /></button>
                    <button aria-label={`删除 ${interview.job.company} 面试`} onClick={() => removeInterview(interview.id)}><Trash2 size={13} /></button>
                  </article>
                ))}
                {interviews.length === 0 && <div className="interview-empty-state">完成第一场模拟面试后，记录会保存在这里。</div>}
              </div>
            </section>
          </div>
        )}
      </div>
    </main>
  );
}
