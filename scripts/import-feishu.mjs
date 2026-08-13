import { spawnSync } from "node:child_process";
import { createHash } from "node:crypto";
import { copyFileSync, existsSync, mkdirSync, readFileSync } from "node:fs";
import { dirname, join } from "node:path";
import { fileURLToPath } from "node:url";
import { DatabaseSync } from "node:sqlite";

const root = join(dirname(fileURLToPath(import.meta.url)), "..");
const envPath = join(root, ".env.local");
const databasePath = join(root, "data", "offer-coming.db");
const backupDir = join(root, "data", "private", "backups");

function loadLocalEnv() {
  if (!existsSync(envPath)) return;
  for (const line of readFileSync(envPath, "utf8").split(/\r?\n/)) {
    const match = line.match(/^([A-Z0-9_]+)=(.*)$/);
    if (!match || process.env[match[1]]) continue;
    process.env[match[1]] = match[2].replace(/^['"]|['"]$/g, "");
  }
}

function runLark(args) {
  const result = spawnSync("lark-cli", args, {
    cwd: root,
    encoding: "utf8",
    maxBuffer: 128 * 1024 * 1024,
    env: {
      ...process.env,
      LARKSUITE_CLI_NO_UPDATE_NOTIFIER: "1",
      LARKSUITE_CLI_NO_SKILLS_NOTIFIER: "1",
    },
  });
  if (result.error) throw result.error;
  if (result.status !== 0) {
    throw new Error(result.stderr.trim() || result.stdout.trim() || `lark-cli exited with ${result.status}`);
  }
  const envelope = JSON.parse(result.stdout);
  if (!envelope.ok) throw new Error(envelope.error?.message || "飞书请求失败");
  return envelope.data;
}

function values(value) {
  if (Array.isArray(value)) return value.map(String).filter(Boolean);
  return value === null || value === undefined || value === "" ? [] : [String(value)];
}

function joined(value, fallback = "未明确") {
  return values(value).join(" / ") || fallback;
}

function linkValue(value) {
  const text = values(value)[0] || "";
  return text.match(/\]\((https?:\/\/[^)]+)\)/)?.[1] || (text.startsWith("http") ? text : "");
}

