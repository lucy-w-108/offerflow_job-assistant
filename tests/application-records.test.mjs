import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import test from "node:test";

const root = new URL("../", import.meta.url);

test("applications are independent records with interview context", async () => {
  const [api, page, interviewService] = await Promise.all([
    readFile(new URL("scripts/local-api.mjs", root), "utf8"),
    readFile(new URL("app/applications/applications-page.tsx", root), "utf8"),
    readFile(new URL("scripts/interview-service.mjs", root), "utf8"),
  ]);

  assert.match(api, /id TEXT PRIMARY KEY,[\s\S]*job_id TEXT NOT NULL,[\s\S]*department TEXT NOT NULL/);
  assert.match(api, /job_description TEXT NOT NULL/);
  assert.match(api, /base_location TEXT NOT NULL/);
  assert.doesNotMatch(api, /cleanText\(body\.baseLocation, 300\) \|\| job\.locations/);
  assert.match(api, /application_id TEXT NOT NULL DEFAULT ''/);
  assert.match(page, /新增一次投递/);
  assert.match(page, /具体部门/);
  assert.match(page, /Base 地点/);
  assert.match(page, /Base 未填写/);
  assert.match(page, /岗位 JD/);
  assert.match(page, /前往投递/);
  assert.match(page, /safeExternalUrl/);
  assert.doesNotMatch(page, />投递链接</);
  assert.match(interviewService, /jobDescription: job\.jobDescription/);
});

test("dropdown choices are searchable and the duplicate top action is removed", async () => {
  const [applicationsPage, interviewSetup, jobsPage, searchableSelect] = await Promise.all([
    readFile(new URL("app/applications/applications-page.tsx", root), "utf8"),
    readFile(new URL("app/interviews/interview-setup.tsx", root), "utf8"),
    readFile(new URL("app/jobs/jobs-page.tsx", root), "utf8"),
    readFile(new URL("app/searchable-select.tsx", root), "utf8"),
  ]);

  assert.doesNotMatch(applicationsPage, />新增投递</);
  assert.doesNotMatch(`${applicationsPage}${interviewSetup}`, /<select/);
  assert.match(applicationsPage, /SearchableSelect/);
  assert.match(interviewSetup, /SearchableSelect/);
  assert.match(jobsPage, /multi-filter-search/);
  assert.match(searchableSelect, /没有匹配的选项/);
});

test("dashboard surfaces next actions and the full pipeline calendar", async () => {
  const dashboard = await readFile(new URL("app/dashboard.tsx", root), "utf8");

  assert.match(dashboard, /最近待办/);
  assert.match(dashboard, /查看日历/);
  assert.match(dashboard, /流程日历/);
  assert.match(dashboard, /待安排下一步/);
  assert.match(dashboard, /nextActionAt/);
  assert.match(dashboard, /\["applied", "written", "interview", "offer"\]/);
});

test("job library paginates filtered results in groups of twenty", async () => {
  const jobsPage = await readFile(new URL("app/jobs/jobs-page.tsx", root), "utf8");

  assert.match(jobsPage, /const jobsPerPage = 20/);
  assert.match(jobsPage, /paginatedJobs = filteredJobs\.slice/);
  assert.match(jobsPage, /岗位库分页/);
  assert.match(jobsPage, /上一页/);
  assert.match(jobsPage, /下一页/);
  assert.match(jobsPage, /输入目标页码/);
  assert.match(jobsPage, /jumpToPage/);
});
