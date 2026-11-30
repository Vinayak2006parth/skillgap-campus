import type {
  AnalyzeResponse,
  ApplicationRecord,
  AuthConfigResponse,
  CampusReportResponse,
  InternshipsResponse,
  LinkedInVerifyResponse,
  RecommendRolesResponse,
  ResumeParseResponse,
  RoadmapResponse,
  ReportEvidenceResponse,
  RolesMetadata,
  SmartAlertsResponse,
  SurveyResponse,
  TpoRegisterResponse,
  UserProfileResponse,
  VideosResponse,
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
  remote_only?: boolean;
}): Promise<AnalyzeResponse> {
  return requestJSON<AnalyzeResponse>("/analyze", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchReportEvidence(payload: {
  role: string;
  city: string;
  branch: string;
  skills: string[];
  force_refresh?: boolean;
  remote_only?: boolean;
}): Promise<ReportEvidenceResponse> {
  return requestJSON<ReportEvidenceResponse>("/report-data", {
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
  college_code?: string | null;
}): Promise<CampusReportResponse> {
  const qs = new URLSearchParams({
    branch: params.branch,
    role: params.role,
    city: params.city,
    include_sample: String(params.include_sample ?? true),
  });
  if (params.college_code) {
    qs.set("college_code", params.college_code);
  }
  return requestJSON<CampusReportResponse>(`/campus-report?${qs.toString()}`);
}

export function submitConsentedSurvey(payload: {
  branch: string;
  target_role: string;
  skills: string[];
  consent: boolean;
  college_code?: string | null;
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
  remote_only?: boolean;
}): Promise<InternshipsResponse> {
  return requestJSON<InternshipsResponse>("/internships", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchAuthConfig(): Promise<AuthConfigResponse> {
  return requestJSON<AuthConfigResponse>("/auth/config");
}

export function syncAuthSession(payload: {
  access_token?: string | null;
  user_id?: string | null;
  email: string;
  full_name?: string;
  role: "student" | "tpo";
  college_code?: string | null;
  college_name?: string | null;
  target_role?: string;
  city?: string;
  branch?: string;
  skills?: string[];
  desktop_alerts?: boolean;
}): Promise<UserProfileResponse> {
  return requestJSON<UserProfileResponse>("/auth/session", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function registerTpoCollege(payload: {
  college_code: string;
  college_name: string;
  tpo_email: string;
}): Promise<TpoRegisterResponse> {
  return requestJSON<TpoRegisterResponse>("/tpo/register", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchVideosForSkills(payload: {
  skills: string[];
  force_refresh?: boolean;
}): Promise<VideosResponse> {
  return requestJSON<VideosResponse>("/videos", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function applyToJob(payload: {
  user_id: string;
  student_name: string;
  branch: string;
  college_code?: string | null;
  job_id: string;
  title: string;
  company: string;
  location: string;
  apply_link?: string | null;
  salary_text?: string | null;
  match_percent: number;
  matched_skills?: string[];
  missing_skills?: string[];
}): Promise<ApplicationRecord> {
  return requestJSON<ApplicationRecord>("/apply", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchUserApplications(userId: string): Promise<ApplicationRecord[]> {
  return requestJSON<ApplicationRecord[]>(`/applications?user_id=${encodeURIComponent(userId)}`);
}

export function evaluateSmartAlerts(payload: {
  user_id?: string | null;
  role: string;
  city: string;
  skills: string[];
  match_score: number;
  days_inactive?: number;
  simulate_inactive?: boolean;
}): Promise<SmartAlertsResponse> {
  return requestJSON<SmartAlertsResponse>("/alerts/evaluate", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function verifyLinkedInProfile(payload: {
  linkedin_url: string;
  resume_skills: string[];
  resume_text?: string;
  resume_filename?: string | null;
  resume_file_base64?: string | null;
  linkedin_pdf_filename?: string | null;
  linkedin_pdf_base64?: string | null;
  linkedin_fallback_text?: string;
  force_refresh?: boolean;
}): Promise<LinkedInVerifyResponse> {
  return requestJSON<LinkedInVerifyResponse>("/verify-linkedin", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}
