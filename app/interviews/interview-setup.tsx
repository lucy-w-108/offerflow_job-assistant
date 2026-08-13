import { ArrowRight, BriefcaseBusiness } from "lucide-react";
import { Application, Job } from "../types";
import SearchableSelect from "../searchable-select";
import { InterviewDifficulty, InterviewType, difficultyLabels, interviewTypeLabels } from "./interview-types";

type SetupValue = {
  applicationId: string;
  type: InterviewType;
  difficulty: InterviewDifficulty;
  questionCount: number;
};

export type InterviewTarget = {
  application: Application;
  job: Job;
};

export default function InterviewSetup({ targets, value, busy, onChange, onStart }: {
  targets: InterviewTarget[];
  value: SetupValue;
  busy: boolean;
  onChange: (value: SetupValue) => void;
  onStart: () => void;
}) {
  return (
    <section className="interview-setup panel">
      <div className="panel-head">
        <div><p className="panel-kicker">01 / PREPARE</p><h2>创建模拟面试</h2></div>
        <span className="agent-state"><span />Codex SDK</span>
      </div>
      <p className="panel-description">选择一次具体投递，面试官会优先结合该部门、实际岗位名与 JD 逐题追问。</p>

      {targets.length > 0 ? (
        <div className="interview-setup-grid">
          <div className="interview-field is-wide">
            <span>目标岗位</span>
            <SearchableSelect ariaLabel="搜索目标投递" value={value.applicationId} onChange={(applicationId) => onChange({ ...value, applicationId })} options={targets.map(({ application, job }) => ({ value: application.id, label: `${job.company} · ${application.department ? `${application.department} · ` : ""}${application.roleName || job.role}`, keywords: `${job.company} ${application.department} ${application.roleName} ${job.role}` }))} />
          </div>
          <div className="interview-field">
            <span>面试类型</span>
            <SearchableSelect ariaLabel="搜索面试类型" value={value.type} onChange={(type) => onChange({ ...value, type: type as InterviewType })} options={Object.entries(interviewTypeLabels).map(([key, label]) => ({ value: key, label }))} />
          </div>
          <div className="interview-field">
            <span>难度</span>
            <SearchableSelect ariaLabel="搜索面试难度" value={value.difficulty} onChange={(difficulty) => onChange({ ...value, difficulty: difficulty as InterviewDifficulty })} options={Object.entries(difficultyLabels).map(([key, label]) => ({ value: key, label }))} />
          </div>
          <fieldset className="interview-count is-wide">
            <legend>题目数量</legend>
            {[5, 8, 10].map((count) => <button className={value.questionCount === count ? "active" : ""} key={count} type="button" onClick={() => onChange({ ...value, questionCount: count })}>{count} 题</button>)}
          </fieldset>
          <button className="start-interview is-wide" disabled={!value.applicationId || busy} onClick={onStart}>
            <BriefcaseBusiness size={16} />{busy ? "面试官正在准备" : "开始模拟面试"}<ArrowRight size={16} />
          </button>
        </div>
      ) : (
        <div className="interview-empty-state">请先收藏岗位或新增一条投递记录，再开始针对性模拟面试。</div>
      )}
    </section>
  );
}
