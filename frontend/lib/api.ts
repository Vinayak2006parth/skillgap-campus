import type {
  AnalyzeResponse,
  CampusReportResponse,
  InternshipsResponse,
  RecommendRolesResponse,
  ResumeParseResponse,
  RoadmapResponse,
  RolesMetadata,
  SurveyResponse,
} from "./types";

const API_BASE = process.env.NEXT_PUBLIC_API_URL || "http://127.0.0.1:8000";

async function requestJSON<T>(path: string, init?: RequestInit): Promise<T> {
  let res: Response;
  try {
    res = await fetch(`${API_BASE}${path}`, {
      ...init,
      headers: {
        "Content-Type": "application/json",
        ...(init?.headers || {}),
      },
    });
  } catch {
    throw new Error(
      `Cannot connect to backend at ${API_BASE}. Make sure FastAPI is running on port 8000.`
    );
  }
  if (!res.ok) {
    let detail = `Request failed (${res.status})`;
    try {
      const errBody = await res.json();
      if (errBody?.detail) {
        detail = String(errBody.detail);
      }
    } catch {
      // keep status text
    }
    throw new Error(detail);
  }
  return (await res.json()) as T;
}

export function fetchRolesMeta(): Promise<RolesMetadata> {
  return requestJSON<RolesMetadata>("/roles");
}

export function analyzeStudent(payload: {
  role: string;
  city: string;
  branch: string;
  skills: string[];
  force_refresh?: boolean;
}): Promise<AnalyzeResponse> {
  return requestJSON<AnalyzeResponse>("/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function generateRoadmap(payload: {
  role: string;
  city: string;
  missing_skills: string[];
  force_refresh?: boolean;
}): Promise<RoadmapResponse> {
  return requestJSON<RoadmapResponse>("/roadmap", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchCampusReport(params: {
  branch: string;
  role: string;
  city: string;
  include_sample?: boolean;
}): Promise<CampusReportResponse> {
  const qs = new URLSearchParams({
    branch: params.branch,
    role: params.role,
    city: params.city,
    include_sample: String(params.include_sample ?? true),
  });
  return requestJSON<CampusReportResponse>(`/campus-report?${qs.toString()}`);
}

export function submitConsentedSurvey(payload: {
  branch: string;
  target_role: string;
  skills: string[];
  consent: boolean;
}): Promise<SurveyResponse> {
  return requestJSON<SurveyResponse>("/survey", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function extractResumeSkillsFromFile(payload: {
  filename: string;
  content_base64: string;
}): Promise<ResumeParseResponse> {
  return requestJSON<ResumeParseResponse>("/extract-resume-skills", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function recommendRoles(payload: {
  city: string;
  branch: string;
  skills: string[];
  fetch_live_top?: boolean;
}): Promise<RecommendRolesResponse> {
  return requestJSON<RecommendRolesResponse>("/recommend-roles", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchInternshipsHub(payload: {
  year: "2nd" | "3rd";
  track: string;
  city: string;
  branch: string;
  skills: string[];
  fetch_live?: boolean;
}): Promise<InternshipsResponse> {
  return requestJSON<InternshipsResponse>("/internships", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
