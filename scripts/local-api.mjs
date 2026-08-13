import { spawn } from "node:child_process";
import { randomUUID } from "node:crypto";
import { mkdirSync, readFileSync } from "node:fs";
import { createServer } from "node:http";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";
import {
  continueInterview,
  fallbackInterviewTurn,
  fallbackReport,
  generateInterviewReport,
  startInterview,
} from "./interview-service.mjs";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const dataDir = join(root, "data");
mkdirSync(dataDir, { recursive: true });

const db = new DatabaseSync(join(dataDir, "offer-coming.db"));
db.exec(`
  CREATE TABLE IF NOT EXISTS jobs (
    id TEXT PRIMARY KEY,
    company TEXT NOT NULL,
    role TEXT NOT NULL,
    locations TEXT NOT NULL,
    graduation_years TEXT NOT NULL,
    degree TEXT NOT NULL,
    major TEXT NOT NULL,
    industry TEXT NOT NULL,
    company_type TEXT NOT NULL,
    batch TEXT NOT NULL,
    written_test INTEGER NOT NULL,
    deadline TEXT NOT NULL,
    updated_at TEXT NOT NULL,
    logo TEXT NOT NULL,
    color TEXT NOT NULL,
    source TEXT NOT NULL DEFAULT 'sample',
    source_record_id TEXT NOT NULL DEFAULT '',
    announcement_url TEXT NOT NULL DEFAULT '',
    application_url TEXT NOT NULL DEFAULT ''
  )
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS applications (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    origin TEXT NOT NULL DEFAULT 'manual',
    status TEXT NOT NULL,
    department TEXT NOT NULL DEFAULT '',
    base_location TEXT NOT NULL DEFAULT '',
    role_name TEXT NOT NULL DEFAULT '',
    job_description TEXT NOT NULL DEFAULT '',
    notes TEXT NOT NULL DEFAULT '',
    application_url TEXT NOT NULL DEFAULT '',
    applied_at TEXT,
    next_action_at TEXT,
    created_at TEXT NOT NULL,
    updated_at TEXT NOT NULL
  )
`);
const applicationColumns = db.prepare("PRAGMA table_info(applications)").all();
if (!applicationColumns.some((column) => column.name === "id")) {
  db.exec("BEGIN");
  try {
    db.exec(`
      CREATE TABLE applications_v2 (
        id TEXT PRIMARY KEY,
        job_id TEXT NOT NULL,
        origin TEXT NOT NULL DEFAULT 'manual',
        status TEXT NOT NULL,
        department TEXT NOT NULL DEFAULT '',
        base_location TEXT NOT NULL DEFAULT '',
        role_name TEXT NOT NULL DEFAULT '',
        job_description TEXT NOT NULL DEFAULT '',
        notes TEXT NOT NULL DEFAULT '',
        application_url TEXT NOT NULL DEFAULT '',
        applied_at TEXT,
        next_action_at TEXT,
        created_at TEXT NOT NULL,
        updated_at TEXT NOT NULL
      )
    `);
    db.exec(`
      INSERT INTO applications_v2 (
        id, job_id, origin, status, department, base_location, role_name, job_description,
        notes, application_url, applied_at, next_action_at, created_at, updated_at
      )
      SELECT
        lower(hex(randomblob(16))), legacy.job_id, 'favorite',
        CASE WHEN legacy.status = 'saved' THEN 'ready' ELSE legacy.status END,
        '', '', COALESCE(jobs.role, ''), '', legacy.notes,
        COALESCE(jobs.application_url, ''), legacy.applied_at, legacy.next_action_at,
        legacy.updated_at, legacy.updated_at
      FROM applications AS legacy
      LEFT JOIN jobs ON jobs.id = legacy.job_id
    `);
    db.exec("DROP TABLE applications");
    db.exec("ALTER TABLE applications_v2 RENAME TO applications");
    db.exec("COMMIT");
  } catch (error) {
    db.exec("ROLLBACK");
    throw error;
  }
}
const currentApplicationColumns = db.prepare("PRAGMA table_info(applications)").all();
if (!currentApplicationColumns.some((column) => column.name === "base_location")) {
  db.exec("ALTER TABLE applications ADD COLUMN base_location TEXT NOT NULL DEFAULT ''");
}
db.exec(`
  CREATE TABLE IF NOT EXISTS sync_state (
    source_fingerprint TEXT PRIMARY KEY,
    last_source_updated_at TEXT NOT NULL DEFAULT '',
    last_successful_sync_at TEXT NOT NULL DEFAULT '',
    last_mode TEXT NOT NULL DEFAULT 'full',
    last_fetched_count INTEGER NOT NULL DEFAULT 0,
    last_changed_count INTEGER NOT NULL DEFAULT 0
  )
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS interview_sessions (
    id TEXT PRIMARY KEY,
    job_id TEXT NOT NULL,
    application_id TEXT NOT NULL DEFAULT '',
    job_snapshot TEXT NOT NULL,
    codex_thread_id TEXT NOT NULL DEFAULT '',
    type TEXT NOT NULL,
    difficulty TEXT NOT NULL,
    question_count INTEGER NOT NULL,
    current_question INTEGER NOT NULL DEFAULT 1,
    status TEXT NOT NULL DEFAULT 'active',
    mode TEXT NOT NULL DEFAULT 'codex',
    started_at TEXT NOT NULL,
    completed_at TEXT
  )
`);
const interviewSessionColumns = db.prepare("PRAGMA table_info(interview_sessions)").all();
if (!interviewSessionColumns.some((column) => column.name === "application_id")) {
  db.exec("ALTER TABLE interview_sessions ADD COLUMN application_id TEXT NOT NULL DEFAULT ''");
}
db.exec(`
  CREATE TABLE IF NOT EXISTS interview_messages (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    session_id TEXT NOT NULL,
    role TEXT NOT NULL,
    content TEXT NOT NULL,
    sequence INTEGER NOT NULL,
    created_at TEXT NOT NULL
  )
`);
db.exec(`
  CREATE TABLE IF NOT EXISTS interview_reports (
    session_id TEXT PRIMARY KEY,
    report_json TEXT NOT NULL,
    mode TEXT NOT NULL DEFAULT 'codex',
    created_at TEXT NOT NULL
  )
`);
db.exec("CREATE INDEX IF NOT EXISTS idx_jobs_industry ON jobs(industry)");
db.exec("CREATE INDEX IF NOT EXISTS idx_jobs_company_type ON jobs(company_type)");
db.exec("CREATE INDEX IF NOT EXISTS idx_jobs_batch ON jobs(batch)");
db.exec("CREATE INDEX IF NOT EXISTS idx_applications_status ON applications(status)");
db.exec("CREATE INDEX IF NOT EXISTS idx_applications_job_id ON applications(job_id)");
db.exec("CREATE UNIQUE INDEX IF NOT EXISTS idx_applications_favorite_job ON applications(job_id) WHERE origin = 'favorite'");
db.exec("CREATE INDEX IF NOT EXISTS idx_interview_sessions_started_at ON interview_sessions(started_at)");
db.exec("CREATE INDEX IF NOT EXISTS idx_interview_messages_session_sequence ON interview_messages(session_id, sequence)");
db.prepare("UPDATE applications SET status = 'ready' WHERE status = 'saved'").run();