function logoFor(company) {
  return Array.from(company.replace(/[\s\-_（(].*$/, "")).slice(0, 2).join("") || "企";
}

function colorFor(value) {
  const colors = ["#ffe17d", "#d7eaa6", "#cde7f6", "#d9d2ff", "#cfe1ff", "#f2c9b8"];
  const hash = Array.from(value).reduce((total, char) => total + char.codePointAt(0), 0);
  return colors[hash % colors.length];
}

function previousDate(value) {
  const [year, month, day] = value.slice(0, 10).split("-").map(Number);
  const date = new Date(Date.UTC(year, month - 1, day));
  date.setUTCDate(date.getUTCDate() - 1);
  return date.toISOString().slice(0, 10);
}

function ensureColumn(db, name, definition) {
  const columns = db.prepare("PRAGMA table_info(jobs)").all();
  if (!columns.some((column) => column.name === name)) db.exec(`ALTER TABLE jobs ADD COLUMN ${name} ${definition}`);
}

loadLocalEnv();
const sourceUrl = process.env.FEISHU_BASE_URL;
if (!sourceUrl) throw new Error("请先在 .env.local 中设置 FEISHU_BASE_URL");

const resolved = runLark(["base", "+url-resolve", "--url", sourceUrl, "--as", "user"]);
const requestedFullSync = process.argv.includes("--full");
const sourceFingerprint = createHash("sha256")
  .update(`${resolved.base_token}:${resolved.table_id}:${resolved.view_id || ""}`)
  .digest("hex");
const expectedFieldNames = [
  "公司名称", "招聘岗位", "工作地点", "届次", "学历要求", "专业要求", "行业分类",
  "企业性质", "批次", "是否笔试", "截止时间", "更新时间", "公告链接", "投递链接",
];
const availableFields = new Set(
  (resolved.hint?.fields?.fields ?? []).map((field) => field.name),
);
const fieldNames = expectedFieldNames.filter((field) => availableFields.has(field));
for (const requiredField of ["公司名称", "招聘岗位"]) {
  if (!availableFields.has(requiredField)) throw new Error(`飞书表缺少必要字段：${requiredField}`);
}

const db = new DatabaseSync(databasePath);
ensureColumn(db, "source", "TEXT NOT NULL DEFAULT 'sample'");
ensureColumn(db, "source_record_id", "TEXT NOT NULL DEFAULT ''");
ensureColumn(db, "announcement_url", "TEXT NOT NULL DEFAULT ''");
ensureColumn(db, "application_url", "TEXT NOT NULL DEFAULT ''");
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
const previousState = db.prepare(`
  SELECT last_source_updated_at
  FROM sync_state
  WHERE source_fingerprint = ?
`).get(sourceFingerprint);
const updatedAtField = (resolved.hint?.fields?.fields ?? []).find((field) => field.name === "更新时间");
const isIncremental = !requestedFullSync && Boolean(previousState?.last_source_updated_at) && Boolean(updatedAtField);
const syncMode = isIncremental ? "incremental" : "full";

let filterJson;
if (isIncremental) {
  let viewFilter = { logic: "and", conditions: [] };
  if (resolved.view_id) {
    const viewData = runLark([
      "base", "+view-get-filter",
      "--base-token", resolved.base_token,
      "--table-id", resolved.table_id,
      "--view-id", resolved.view_id,
      "--json",
      "--as", "user",
    ]);
    viewFilter = viewData.filter ?? viewFilter;
  }
  if (viewFilter.conditions.length > 0 && viewFilter.logic !== "and") {
    throw new Error("当前视图使用 OR 筛选，无法安全叠加增量条件，请执行全量同步");
  }
  const overlapStart = previousDate(previousState.last_source_updated_at);
  filterJson = JSON.stringify({
    logic: "and",
    conditions: [
      ...viewFilter.conditions,
      [updatedAtField.id, ">", `ExactDate(${overlapStart})`],
    ],
  });
}

const records = [];
let offset = 0;
let hasMore = true;
do {
  const args = [
    "base", "+record-list",
    "--base-token", resolved.base_token,
    "--table-id", resolved.table_id,
    "--limit", "200",
    "--offset", String(offset),
    "--json",
    "--as", "user",
  ];
  if (resolved.view_id) args.push("--view-id", resolved.view_id);
  if (filterJson) args.push("--filter-json", filterJson);
  for (const field of fieldNames) args.push("--field-id", field);

  const page = runLark(args);
  for (let index = 0; index < page.data.length; index += 1) {
    records.push({
      id: page.record_id_list[index],
      fields: Object.fromEntries(page.fields.map((field, fieldIndex) => [field, page.data[index][fieldIndex]])),
    });
  }
  offset += page.data.length;
  console.log(`已读取 ${offset} 条飞书记录`);
  hasMore = page.has_more && page.data.length > 0;
} while (hasMore);

mkdirSync(backupDir, { recursive: true });
if (syncMode === "full" && existsSync(databasePath)) {
  const timestamp = new Date().toISOString().replace(/[:.]/g, "-");
  copyFileSync(databasePath, join(backupDir, `offer-coming-${timestamp}.db`));
}

const insert = db.prepare(`
  INSERT INTO jobs (
    id, company, role, locations, graduation_years, degree, major, industry,
    company_type, batch, written_test, deadline, updated_at, logo, color,
    source, source_record_id, announcement_url, application_url
  ) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, 'feishu', ?, ?, ?)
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
    color = excluded.color,
    source = excluded.source,
    source_record_id = excluded.source_record_id,
    announcement_url = excluded.announcement_url,
    application_url = excluded.application_url
  WHERE jobs.company IS NOT excluded.company
     OR jobs.role IS NOT excluded.role
     OR jobs.locations IS NOT excluded.locations
     OR jobs.graduation_years IS NOT excluded.graduation_years
     OR jobs.degree IS NOT excluded.degree
     OR jobs.major IS NOT excluded.major
     OR jobs.industry IS NOT excluded.industry
     OR jobs.company_type IS NOT excluded.company_type
     OR jobs.batch IS NOT excluded.batch
     OR jobs.written_test IS NOT excluded.written_test
     OR jobs.deadline IS NOT excluded.deadline
     OR jobs.updated_at IS NOT excluded.updated_at
     OR jobs.logo IS NOT excluded.logo
     OR jobs.color IS NOT excluded.color
     OR jobs.source IS NOT excluded.source
     OR jobs.source_record_id IS NOT excluded.source_record_id
     OR jobs.announcement_url IS NOT excluded.announcement_url
     OR jobs.application_url IS NOT excluded.application_url
`);

let imported = 0;
let skipped = 0;
let changed = 0;
let totalJobs = 0;
let nextWatermark = previousState?.last_source_updated_at || "";
db.exec("BEGIN IMMEDIATE");
try {
  if (syncMode === "full") db.exec("DELETE FROM jobs WHERE source = 'feishu' OR id LIKE 'job-%'");
  for (const record of records) {
    const company = joined(record.fields["公司名称"], "");
    const role = joined(record.fields["招聘岗位"], "");
    if (!company || !role) {
      skipped += 1;
      continue;
    }
    const result = insert.run(
      `feishu:${record.id}`,
      company,
      role,
      JSON.stringify(values(record.fields["工作地点"])),
      JSON.stringify(values(record.fields["届次"])),
      joined(record.fields["学历要求"]),
      joined(record.fields["专业要求"]),
      joined(record.fields["行业分类"]),
      joined(record.fields["企业性质"]),
      values(record.fields["批次"]).flatMap((item) => item.split("、")).filter(Boolean).join(" / ") || "未明确",
      values(record.fields["是否笔试"]).includes("有笔试") ? 1 : 0,
      joined(record.fields["截止时间"], "尽快投递"),
      joined(record.fields["更新时间"], ""),
      logoFor(company),
      colorFor(company),
      record.id,
      linkValue(record.fields["公告链接"]),
      linkValue(record.fields["投递链接"]),
    );
    imported += 1;
    changed += Number(result.changes);
  }
  const sourceTimes = records.flatMap((record) => values(record.fields["更新时间"]));
  nextWatermark = sourceTimes.sort().at(-1) || nextWatermark;
  db.prepare(`
    INSERT INTO sync_state (
      source_fingerprint, last_source_updated_at, last_successful_sync_at,
      last_mode, last_fetched_count, last_changed_count
    ) VALUES (?, ?, ?, ?, ?, ?)
    ON CONFLICT(source_fingerprint) DO UPDATE SET
      last_source_updated_at = excluded.last_source_updated_at,
      last_successful_sync_at = excluded.last_successful_sync_at,
      last_mode = excluded.last_mode,
      last_fetched_count = excluded.last_fetched_count,
      last_changed_count = excluded.last_changed_count
  `).run(
    sourceFingerprint,
    nextWatermark,
    new Date().toISOString(),
    syncMode,
    records.length,
    changed,
  );
  totalJobs = db.prepare("SELECT COUNT(*) AS count FROM jobs").get().count;
  db.exec("COMMIT");
} catch (error) {
  db.exec("ROLLBACK");
  throw error;
} finally {
  db.close();
}

console.log(JSON.stringify({
  ok: true,
  mode: syncMode,
  fetched: records.length,
  processed: imported,
  changed,
  skipped,
  jobs: totalJobs,
  watermark: nextWatermark,
}));
