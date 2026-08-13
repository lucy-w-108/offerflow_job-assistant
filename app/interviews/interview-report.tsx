import { ArrowLeft, CheckCircle2, RotateCcw, TriangleAlert } from "lucide-react";
import { InterviewSession, difficultyLabels, interviewTypeLabels } from "./interview-types";

const dimensionLabels = {
  professional: "专业能力",
  communication: "表达逻辑",
  jobFit: "岗位匹配",
  star: "STAR 完整度",
};

export default function InterviewReport({ interview, onBack, onRestart }: {
  interview: InterviewSession;
  onBack: () => void;
  onRestart: () => void;
}) {
  const report = interview.report;
  if (!report) return null;
  return (
    <section className="interview-report">
      <div className="report-toolbar"><button onClick={onBack}><ArrowLeft size={14} />返回面试列表</button><button onClick={onRestart}><RotateCcw size={14} />再练一次</button></div>
      <header className="report-hero">
        <div><p className="panel-kicker">INTERVIEW REPORT / {interviewTypeLabels[interview.type]} / {difficultyLabels[interview.difficulty]}</p><h1>{interview.job.role}</h1><span>{interview.job.company}</span></div>
        <div className="overall-score"><strong>{report.overallScore}</strong><span>/ 100</span></div>
      </header>
      {report.mode === "fallback" && <div className="report-fallback"><TriangleAlert size={16} />面试记录已保存，但 Codex 暂时不可用，本报告没有生成智能评分。</div>}
      <div className="dimension-grid">
        {Object.entries(report.dimensions).map(([key, score]) => <div key={key}><span>{dimensionLabels[key as keyof typeof dimensionLabels]}</span><strong>{score}</strong><i><b style={{ width: `${score}%` }} /></i></div>)}
      </div>
      <section className="report-summary"><span>总体评价</span><p>{report.summary}</p></section>
      <div className="report-evidence-grid">
        <section><h2><CheckCircle2 size={16} />表现亮点</h2>{report.strengths.length ? report.strengths.map((item) => <article key={`${item.title}-${item.evidence}`}><strong>{item.title}</strong><p>{item.evidence}</p></article>) : <p className="muted-report">暂无可用智能评价</p>}</section>
        <section><h2><TriangleAlert size={16} />优先改进</h2>{report.weaknesses.length ? report.weaknesses.map((item) => <article key={`${item.title}-${item.evidence}`}><strong>{item.title}</strong><p>{item.evidence}</p><small>{item.suggestion}</small></article>) : <p className="muted-report">暂无可用智能评价</p>}</section>
      </div>
      <section className="answer-review-list">
        <h2>逐题复盘</h2>
        {report.answerReviews.map((review) => (
          <details key={`${review.questionNumber}-${review.question}`}>
            <summary><span>Q{String(review.questionNumber).padStart(2, "0")}</span><strong>{review.question}</strong></summary>
            <div><h3>你的回答</h3><p>{review.answer}</p><h3>分析</h3><p>{review.assessment}</p><h3>参考改写</h3><p>{review.improvedAnswer}</p></div>
          </details>
        ))}
      </section>
      <section className="report-next-steps"><h2>下一次练习</h2>{report.nextSteps.map((step, index) => <div key={step}><span>0{index + 1}</span><p>{step}</p></div>)}</section>
    </section>
  );
}
