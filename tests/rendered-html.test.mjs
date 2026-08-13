import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

async function render() {
  const serverUrl = new URL("../dist/server/index.js", import.meta.url);
  serverUrl.searchParams.set("test", `${process.pid}-${Date.now()}`);
  const { default: handleRequest } = await import(serverUrl.href);
  return handleRequest(
    new Request("http://localhost/", { headers: { accept: "text/html" } }),
  );
}

test("server-renders the OfferFlow dashboard shell", async () => {
  const response = await render();
  assert.equal(response.status, 200);
  const html = await response.text();
  assert.match(html, /<title>OfferFlow · 本地求职工作台<\/title>/i);
  assert.match(html, /OfferFlow/);
  assert.match(html, /筛选助手/);
  assert.match(html, /投递进度/);
  assert.match(html, /查看全部匹配/);
  assert.match(html, /assistant=/);
  assert.doesNotMatch(html, /2027届/);
  assert.doesNotMatch(html, /codex-preview/);
  assert.doesNotMatch(html, /Your site is taking shape/);
});

test("server-renders jobs, applications, and interviews pages", async () => {
  const serverUrl = new URL("../dist/server/index.js", import.meta.url);
  serverUrl.searchParams.set("pages", `${process.pid}-${Date.now()}`);
  const { default: handleRequest } = await import(serverUrl.href);
  const [jobsResponse, applicationsResponse, interviewsResponse] = await Promise.all([
    handleRequest(new Request("http://localhost/jobs", { headers: { accept: "text/html" } })),
    handleRequest(new Request("http://localhost/applications", { headers: { accept: "text/html" } })),
    handleRequest(new Request("http://localhost/interviews", { headers: { accept: "text/html" } })),
  ]);
  assert.equal(jobsResponse.status, 200);
  assert.equal(applicationsResponse.status, 200);
  assert.equal(interviewsResponse.status, 200);
  const jobsHtml = await jobsResponse.text();
  assert.match(jobsHtml, /SQLite \/ JOB DATABASE/);
  assert.match(jobsHtml, /刷新岗位/);
  assert.match(jobsHtml, /最新优先/);
  assert.match(jobsHtml, /行业(?:<!-- -->)?（可多选）/);
  assert.match(jobsHtml, /工作地点(?:<!-- -->)?（可多选）/);
  assert.match(jobsHtml, /截止时间/);
  assert.doesNotMatch(jobsHtml, /届次 \/ 学历/);
  const applicationsHtml = await applicationsResponse.text();
  assert.match(applicationsHtml, /FROM READY TO OFFER/);
  assert.doesNotMatch(applicationsHtml, /已收藏/);
  const interviewsHtml = await interviewsResponse.text();
  assert.match(interviewsHtml, /CODEX INTERVIEW LAB/);
  assert.match(interviewsHtml, /创建模拟面试/);
  assert.match(interviewsHtml, /练习记录/);
});

test("keeps private source configuration out of committed files", async () => {
  const [example, jobs] = await Promise.all([
    readFile(new URL("../.env.example", import.meta.url), "utf8"),
    readFile(new URL("../data/jobs.sample.json", import.meta.url), "utf8"),
  ]);
  assert.match(example, /FEISHU_BASE_URL=$/m);
  assert.doesNotMatch(example, /feishu\.cn\/base\//);
  assert.doesNotMatch(jobs, /feishu\.cn\/base\//);
});

test("includes an accessible full job detail dialog", async () => {
  const source = await readFile(new URL("../app/jobs/jobs-page.tsx", import.meta.url), "utf8");
  assert.match(source, /role="dialog"/);
  assert.match(source, /完整岗位信息/);
  assert.match(source, /前往投递/);
});

test("configures Codex SDK interview agents and repo skill", async () => {
  const [service, skill, evaluator, packageJson] = await Promise.all([
    readFile(new URL("../scripts/interview-service.mjs", import.meta.url), "utf8"),
    readFile(new URL("../.agents/skills/mock-interview/SKILL.md", import.meta.url), "utf8"),
    readFile(new URL("../.codex/agents/interview-evaluator.toml", import.meta.url), "utf8"),
    readFile(new URL("../package.json", import.meta.url), "utf8"),
  ]);
  assert.match(service, /@openai\/codex-sdk/);
  assert.match(service, /Spawn the interview_evaluator subagent/);
  assert.match(service, /Spawn the interview_coach subagent/);
  assert.match(skill, /name: mock-interview/);
  assert.match(evaluator, /name = "interview_evaluator"/);
  assert.match(packageJson, /@openai\/codex-sdk/);
});
