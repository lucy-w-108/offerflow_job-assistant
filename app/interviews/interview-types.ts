export type InterviewType = "general" | "hr" | "technical" | "behavioral";
export type InterviewDifficulty = "basic" | "standard" | "advanced";
export type InterviewStatus = "active" | "completed";

export type InterviewJobSnapshot = {
  id: string;
  company: string;
  role: string;
  locations: string[];
  degree: string;
  major: string;
  industry: string;
  companyType: string;
  batch: string;
  deadline: string;
  logo: string;
  color: string;
  applicationId?: string;
  baseRole?: string;
  department?: string;
  baseLocation?: string;
  jobDescription?: string;
  applicationNotes?: string;
  applicationUrl?: string;
};

export type InterviewMessage = {
  id: number;
  role: "interviewer" | "candidate" | "system";
  content: string;
  sequence: number;
  createdAt: string;
};

export type EvidenceItem = {
  title: string;
  evidence: string;
};

export type WeaknessItem = EvidenceItem & {
  suggestion: string;
};

export type AnswerReview = {
  questionNumber: number;
  question: string;
  answer: string;
  assessment: string;
  improvedAnswer: string;
};

export type InterviewReport = {
  overallScore: number;
  dimensions: {
    professional: number;
    communication: number;
    jobFit: number;
    star: number;
  };
  summary: string;
  strengths: EvidenceItem[];
  weaknesses: WeaknessItem[];
  answerReviews: AnswerReview[];
  nextSteps: string[];
  mode: "codex" | "fallback";
  createdAt: string;
};

export type InterviewSession = {
  id: string;
  jobId: string;
  applicationId: string;
  job: InterviewJobSnapshot;
  type: InterviewType;
  difficulty: InterviewDifficulty;
  questionCount: number;
  currentQuestion: number;
  status: InterviewStatus;
  mode: "codex" | "fallback";
  startedAt: string;
  completedAt: string | null;
  overallScore?: number | null;
  messages?: InterviewMessage[];
  report?: InterviewReport | null;
};

export const interviewTypeLabels: Record<InterviewType, string> = {
  general: "综合面试",
  hr: "HR 面试",
  technical: "技术面试",
  behavioral: "行为面试",
};

export const difficultyLabels: Record<InterviewDifficulty, string> = {
  basic: "基础",
  standard: "标准",
  advanced: "进阶",
};