const seedJobs = JSON.parse(readFileSync(join(root, "data", "jobs.sample.json"), "utf8"));
const upsertJob = db.prepare(`
  INSERT INTO jobs (
    id, company, role, locations, graduation_years, degree, major, industry,
    company_type, batch, written_test, deadline, updated_at, logo, color
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
  ON CONFLICT(id) DO UPDATE SET
    company = excluded.company,
    role = excluded.role,
    locations = excluded.locations,
    graduation_years = excluded.graduation_years,
    degree = excluded.degree,
    major = excluded.major,
    industry = excluded.industry,
    company_type = excluded.company_type,
    batch = excluded.batch,
    written_test = excluded.written_test,
    deadline = excluded.deadline,
    updated_at = excluded.updated_at,
    logo = excluded.logo,
    color = excluded.color
`);
const existingJobCount = db.prepare("SELECT COUNT(*) AS count FROM jobs").get().count;
if (existingJobCount === 0) {
  for (const job of seedJobs) {
    upsertJob.run(
      job.id,
      job.company,
      job.role,
      JSON.stringify(job.locations),
      JSON.stringify(job.graduationYears),
      job.degree,
      job.major,
      job.industry,
      job.companyType,
      job.batch,
      job.writtenTest ? 1 : 0,
      job.deadline,
      job.updatedAt,
      job.logo,
      job.color,
    );
  }
}
db.exec("PRAGMA optimize");

