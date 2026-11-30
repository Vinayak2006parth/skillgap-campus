/**
 * reportStore.ts
 * Passes analysis + roadmap data to the /report page via localStorage.
 * localStorage is shared across all tabs of the same origin, so a new tab
 * opened for the report can read the payload immediately.
 */

import type { AnalyzeResponse, RoadmapResponse, ReportEvidenceResponse } from "./types";

export interface ReportPayload {
  analysis: AnalyzeResponse;
  roadmap: RoadmapResponse | null;
  evidence: ReportEvidenceResponse | null;
  candidateName?: string;
  generatedAt: string; // ISO string
}

const STORAGE_KEY = "sgc-report-payload";

export function saveReportPayload(payload: ReportPayload): void {
  try {
    localStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // quota or SSR - silently ignore
  }
}

export function loadReportPayload(): ReportPayload | null {
  try {
    const raw = localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ReportPayload;
  } catch {
    return null;
  }
}

export function clearReportPayload(): void {
  try {
    localStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
