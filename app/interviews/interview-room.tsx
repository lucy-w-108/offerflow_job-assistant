"use client";

import { KeyboardEvent, useMemo, useState } from "react";
import { ArrowRight, Mic, MicOff, SkipForward, Square, Volume2 } from "lucide-react";
import { InterviewSession, difficultyLabels, interviewTypeLabels } from "./interview-types";
import { useSpeechInterview } from "./use-speech-interview";

export default function InterviewRoom({ interview, busy, onAnswer, onFinish }: {
  interview: InterviewSession;
  busy: boolean;
  onAnswer: (answer: string, skipped?: boolean) => void;
  onFinish: () => void;
}) {
  const [answer, setAnswer] = useState("");
  const speech = useSpeechInterview();
  const currentQuestion = useMemo(
    () => [...(interview.messages ?? [])].reverse().find((message) => message.role === "interviewer")?.content ?? "",
    [interview.messages],
  );
  const answeredCount = interview.messages?.filter((message) => message.role === "candidate").length ?? 0;

  function submit() {
    if (!answer.trim() || busy) return;
    speech.stop();
    onAnswer(answer.trim());
    setAnswer("");
  }

  function handleKey(event: KeyboardEvent<HTMLTextAreaElement>) {
    if ((event.metaKey || event.ctrlKey) && event.key === "Enter") submit();
  }

  return (
    <section className="interview-room">
      <header className="interview-room-head">
        <div>
          <p className="panel-kicker">LIVE INTERVIEW / {interviewTypeLabels[interview.type]}</p>
          <h2>{interview.job.company} · {interview.job.role}</h2>
        </div>
        <div><span>{difficultyLabels[interview.difficulty]}</span><strong>{interview.currentQuestion} / {interview.questionCount}</strong></div>
      </header>
      <div className="interview-progress"><span style={{ width: `${Math.min(100, (interview.currentQuestion / interview.questionCount) * 100)}%` }} /></div>

      <div className="interview-room-grid">
        <div className="interview-conversation">
          <div className="interviewer-question">
            <div className="question-number">Q{String(interview.currentQuestion).padStart(2, "0")}</div>
            <div><span>INTERVIEWER</span><h1>{currentQuestion}</h1></div>
            <button onClick={() => speech.speak(currentQuestion)} aria-label="朗读当前问题"><Volume2 size={18} /></button>
          </div>

          <div className="answer-composer">
            <label htmlFor="interview-answer">你的回答</label>
            <textarea id="interview-answer" value={answer} onChange={(event) => setAnswer(event.target.value)} onKeyDown={handleKey} disabled={busy} placeholder="组织好思路后开始回答；建议包含背景、行动和结果。" />
            <div className="answer-toolbar">
              <div>
                {speech.isSupported ? (
                  <button className={speech.isListening ? "voice-button is-listening" : "voice-button"} onClick={() => speech.isListening ? speech.stop() : speech.start(setAnswer)} disabled={busy}>
                    {speech.isListening ? <MicOff size={15} /> : <Mic size={15} />}{speech.isListening ? "停止录音" : "语音输入"}
                  </button>
                ) : <span>当前浏览器不支持语音转写</span>}
                <span>⌘ / Ctrl + Enter 提交</span>
              </div>
              <button className="submit-answer" onClick={submit} disabled={!answer.trim() || busy}>{busy ? "面试官思考中" : "提交回答"}<ArrowRight size={15} /></button>
            </div>
          </div>
        </div>

        <aside className="interview-sidebar">
          <div><span>已回答</span><strong>{answeredCount}</strong><small>题</small></div>
          <div className="interview-context"><span>岗位背景</span><p>{interview.job.industry}</p><p>{interview.job.locations.join(" / ")}</p><p>{interview.job.major}</p></div>
          <button disabled={busy} onClick={() => onAnswer("", true)}><SkipForward size={14} />跳过此题</button>
          <button disabled={busy || answeredCount === 0} onClick={onFinish}><Square size={13} />提前结束并复盘</button>
          {interview.mode === "fallback" && <p className="interview-mode-notice">Codex 暂未连接，本场正在使用本地题库。</p>}
        </aside>
      </div>
    </section>
  );
}