const allowedStatuses = new Set(["ready", "applied", "written", "interview", "offer"]);
const allowedInterviewTypes = new Set(["general", "hr", "technical", "behavioral"]);
const allowedDifficulties = new Set(["basic", "standard", "advanced"]);
const allowedQuestionCounts = new Set([5, 8, 10]);
const filterSchemaPath = join(root, "schemas", "job-filter.schema.json");
const filterSchema = JSON.parse(readFileSync(filterSchemaPath, "utf8"));
let refreshPromise = null;
const activeInterviewTurns = new Set();

function send(response, status, data) {
  response.writeHead(status, {
    "Content-Type": "application/json; charset=utf-8",
    "Access-Control-Allow-Origin": "http://localhost:3000",
    "Access-Control-Allow-Methods": "GET,POST,PATCH,DELETE,OPTIONS",
    "Access-Control-Allow-Headers": "Content-Type",
  });
  response.end(JSON.stringify(data));
}

async function readBody(request) {
  let body = "";
  for await (const chunk of request) {
    body += chunk;
    if (body.length > 32_000) throw new Error("Request body too large");
  }
  return body ? JSON.parse(body) : {};
}

function fallbackParse(query) {
  const cities = ["北京", "上海", "杭州", "深圳", "广州", "成都", "武汉", "南京", "西安", "苏州", "合肥", "宁波", "东莞", "南昌"].filter((city) => query.includes(city));
  const keywordPool = ["算法", "嵌入式", "软件", "硬件", "数据", "产品", "机械", "材料", "人工智能", "云计算", "视觉"];
  const keywords = keywordPool.filter((keyword) => query.includes(keyword));
  const years = (query.match(/20\d{2}届?/g) ?? []).map((year) => year.endsWith("届") ? year : `${year}届`);
  const industries = [];
  const aliases = {
    "IT/互联网/游戏": ["互联网", "游戏", "IT"],
    "通信/电子/半导体": ["半导体", "通信", "芯片", "电子"],
    "新能源": ["新能源", "储能"],
    "智能硬件": ["智能硬件", "机器人"],
    "医疗/医药/生物": ["医疗", "医药", "生物"],
    "汽车制造/维修/零配件": ["汽车", "智驾", "智能驾驶"]
  };
  for (const [industry, words] of Object.entries(aliases)) {
    if (words.some((word) => query.includes(word))) industries.push(industry);
  }
  return {
    keywords,
    excludeKeywords: [],
    companies: [],
    excludeCompanies: [],
    cities,
    graduationYears: years,
    degrees: ["博士", "硕士", "本科"].filter((degree) => query.includes(degree)),
    majors: [],
    industries,
    companyTypes: query.includes("国企") ? ["央国企"] : [],
    batches: ["秋招提前批", "秋招专场", "实习", "春招专场"].filter((batch) => query.includes(batch.replace("专场", ""))),
    writtenTest: /不要笔试|无笔试|免笔试/.test(query) ? "not_required" : /有笔试|需要笔试/.test(query) ? "required" : "any",
    sort: /最新|最近更新/.test(query) ? "recent" : "relevance",
    summary: "已使用本地规则解析筛选条件"
  };
}

