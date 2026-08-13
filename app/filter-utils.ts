import { emptyFilters, FilterIntent, Job, WrittenTest } from "./types";

export function localParse(query: string): FilterIntent {
  const cities = ["北京", "上海", "杭州", "深圳", "广州", "成都", "武汉", "南京", "西安", "苏州", "合肥", "宁波", "东莞", "南昌"].filter((city) => query.includes(city));
  const aliases: Record<string, string[]> = {
    "IT/互联网/游戏": ["互联网", "游戏", "IT"],
    "通信/电子/半导体": ["半导体", "通信", "芯片", "电子"],
    新能源: ["新能源", "储能"],
    智能硬件: ["智能硬件", "机器人"],
    "医疗/医药/生物": ["医疗", "医药", "生物"],
    "汽车制造/维修/零配件": ["汽车", "智驾", "智能驾驶"],
  };
  const industries = Object.entries(aliases)
    .filter(([, words]) => words.some((word) => query.includes(word)))
    .map(([industry]) => industry);
  const keywords = ["算法", "嵌入式", "软件", "硬件", "数据", "产品", "机械", "材料", "人工智能", "云计算", "视觉"].filter((keyword) => query.includes(keyword));
  const graduationYears = (query.match(/20\d{2}届?/g) ?? []).map((year) => year.endsWith("届") ? year : `${year}届`);
  const writtenTest: WrittenTest = /不要笔试|无笔试|免笔试/.test(query)
    ? "not_required"
    : /有笔试|需要笔试/.test(query)
      ? "required"
      : "any";

  return {
    ...emptyFilters,
    keywords,
    cities,
    graduationYears,
    degrees: ["博士", "硕士", "本科"].filter((degree) => query.includes(degree)),
    industries,
    companyTypes: query.includes("国企") ? ["央国企"] : [],
    batches: ["秋招提前批", "秋招专场", "实习", "春招专场"].filter((batch) => query.includes(batch.replace("专场", ""))),
    writtenTest,
    summary: "已使用本地规则解析筛选条件",
  };
}

function includesAny(values: string[], targets: string[]) {
  return targets.length === 0 || targets.some((target) =>
    values.some((value) => value.includes(target) || target.includes(value)),
  );
}

export function filterJobs(jobs: Job[], filters: FilterIntent) {
  const result = jobs.filter((job) => {
    const searchable = `${job.company} ${job.role} ${job.major} ${job.industry}`.toLowerCase();
    if (filters.keywords.length && !filters.keywords.some((item) => searchable.includes(item.toLowerCase()))) return false;
    if (filters.excludeKeywords.some((item) => searchable.includes(item.toLowerCase()))) return false;
    if (filters.companies.length && !filters.companies.some((item) => job.company.includes(item))) return false;
    if (filters.excludeCompanies.some((item) => job.company.includes(item))) return false;
    if (!includesAny(job.locations, filters.cities)) return false;
    if (!includesAny(job.graduationYears, filters.graduationYears)) return false;
    if (filters.degrees.length && !filters.degrees.some((item) => job.degree.includes(item))) return false;
    if (filters.majors.length && !filters.majors.some((item) => job.major.includes(item))) return false;
    if (filters.industries.length && !filters.industries.some((item) => job.industry.includes(item) || item.includes(job.industry))) return false;
    if (filters.companyTypes.length && !filters.companyTypes.includes(job.companyType)) return false;
    if (filters.batches.length && !filters.batches.includes(job.batch)) return false;
    if (filters.writtenTest === "required" && !job.writtenTest) return false;
    if (filters.writtenTest === "not_required" && job.writtenTest) return false;
    return true;
  });
  return filters.sort === "recent"
    ? result.toSorted((a, b) => b.updatedAt.localeCompare(a.updatedAt))
    : result;
}

export function compactFilters(filters: FilterIntent) {
  return [
    ...filters.keywords,
    ...filters.cities,
    ...filters.graduationYears,
    ...filters.degrees,
    ...filters.industries,
    ...filters.companyTypes,
    ...filters.batches,
    filters.writtenTest === "not_required" ? "不要笔试" : "",
    filters.writtenTest === "required" ? "需要笔试" : "",
  ].filter(Boolean);
}
