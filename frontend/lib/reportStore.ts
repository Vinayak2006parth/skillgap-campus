/**
 * reportStore.ts
 * Simple in-memory store for passing analysis + roadmap data to the /report page.
 * Uses sessionStorage for persistence across the navigation.
 */

import type { AnalyzeResponse, RoadmapResponse } from "./types";

export interface ReportPayload {
  analysis: AnalyzeResponse;
  roadmap: RoadmapResponse | null;
  candidateName?: string;
  generatedAt: string; // ISO string
}

const STORAGE_KEY = "sgc-report-payload";

export function saveReportPayload(payload: ReportPayload): void {
  try {
    sessionStorage.setItem(STORAGE_KEY, JSON.stringify(payload));
  } catch {
    // quota or SSR - silently ignore
  }
}

export function loadReportPayload(): ReportPayload | null {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    return JSON.parse(raw) as ReportPayload;
  } catch {
    return null;
  }
}

export function clearReportPayload(): void {
  try {
    sessionStorage.removeItem(STORAGE_KEY);
  } catch {
    // ignore
  }
}