function runCodex(query) {
  const options = [
    "工作地点可使用常见中国城市名。",
    "届次统一写为 2027届 这样的格式。",
    "行业优先规范为：IT/互联网/游戏、通信/电子/半导体、新能源、智能硬件、医疗/医药/生物、汽车制造/维修/零配件。",
    "企业性质优先规范为：央国企、民企、外企、事业单位。",
    "批次优先规范为：秋招提前批、秋招专场、实习、春招专场。",
  ].join("\n");
  const prompt = [
    "你是 OfferFlow 的岗位筛选意图解析器。",
    "把用户的中文自然语言转换为给定 JSON Schema，不要执行任何命令，不要补充用户没有表达的限制。",
    "负向条件放在 excludeKeywords 或 excludeCompanies 中。没有值的数组必须返回空数组。",
    options,
    `用户输入：${query}`,
  ].join("\n");

  return new Promise((resolve, reject) => {
    const child = spawn("codex", [
      "exec",
      "--ephemeral",
      "--sandbox", "read-only",
      "--skip-git-repo-check",
      "--output-schema", filterSchemaPath,
      prompt,
    ], {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });

    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("Codex request timed out"));
    }, 90_000);

    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error(stderr || `Codex exited with ${code}`));
      try {
        resolve(JSON.parse(stdout.trim()));
      } catch {
        reject(new Error("Codex returned invalid JSON"));
      }
    });
  });
}

function normalizeFilters(value) {
  const normalized = {};
  for (const key of filterSchema.required) normalized[key] = value[key];
  return normalized;
}

function rowToJob(row) {
  return {
    id: row.id,
    company: row.company,
    role: row.role,
    locations: JSON.parse(row.locations),
    graduationYears: JSON.parse(row.graduation_years),
    degree: row.degree,
    major: row.major,
    industry: row.industry,
    companyType: row.company_type,
    batch: row.batch,
    writtenTest: Boolean(row.written_test),
    deadline: row.deadline,
    updatedAt: row.updated_at,
    logo: row.logo,
    color: row.color,
    source: row.source,
    announcementUrl: row.announcement_url,
    applicationUrl: row.application_url,
  };
}

function getJob(jobId) {
  const row = db.prepare(`
    SELECT id, company, role, locations, graduation_years, degree, major,
           industry, company_type, batch, written_test, deadline,
           updated_at, logo, color, source, announcement_url, application_url
    FROM jobs WHERE id = ?
  `).get(jobId);
  return row ? rowToJob(row) : null;
}

function rowToApplication(row) {
  return {
    id: row.id,
    jobId: row.job_id,
    origin: row.origin,
    status: row.status,
    department: row.department,
    baseLocation: row.base_location,
    roleName: row.role_name,
    jobDescription: row.job_description,
    notes: row.notes,
    applicationUrl: row.application_url,
    appliedAt: row.applied_at,
    nextActionAt: row.next_action_at,
    createdAt: row.created_at,
    updatedAt: row.updated_at,
  };
}

function getApplication(applicationId) {
  const row = db.prepare("SELECT * FROM applications WHERE id = ?").get(applicationId);
  return row ? rowToApplication(row) : null;
}

function cleanText(value, maxLength) {
  return typeof value === "string" ? value.trim().slice(0, maxLength) : "";
}

function getInterviewDetail(sessionId) {
  const session = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(sessionId);
  if (!session) return null;
  const messages = db.prepare(`
    SELECT id, role, content, sequence, created_at
    FROM interview_messages WHERE session_id = ? ORDER BY sequence ASC
  `).all(sessionId).map((row) => ({
    id: row.id,
    role: row.role,
    content: row.content,
    sequence: row.sequence,
    createdAt: row.created_at,
  }));
  const reportRow = db.prepare("SELECT report_json, mode, created_at FROM interview_reports WHERE session_id = ?").get(sessionId);
  return {
    id: session.id,
    jobId: session.job_id,
    applicationId: session.application_id,
    job: JSON.parse(session.job_snapshot),
    type: session.type,
    difficulty: session.difficulty,
    questionCount: session.question_count,
    currentQuestion: session.current_question,
    status: session.status,
    mode: session.mode,
    startedAt: session.started_at,
    completedAt: session.completed_at,
    messages,
    report: reportRow ? { ...JSON.parse(reportRow.report_json), mode: reportRow.mode, createdAt: reportRow.created_at } : null,
  };
}

