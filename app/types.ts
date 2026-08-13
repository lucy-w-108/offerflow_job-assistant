import jobsJson from "../data/jobs.sample.json";

export type Job = (typeof jobsJson)[number] & {
  source?: string;
  announcementUrl?: string;
  applicationUrl?: string;
};
export type ApplicationStatus =
  | "ready"
  | "applied"
  | "written"
  | "interview"
  | "offer";

export type Application = {
  id: string;
  jobId: string;
  origin: "favorite" | "manual";
  status: ApplicationStatus;
  department: string;
  baseLocation: string;
  roleName: string;
  jobDescription: string;
  notes: string;
  applicationUrl: string;
  appliedAt: string | null;
  nextActionAt: string | null;
  createdAt: string;
  updatedAt: string;
};

export type ApplicationInput = Pick<Application,
  "jobId" | "status" | "department" | "baseLocation" | "roleName" | "jobDescription" |
  "notes" | "applicationUrl" | "nextActionAt"
> & {
  origin?: Application["origin"];
  appliedAt?: string | null;
};

export type WrittenTest = "required" | "not_required" | "any";

export type FilterIntent = {
  keywords: string[];
  excludeKeywords: string[];
  companies: string[];
  excludeCompanies: string[];
  cities: string[];
  graduationYears: string[];
  degrees: string[];
  majors: string[];
  industries: string[];
  companyTypes: string[];
  batches: string[];
  writtenTest: WrittenTest;
  sort: "relevance" | "recent";
  summary: string;
};

export const emptyFilters: FilterIntent = {
  keywords: [],
  excludeKeywords: [],
  companies: [],
  excludeCompanies: [],
  cities: [],
  graduationYears: [],
  degrees: [],
  majors: [],
  industries: [],
  companyTypes: [],
  batches: [],
  writtenTest: "any",
  sort: "relevance",
  summary: "显示全部岗位",
};

export const statusColumns: Array<{
  key: ApplicationStatus;
  label: string;
  color: string;
}> = [
  { key: "ready", label: "待投递", color: "#ffd95a" },
  { key: "applied", label: "已投递", color: "#b9db63" },
  { key: "written", label: "笔试", color: "#add9e8" },
  { key: "interview", label: "面试", color: "#f0b9a7" },
  { key: "offer", label: "Offer", color: "#ffcf42" },
];

export const localApi = "http://127.0.0.1:4713";
