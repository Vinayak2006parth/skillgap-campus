import type {
  AnalyzeResponse,
  ApplicationRecord,
  ApproveAutoApplyResponse,
  AuthConfigResponse,
  AutomationStatusResponse,
  AutomationVaultRequest,
  CampusReportResponse,
  CareerScanResponse,
  ChatHistoryMessage,
  ChatResponse,
  InternshipsResponse,
  LinkedInVerifyResponse,
  RecommendRolesResponse,
  ResumeParseResponse,
  RoadmapResponse,
  RoadmapWeek,
  ReportEvidenceResponse,
  RolesMetadata,
  SheetPreviewResponse,
  SheetSyncResponse,
  SmartAlertsResponse,
  SurveyResponse,
  TpoRegisterResponse,
  TpoWorkshopItem,
  TpoWorkspaceResponse,
  UnlockedJobOpportunity,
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
  user_id?: string | null;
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
  city?: string;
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

export function sendCareerChat(payload: {
  user_id?: string | null;
  message: string;
  history: ChatHistoryMessage[];
  role: string;
  city: string;
  branch: string;
  skills: string[];
  match_score: number;
  missing_skills: string[];
  covered_skills: string[];
  use_scrapingdog_chatgpt?: boolean;
}): Promise<ChatResponse> {
  return requestJSON<ChatResponse>("/chat", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export interface SheetSyncPayload {
  user_id: string;
  user_role: "student" | "tpo";
  college_code?: string | null;
  role: string;
  city: string;
  branch: string;
  skills: string[];
  match_score: number;
  post_skill_match_score?: number | null;
  covered_skills: string[];
  missing_skills: string[];
  median_pay?: string | null;
  unlock_opportunities: UnlockedJobOpportunity[];
  roadmap_weeks: RoadmapWeek[];
  google_access_token?: string | null;
  webhook_url?: string | null;
  sheet_title?: string | null;
}

export function previewGoogleSheets(payload: SheetSyncPayload): Promise<SheetPreviewResponse> {
  return requestJSON<SheetPreviewResponse>("/sheets/preview", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function syncGoogleSheets(payload: SheetSyncPayload): Promise<SheetSyncResponse> {
  return requestJSON<SheetSyncResponse>("/sheets/sync", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchTpoWorkspace(params: {
  college_code: string;
  branch: string;
  role: string;
  city: string;
}): Promise<TpoWorkspaceResponse> {
  const qs = new URLSearchParams({
    college_code: params.college_code,
    branch: params.branch,
    role: params.role,
    city: params.city,
  });
  return requestJSON<TpoWorkspaceResponse>(`/tpo/workspace?${qs.toString()}`);
}

export function seedTpoDemoBatch(payload: {
  college_code: string;
  role: string;
}): Promise<{ status: string; inserted: number }> {
  return requestJSON<{ status: string; inserted: number }>("/tpo/seed-demo", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function addTpoStudentsBulk(payload: {
  college_code: string;
  students: {
    name: string;
    email?: string;
    branch: string;
    course?: string;
    department?: string;
    backlogs?: number;
    target_role: string;
    skills: string[];
  }[];
}): Promise<{ status: string; inserted: number }> {
  return requestJSON<{ status: string; inserted: number }>("/tpo/students", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchTpoWorkshops(collegeCode: string): Promise<TpoWorkshopItem[]> {
  return requestJSON<TpoWorkshopItem[]>(
    `/tpo/workshops?college_code=${encodeURIComponent(collegeCode)}`
  );
}

export function scheduleTpoWorkshop(payload: {
  college_code: string;
  title: string;
  target_skill: string;
  branch: string;
  scheduled_date?: string;
  duration?: string;
  venue?: string;
}): Promise<TpoWorkshopItem> {
  return requestJSON<TpoWorkshopItem>("/tpo/workshops", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function deleteTpoWorkshop(workshopId: string, collegeCode: string): Promise<{ deleted: boolean }> {
  return requestJSON<{ deleted: boolean }>(
    `/tpo/workshops/${encodeURIComponent(workshopId)}?college_code=${encodeURIComponent(collegeCode)}`,
    { method: "DELETE" }
  );
}

export function linkStudentCollege(payload: {
  user_id: string;
  college_code: string | null;
}): Promise<{ status: string; college_code: string | null }> {
  return requestJSON<{ status: string; college_code: string | null }>("/student/college-link", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function scanCareerSource(payload: {
  mode: "auto" | "instagram" | "instagram_search" | "web_url";
  target: string;
  role_hint?: string;
  city_hint?: string;
  skills: string[];
  dynamic_render?: boolean;
  force_refresh?: boolean;
}): Promise<CareerScanResponse> {
  return requestJSON<CareerScanResponse>("/scan-career-source", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function saveAutomationVault(
  payload: AutomationVaultRequest
): Promise<UserProfileResponse> {
  return requestJSON<UserProfileResponse>("/automation/vault", {
    method: "POST",
    body: JSON.stringify(payload),
  });
}

export function fetchAutomationStatus(params: {
  userId: string;
  role?: string;
  city?: string;
}): Promise<AutomationStatusResponse> {
  const qs = new URLSearchParams({
    user_id: params.userId,
  });
  if (params.role) qs.set("role", params.role);
  if (params.city) qs.set("city", params.city);
  return requestJSON<AutomationStatusResponse>(`/automation/status?${qs.toString()}`);
}

export function scanAutomationNow(params: {
  userId: string;
  role?: string;
  city?: string;
  forceRefresh?: boolean;
}): Promise<AutomationStatusResponse> {
  const qs = new URLSearchParams({
    user_id: params.userId,
    force_refresh: params.forceRefresh ? "true" : "false",
  });
  if (params.role) qs.set("role", params.role);
  if (params.city) qs.set("city", params.city);
  return requestJSON<AutomationStatusResponse>(`/automation/scan-now?${qs.toString()}`, {
    method: "POST",
  });
}

export function approveAutoApply(payload: {
  user_id: string;
  queue_id: string;
  action: "approve" | "dismiss";
  edited_pitch?: string;
}): Promise<ApproveAutoApplyResponse> {
  return requestJSON<ApproveAutoApplyResponse>("/automation/approve", {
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