function addInterviewMessage(sessionId, role, content) {
  const sequence = db.prepare("SELECT COALESCE(MAX(sequence), 0) + 1 AS value FROM interview_messages WHERE session_id = ?").get(sessionId).value;
  const createdAt = new Date().toISOString();
  db.prepare(`
    INSERT INTO interview_messages (session_id, role, content, sequence, created_at)
    VALUES (?, ?, ?, ?, ?)
  `).run(sessionId, role, content, sequence, createdAt);
}

function listInterviews() {
  return db.prepare(`
    SELECT interview_sessions.id, job_id, application_id, job_snapshot, type, difficulty, question_count,
           current_question, status, interview_sessions.mode, started_at, completed_at,
           interview_reports.report_json
    FROM interview_sessions
    LEFT JOIN interview_reports ON interview_reports.session_id = interview_sessions.id
    ORDER BY started_at DESC
  `).all().map((row) => ({
    id: row.id,
    jobId: row.job_id,
    applicationId: row.application_id,
    job: JSON.parse(row.job_snapshot),
    type: row.type,
    difficulty: row.difficulty,
    questionCount: row.question_count,
    currentQuestion: row.current_question,
    status: row.status,
    mode: row.mode,
    startedAt: row.started_at,
    completedAt: row.completed_at,
    overallScore: row.report_json ? JSON.parse(row.report_json).overallScore : null,
  }));
}

function refreshJobsFromFeishu() {
  if (refreshPromise) return refreshPromise;
  refreshPromise = new Promise((resolve, reject) => {
    const child = spawn(process.execPath, ["scripts/import-feishu.mjs"], {
      cwd: root,
      env: process.env,
      stdio: ["ignore", "pipe", "pipe"],
    });
    let stdout = "";
    let stderr = "";
    const timeout = setTimeout(() => {
      child.kill("SIGTERM");
      reject(new Error("飞书同步超时"));
    }, 10 * 60_000);
    child.stdout.on("data", (chunk) => { stdout += chunk; });
    child.stderr.on("data", (chunk) => { stderr += chunk; });
    child.on("error", reject);
    child.on("close", (code) => {
      clearTimeout(timeout);
      if (code !== 0) return reject(new Error(stderr || stdout || `同步进程退出：${code}`));
      const jobs = db.prepare("SELECT COUNT(*) AS count FROM jobs").get().count;
      const lastLine = stdout.trim().split("\n").at(-1) || "{}";
      let importResult = {};
      try {
        importResult = JSON.parse(lastLine);
      } catch {
        importResult = { detail: lastLine };
      }
      resolve({ jobs, ...importResult });
    });
  }).finally(() => {
    refreshPromise = null;
  });
  return refreshPromise;
}

