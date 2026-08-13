"use client";

import { useEffect, useState } from "react";
import jobsJson from "../data/jobs.sample.json";
import { Application, ApplicationInput, ApplicationStatus, Job, localApi, statusColumns } from "./types";

function migrateLocalApplication(item: Partial<Application> & { jobId: string; status?: ApplicationStatus | "saved" }): Application {
  const now = item.updatedAt || new Date().toISOString();
  return {
    id: item.id || `local-${item.jobId}`,
    jobId: item.jobId,
    origin: item.origin || "favorite",
    status: item.status === "saved" || !item.status ? "ready" : item.status,
    department: item.department || "",
    baseLocation: item.baseLocation || "",
    roleName: item.roleName || "",
    jobDescription: item.jobDescription || "",
    notes: item.notes || "",
    applicationUrl: item.applicationUrl || "",
    appliedAt: item.appliedAt || null,
    nextActionAt: item.nextActionAt || null,
    createdAt: item.createdAt || now,
    updatedAt: now,
  };
}

export function useOfferData() {
  const [jobs, setJobs] = useState<Job[]>(jobsJson);
  const [applications, setApplications] = useState<Application[]>([]);

  useEffect(() => {
    const localApps = window.localStorage.getItem("offerflow-applications");
    const hydrationTimer = window.setTimeout(() => {
      if (localApps) {
        const migrated = (JSON.parse(localApps) as Array<Partial<Application> & { jobId: string }>).map(migrateLocalApplication);
        setApplications(migrated);
      }
    }, 0);

    Promise.all([
      fetch(`${localApi}/api/jobs`).then((response) => response.ok ? response.json() : Promise.reject()),
      fetch(`${localApi}/api/applications`).then((response) => response.ok ? response.json() : Promise.reject()),
    ])
      .then(([jobData, applicationData]: [{ jobs: Job[] }, { applications: Application[] }]) => {
        setJobs(jobData.jobs);
        setApplications(applicationData.applications);
      })
      .catch(() => undefined);

    return () => window.clearTimeout(hydrationTimer);
  }, []);

  useEffect(() => {
    window.localStorage.setItem("offerflow-applications", JSON.stringify(applications));
  }, [applications]);

  function toggleFavorite(jobId: string) {
    const existing = applications.find((item) => item.jobId === jobId && item.origin === "favorite");
    if (existing?.status === "ready") {
      removeApplication(existing.id);
      return;
    }
    if (existing) return;
    const job = jobs.find((item) => item.id === jobId);
    if (!job) return;
    const now = new Date().toISOString();
    const application: Application = {
      id: crypto.randomUUID(),
      jobId,
      origin: "favorite",
      status: "ready",
      department: "",
      baseLocation: "",
      roleName: job.role,
      jobDescription: "",
      notes: "",
      applicationUrl: job.applicationUrl || "",
      appliedAt: null,
      nextActionAt: null,
      createdAt: now,
      updatedAt: now,
    };
    setApplications((current) => [...current, application]);
    fetch(`${localApi}/api/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(application),
    }).then(async (response) => {
      if (!response.ok) throw new Error("收藏失败");
      const data = await response.json() as { application: Application };
      setApplications((current) => current.map((item) => item.id === application.id ? data.application : item));
    }).catch(() => undefined);
  }

  async function createApplication(input: ApplicationInput) {
    const response = await fetch(`${localApi}/api/applications`, {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ ...input, origin: input.origin || "manual" }),
    });
    const data = await response.json() as { application?: Application; error?: string };
    if (!response.ok || !data.application) throw new Error(data.error || "新增投递失败");
    setApplications((current) => [data.application!, ...current.filter((item) => item.id !== data.application!.id)]);
    return data.application;
  }

  async function updateApplication(id: string, updates: Partial<ApplicationInput>) {
    const response = await fetch(`${localApi}/api/applications/${encodeURIComponent(id)}`, {
      method: "PATCH",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify(updates),
    });
    const data = await response.json() as { application?: Application; error?: string };
    if (!response.ok || !data.application) throw new Error(data.error || "保存投递失败");
    setApplications((current) => current.map((item) => item.id === id ? data.application! : item));
    return data.application;
  }

  function advanceApplication(applicationId: string) {
    const order = statusColumns.map((column) => column.key);
    const application = applications.find((item) => item.id === applicationId);
    if (!application) return;
    const nextStatus = order[Math.min(order.indexOf(application.status) + 1, order.length - 1)];
    void updateApplication(applicationId, { status: nextStatus }).catch(() => undefined);
  }

  function removeApplication(applicationId: string) {
    setApplications((current) => current.filter((item) => item.id !== applicationId));
    fetch(`${localApi}/api/applications/${encodeURIComponent(applicationId)}`, {
      method: "DELETE",
    }).catch(() => undefined);
  }

  async function refreshJobs() {
    const refreshResponse = await fetch(`${localApi}/api/jobs/refresh`, { method: "POST" });
    const refreshData = await refreshResponse.json() as {
      error?: string;
      jobs?: number;
      changed?: number;
      fetched?: number;
      mode?: "full" | "incremental";
    };
    if (!refreshResponse.ok) throw new Error(refreshData.error || "岗位更新失败");
    const [jobResponse, applicationResponse] = await Promise.all([
      fetch(`${localApi}/api/jobs`),
      fetch(`${localApi}/api/applications`),
    ]);
    if (!jobResponse.ok || !applicationResponse.ok) throw new Error("岗位更新后读取失败");
    const [jobData, applicationData] = await Promise.all([
      jobResponse.json() as Promise<{ jobs: Job[] }>,
      applicationResponse.json() as Promise<{ applications: Application[] }>,
    ]);
    setJobs(jobData.jobs);
    setApplications(applicationData.applications);
    return {
      jobs: refreshData.jobs ?? jobData.jobs.length,
      changed: refreshData.changed ?? 0,
      fetched: refreshData.fetched ?? 0,
      mode: refreshData.mode ?? "incremental",
    };
  }

  return {
    jobs,
    applications,
    toggleFavorite,
    createApplication,
    updateApplication,
    advanceApplication,
    removeApplication,
    refreshJobs,
  };
}