const server = createServer(async (request, response) => {
  if (request.method === "OPTIONS") return send(response, 204, {});
  const url = new URL(request.url ?? "/", "http://127.0.0.1:4713");

  try {
    if (request.method === "GET" && url.pathname === "/api/health") {
      const jobCount = db.prepare("SELECT COUNT(*) AS count FROM jobs").get().count;
      return send(response, 200, { ok: true, codex: true, storage: "sqlite", jobs: jobCount });
    }

    if (request.method === "GET" && url.pathname === "/api/jobs") {
      const rows = db.prepare(`
        SELECT id, company, role, locations, graduation_years, degree, major,
               industry, company_type, batch, written_test, deadline,
               updated_at, logo, color, source, announcement_url, application_url
        FROM jobs
        ORDER BY updated_at DESC, company ASC
      `).all();
      return send(response, 200, {
        jobs: rows.map((row) => ({
          ...rowToJob(row),
        })),
      });
    }

    if (request.method === "POST" && url.pathname === "/api/jobs/refresh") {
      try {
        const result = await refreshJobsFromFeishu();
        return send(response, 200, { ok: true, ...result });
      } catch (error) {
        console.error("Feishu refresh failed:", error instanceof Error ? error.message : error);
        return send(response, 502, { error: "飞书同步失败，请检查网络和本机飞书授权" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/applications") {
      const rows = db.prepare(`
        SELECT applications.*
        FROM applications
        INNER JOIN jobs ON jobs.id = applications.job_id
        ORDER BY applications.updated_at DESC
      `).all();
      return send(response, 200, {
        applications: rows.map(rowToApplication),
      });
    }

    if (request.method === "POST" && url.pathname === "/api/applications") {
      const body = await readBody(request);
      const job = typeof body.jobId === "string" ? getJob(body.jobId) : null;
      const origin = body.origin === "favorite" ? "favorite" : "manual";
      if (!job || !allowedStatuses.has(body.status)) return send(response, 400, { error: "投递信息无效" });
      if (origin === "favorite") {
        const existing = db.prepare("SELECT * FROM applications WHERE job_id = ? AND origin = 'favorite'").get(job.id);
        if (existing) return send(response, 200, { application: rowToApplication(existing) });
      }
      const id = randomUUID();
      const updatedAt = new Date().toISOString();
      const appliedAt = body.status === "ready" ? null : cleanText(body.appliedAt, 40) || updatedAt;
      db.prepare(`
        INSERT INTO applications (
          id, job_id, origin, status, department, base_location, role_name, job_description,
          notes, application_url, applied_at, next_action_at, created_at, updated_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?)
      `).run(
        id,
        job.id,
        origin,
        body.status,
        cleanText(body.department, 200),
        cleanText(body.baseLocation, 300),
        cleanText(body.roleName, 300) || job.role,
        cleanText(body.jobDescription, 20_000),
        cleanText(body.notes, 8_000),
        cleanText(body.applicationUrl, 2_000) || job.applicationUrl || "",
        appliedAt,
        cleanText(body.nextActionAt, 40) || null,
        updatedAt,
        updatedAt,
      );
      return send(response, 201, { application: getApplication(id) });
    }

    const applicationMatch = url.pathname.match(/^\/api\/applications\/([^/]+)$/);
    if (request.method === "PATCH" && applicationMatch) {
      const body = await readBody(request);
      const applicationId = decodeURIComponent(applicationMatch[1]);
      const existing = getApplication(applicationId);
      if (!existing) return send(response, 404, { error: "投递记录不存在" });
      const jobId = typeof body.jobId === "string" ? body.jobId : existing.jobId;
      const job = getJob(jobId);
      const status = typeof body.status === "string" ? body.status : existing.status;
      if (!job || !allowedStatuses.has(status)) return send(response, 400, { error: "投递信息无效" });
      const updatedAt = new Date().toISOString();
      const appliedAt = status === "ready"
        ? null
        : cleanText(body.appliedAt, 40) || existing.appliedAt || updatedAt;
      db.prepare(`
        UPDATE applications SET
          job_id = ?, status = ?, department = ?, base_location = ?, role_name = ?, job_description = ?,
          notes = ?, application_url = ?, applied_at = ?, next_action_at = ?, updated_at = ?
        WHERE id = ?
      `).run(
        job.id,
        status,
        body.department === undefined ? existing.department : cleanText(body.department, 200),
        body.baseLocation === undefined ? existing.baseLocation : cleanText(body.baseLocation, 300),
        body.roleName === undefined ? existing.roleName : cleanText(body.roleName, 300) || job.role,
        body.jobDescription === undefined ? existing.jobDescription : cleanText(body.jobDescription, 20_000),
        body.notes === undefined ? existing.notes : cleanText(body.notes, 8_000),
        body.applicationUrl === undefined ? existing.applicationUrl : cleanText(body.applicationUrl, 2_000),
        appliedAt,
        body.nextActionAt === undefined ? existing.nextActionAt : cleanText(body.nextActionAt, 40) || null,
        updatedAt,
        applicationId,
      );
      return send(response, 200, { application: getApplication(applicationId) });
    }

    if (request.method === "DELETE" && applicationMatch) {
      db.prepare("DELETE FROM applications WHERE id = ?").run(decodeURIComponent(applicationMatch[1]));
      return send(response, 200, { ok: true });
    }

    if (request.method === "POST" && url.pathname === "/api/parse-filter") {
      const body = await readBody(request);
      const query = typeof body.query === "string" ? body.query.trim().slice(0, 600) : "";
      if (!query) return send(response, 400, { error: "Query is required" });
      try {
        const filters = normalizeFilters(await runCodex(query));
        return send(response, 200, { filters, mode: "codex" });
      } catch (error) {
        console.warn("Codex parser fallback:", error instanceof Error ? error.message : error);
        return send(response, 200, { filters: fallbackParse(query), mode: "fallback" });
      }
    }

    if (request.method === "GET" && url.pathname === "/api/interviews") {
      return send(response, 200, { interviews: listInterviews() });
    }

    if (request.method === "POST" && url.pathname === "/api/interviews") {
      const body = await readBody(request);
      const application = typeof body.applicationId === "string" ? getApplication(body.applicationId) : null;
      const baseJob = application ? getJob(application.jobId) : null;
      const job = baseJob && application ? {
        ...baseJob,
        applicationId: application.id,
        baseRole: baseJob.role,
        role: application.roleName || baseJob.role,
        department: application.department,
        baseLocation: application.baseLocation,
        locations: application.baseLocation ? [application.baseLocation] : [],
        jobDescription: application.jobDescription,
        applicationNotes: application.notes,
        applicationUrl: application.applicationUrl || baseJob.applicationUrl,
      } : null;
      const questionCount = Number(body.questionCount);
      if (!job || !allowedInterviewTypes.has(body.type) || !allowedDifficulties.has(body.difficulty) || !allowedQuestionCounts.has(questionCount)) {
        return send(response, 400, { error: "面试配置无效" });
      }
      let result;
      try {
        result = await startInterview({ job, type: body.type, difficulty: body.difficulty, questionCount });
      } catch (error) {
        console.warn("Codex interview fallback:", error instanceof Error ? error.message : error);
        result = {
          threadId: "",
          turn: fallbackInterviewTurn({ type: body.type, nextQuestionNumber: 1, questionCount }),
          mode: "fallback",
        };
      }
      const sessionId = randomUUID();
      const startedAt = new Date().toISOString();
      db.prepare(`
        INSERT INTO interview_sessions (
          id, job_id, application_id, job_snapshot, codex_thread_id, type, difficulty,
          question_count, current_question, status, mode, started_at
        ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, 'active', ?, ?)
      `).run(sessionId, job.id, application.id, JSON.stringify(job), result.threadId || "", body.type, body.difficulty, questionCount, 1, result.mode, startedAt);
      addInterviewMessage(sessionId, "interviewer", result.turn.question);
      return send(response, 201, { interview: getInterviewDetail(sessionId), acknowledgement: result.turn.acknowledgement });
    }

    const interviewAnswerMatch = url.pathname.match(/^\/api\/interviews\/([^/]+)\/answers$/);
    if (request.method === "POST" && interviewAnswerMatch) {
      const sessionId = decodeURIComponent(interviewAnswerMatch[1]);
      if (activeInterviewTurns.has(sessionId)) return send(response, 409, { error: "面试官正在处理上一轮回答" });
      const session = db.prepare("SELECT * FROM interview_sessions WHERE id = ?").get(sessionId);
      if (!session) return send(response, 404, { error: "面试不存在" });
      if (session.status !== "active") return send(response, 409, { error: "面试已经结束" });
      const body = await readBody(request);
      const answer = typeof body.answer === "string" ? body.answer.trim().slice(0, 10_000) : "";
      const skipped = body.skipped === true;
      if (!answer && !skipped) return send(response, 400, { error: "请先输入回答" });

      activeInterviewTurns.add(sessionId);
      try {
        addInterviewMessage(sessionId, "candidate", skipped ? "[已跳过]" : answer);
        let result;
        try {
          result = session.codex_thread_id
            ? await continueInterview({
                threadId: session.codex_thread_id,
                answer,
                questionNumber: session.current_question,
                questionCount: session.question_count,
                skipped,
              })
            : { turn: fallbackInterviewTurn({ type: session.type, nextQuestionNumber: session.current_question + 1, questionCount: session.question_count }), mode: "fallback" };
        } catch (error) {
          console.warn("Codex interview turn fallback:", error instanceof Error ? error.message : error);
          result = {
            turn: fallbackInterviewTurn({ type: session.type, nextQuestionNumber: session.current_question + 1, questionCount: session.question_count }),
            mode: "fallback",
          };
        }
        const reachedLimit = session.current_question >= session.question_count;
        const shouldFinish = reachedLimit || result.turn.shouldFinish;
        const nextQuestionNumber = shouldFinish ? session.current_question : session.current_question + 1;
        if (!shouldFinish) addInterviewMessage(sessionId, "interviewer", result.turn.question);
        db.prepare(`
          UPDATE interview_sessions
          SET current_question = ?, mode = ?, codex_thread_id = CASE WHEN ? = 'fallback' THEN '' ELSE codex_thread_id END
          WHERE id = ?
        `).run(nextQuestionNumber, result.mode, result.mode, sessionId);
        return send(response, 200, {
          interview: getInterviewDetail(sessionId),
          acknowledgement: result.turn.acknowledgement,
          shouldFinish,
        });
      } finally {
        activeInterviewTurns.delete(sessionId);
      }
    }

    const interviewFinishMatch = url.pathname.match(/^\/api\/interviews\/([^/]+)\/finish$/);
    if (request.method === "POST" && interviewFinishMatch) {
      const sessionId = decodeURIComponent(interviewFinishMatch[1]);
      if (activeInterviewTurns.has(sessionId)) return send(response, 409, { error: "面试正在处理中" });
      const existing = getInterviewDetail(sessionId);
      if (!existing) return send(response, 404, { error: "面试不存在" });
      if (existing.report) return send(response, 200, { interview: existing });
      if (!existing.messages.some((message) => message.role === "candidate")) return send(response, 400, { error: "至少回答一道题后才能生成报告" });

      activeInterviewTurns.add(sessionId);
      try {
        let result;
        try {
          result = await generateInterviewReport({
            job: existing.job,
            type: existing.type,
            difficulty: existing.difficulty,
            transcript: existing.messages,
          });
        } catch (error) {
          console.warn("Codex interview report fallback:", error instanceof Error ? error.message : error);
          result = { report: fallbackReport(existing.messages), mode: "fallback" };
        }
        const completedAt = new Date().toISOString();
        db.prepare(`
          INSERT INTO interview_reports (session_id, report_json, mode, created_at)
          VALUES (?, ?, ?, ?)
        `).run(sessionId, JSON.stringify(result.report), result.mode, completedAt);
        db.prepare("UPDATE interview_sessions SET status = 'completed', completed_at = ?, mode = ? WHERE id = ?").run(completedAt, result.mode, sessionId);
        return send(response, 200, { interview: getInterviewDetail(sessionId) });
      } finally {
        activeInterviewTurns.delete(sessionId);
      }
    }

    const interviewMatch = url.pathname.match(/^\/api\/interviews\/([^/]+)$/);
    if (request.method === "GET" && interviewMatch) {
      const interview = getInterviewDetail(decodeURIComponent(interviewMatch[1]));
      return interview ? send(response, 200, { interview }) : send(response, 404, { error: "面试不存在" });
    }

    if (request.method === "DELETE" && interviewMatch) {
      const sessionId = decodeURIComponent(interviewMatch[1]);
      db.prepare("DELETE FROM interview_reports WHERE session_id = ?").run(sessionId);
      db.prepare("DELETE FROM interview_messages WHERE session_id = ?").run(sessionId);
      db.prepare("DELETE FROM interview_sessions WHERE id = ?").run(sessionId);
      return send(response, 200, { ok: true });
    }

    return send(response, 404, { error: "Not found" });
  } catch (error) {
    console.error(error);
    return send(response, 500, { error: "Local service error" });
  }
});

server.listen(4713, "127.0.0.1", () => {
  console.log("OfferFlow local service: http://127.0.0.1:4713");
});

function shutdown() {
  server.close(() => {
    db.close();
    process.exit(0);
  });
}

process.on("SIGINT", shutdown);
process.on("SIGTERM", shutdown);
