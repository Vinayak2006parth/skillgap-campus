"use client";

import { createContext, useCallback, useContext, useEffect, useRef, useState } from "react";
import {
  evaluateSmartAlerts,
  fetchAuthConfig,
  fetchAutomationStatus,
  fetchUserApplications,
  linkStudentCollege,
  scanAutomationNow,
  syncAuthSession,
} from "./api";
import type {
  ApplicationRecord,
  AuthConfigResponse,
  AutomationStatusResponse,
  GuidedApplyTarget,
  SmartAlertsResponse,
  UserProfileResponse,
} from "./types";

interface SignInParams {
  email: string;
  fullName?: string;
  role: "student" | "tpo";
  collegeCode?: string | null;
  collegeName?: string | null;
  targetRole?: string;
  city?: string;
  branch?: string;
  skills?: string[];
  accessToken?: string | null;
}

interface AuthContextValue {
  user: UserProfileResponse | null;
  authConfig: AuthConfigResponse;
  authModalOpen: boolean;
  authModalTab: "student" | "tpo";
  authReason: string;
  applications: ApplicationRecord[];
  alerts: SmartAlertsResponse | null;
  applyTarget: GuidedApplyTarget | null;
  desktopPerm: NotificationPermission | "unsupported";
  desktopAlertsEnabled: boolean;
  inviteCollegeCode: string | null;
  automationStatus: AutomationStatusResponse | null;
  automationModalOpen: boolean;
  automationTab: "queue" | "vault";
  resumeExcerpt: string;
  setResumeExcerpt: (text: string) => void;
  updateUserProfile: (profile: UserProfileResponse) => void;
  openAutomationModal: (tab?: "queue" | "vault") => void;
  closeAutomationModal: () => void;
  refreshAutomation: (params?: {
    role?: string;
    city?: string;
    forceScan?: boolean;
  }) => Promise<AutomationStatusResponse | null>;
  openAuthModal: (tab?: "student" | "tpo", reason?: string) => void;
  closeAuthModal: () => void;
  setAuthModalTab: (tab: "student" | "tpo") => void;
  requireAuth: (reason: string, afterLogin: () => void, tab?: "student" | "tpo") => void;
  signIn: (params: SignInParams) => Promise<UserProfileResponse>;
  signInWithGoogleSupabase: (tab: "student" | "tpo", collegeCode?: string) => void;
  signOut: () => void;
  updateCollegeLink: (collegeCode: string | null) => Promise<string | null>;
  openGuidedApply: (job: GuidedApplyTarget) => void;
  closeGuidedApply: () => void;
  addLoggedApplication: (app: ApplicationRecord) => void;
  enableDesktopAlerts: () => Promise<boolean>;
  sendDesktopAlert: (title: string, body: string, onClick?: () => void) => void;
  refreshAlerts: (params: {
    role: string;
    city: string;
    skills: string[];
    matchScore: number;
    simulateInactive?: boolean;
  }) => Promise<SmartAlertsResponse | null>;
}

const AuthContext = createContext<AuthContextValue | null>(null);

const USER_STORAGE_KEY = "sgc-auth-user";
const ALERTS_PREF_KEY = "sgc-desktop-alerts";

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const [user, setUser] = useState<UserProfileResponse | null>(null);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse>({ supabase_configured: false });
  const [authModalOpen, setAuthModalOpen] = useState(false);
  const [authModalTab, setAuthModalTab] = useState<"student" | "tpo">("student");
  const [authReason, setAuthReason] = useState("");
  const [applications, setApplications] = useState<ApplicationRecord[]>([]);
  const [alerts, setAlerts] = useState<SmartAlertsResponse | null>(null);
  const [applyTarget, setApplyTarget] = useState<GuidedApplyTarget | null>(null);
  const [desktopPerm, setDesktopPerm] = useState<NotificationPermission | "unsupported">("default");
  const [desktopAlertsEnabled, setDesktopAlertsEnabled] = useState(false);
  const [inviteCollegeCode, setInviteCollegeCode] = useState<string | null>(null);
  const [automationStatus, setAutomationStatus] = useState<AutomationStatusResponse | null>(null);
  const [automationModalOpen, setAutomationModalOpen] = useState(false);
  const [automationTab, setAutomationTab] = useState<"queue" | "vault">("queue");
  const [resumeExcerpt, setResumeExcerpt] = useState("");

  const pendingActionRef = useRef<(() => void) | null>(null);
  const notifiedQueueIdsRef = useRef<Set<string>>(new Set());

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      if (typeof window !== "undefined") {
        const searchParams = new URLSearchParams(window.location.search);
        const urlCollege = searchParams.get("college");
        if (urlCollege && urlCollege.trim()) {
          setInviteCollegeCode(urlCollege.trim().toUpperCase());
        }
        if ("Notification" in window) {
          setDesktopPerm(Notification.permission);
          try {
            const pref = localStorage.getItem(ALERTS_PREF_KEY);
            setDesktopAlertsEnabled(pref === "1" && Notification.permission === "granted");
          } catch {
            // ignore storage errors
          }
        } else {
          setDesktopPerm("unsupported");
        }

        try {
          const raw = localStorage.getItem(USER_STORAGE_KEY);
          if (raw) {
            const parsed = JSON.parse(raw) as UserProfileResponse;
            if (parsed?.user_id) {
              setUser(parsed);
              void fetchUserApplications(parsed.user_id).then(setApplications).catch(() => {});
            }
          }
        } catch {
          // ignore storage errors
        }

        // Handle returning Supabase Google OAuth hash token if present
        if (window.location.hash && window.location.hash.includes("access_token=")) {
          const hashParams = new URLSearchParams(window.location.hash.replace(/^#/, ""));
          const token = hashParams.get("access_token");
          if (token) {
            let pendingRole: "student" | "tpo" = "student";
            let pendingCode: string | null = null;
            try {
              const savedMeta = sessionStorage.getItem("sgc-oauth-meta");
              if (savedMeta) {
                const parsedMeta = JSON.parse(savedMeta) as { role?: "student" | "tpo"; collegeCode?: string };
                if (parsedMeta.role === "tpo") pendingRole = "tpo";
                pendingCode = parsedMeta.collegeCode || null;
                sessionStorage.removeItem("sgc-oauth-meta");
              }
            } catch {
              // ignore
            }
            window.history.replaceState(null, "", window.location.pathname + window.location.search);
            void syncAuthSession({
              access_token: token,
              email: "google-user@skillgap.local",
              role: pendingRole,
              college_code: pendingCode,
            })
              .then((profile) => {
                setUser(profile);
                try {
                  localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
                } catch {
                  // ignore
                }
                void fetchUserApplications(profile.user_id).then(setApplications).catch(() => {});
              })
              .catch(() => {});
          }
        }
      }
    });

    fetchAuthConfig()
      .then(setAuthConfig)
      .catch(() => {});

    return () => cancelAnimationFrame(rafId);
  }, []);

  const openAuthModal = useCallback((tab: "student" | "tpo" = "student", reason = "") => {
    setAuthModalTab(tab);
    setAuthReason(reason);
    setAuthModalOpen(true);
  }, []);

  const closeAuthModal = useCallback(() => {
    setAuthModalOpen(false);
    setAuthReason("");
    pendingActionRef.current = null;
  }, []);

  const requireAuth = useCallback(
    (reason: string, afterLogin: () => void, tab: "student" | "tpo" = "student") => {
      if (user && (tab === "student" || user.role === tab)) {
        afterLogin();
        return;
      }
      pendingActionRef.current = afterLogin;
      setAuthModalTab(tab);
      setAuthReason(reason);
      setAuthModalOpen(true);
    },
    [user]
  );

  const signIn = useCallback(async (params: SignInParams): Promise<UserProfileResponse> => {
    const profile = await syncAuthSession({
      access_token: params.accessToken,
      email: params.email,
      full_name: params.fullName,
      role: params.role,
      college_code: params.collegeCode,
      college_name: params.collegeName,
      target_role: params.targetRole,
      city: params.city,
      branch: params.branch,
      skills: params.skills,
    });
    setUser(profile);
    try {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
    void fetchUserApplications(profile.user_id).then(setApplications).catch(() => {});
    setAuthModalOpen(false);
    setAuthReason("");

    const resume = pendingActionRef.current;
    pendingActionRef.current = null;
    if (resume) {
      requestAnimationFrame(() => resume());
    }
    return profile;
  }, []);

  const signInWithGoogleSupabase = useCallback(
    (tab: "student" | "tpo", collegeCode?: string) => {
      if (!authConfig.supabase_configured || !authConfig.supabase_url) return;
      try {
        sessionStorage.setItem("sgc-oauth-meta", JSON.stringify({ role: tab, collegeCode: collegeCode || "" }));
      } catch {
        // ignore
      }
      const redirectTo = window.location.origin;
      const targetUrl = `${authConfig.supabase_url.replace(/\/$/, "")}/auth/v1/authorize?provider=google&redirect_to=${encodeURIComponent(redirectTo)}`;
      // eslint-disable-next-line @next/next/no-location-assign-relative-destination
      window.location.assign(targetUrl);
    },
    [authConfig]
  );

  const signOut = useCallback(() => {
    setUser(null);
    setApplications([]);
    setAutomationStatus(null);
    notifiedQueueIdsRef.current.clear();
    pendingActionRef.current = null;
    try {
      localStorage.removeItem(USER_STORAGE_KEY);
    } catch {
      // ignore
    }
  }, []);

  const updateUserProfile = useCallback((profile: UserProfileResponse) => {
    setUser(profile);
    try {
      localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
    } catch {
      // ignore
    }
  }, []);

  const openAutomationModal = useCallback(
    (tab: "queue" | "vault" = "queue") => {
      requireAuth(
        "Sign in once to set up your Resume Vault & OK/Allow Auto-Apply Watcher",
        () => {
          setAutomationTab(tab);
          setAutomationModalOpen(true);
        },
        "student"
      );
    },
    [requireAuth]
  );

  const closeAutomationModal = useCallback(() => {
    setAutomationModalOpen(false);
  }, []);

  const openGuidedApply = useCallback(
    (job: GuidedApplyTarget) => {
      requireAuth(
        `Sign in once to generate a tailored pitch & apply to ${job.company}`,
        () => setApplyTarget(job),
        "student"
      );
    },
    [requireAuth]
  );

  const closeGuidedApply = useCallback(() => {
    setApplyTarget(null);
  }, []);

  const addLoggedApplication = useCallback((app: ApplicationRecord) => {
    setApplications((prev) => [app, ...prev.filter((p) => p.id !== app.id)]);
  }, []);

  const sendDesktopAlert = useCallback(
    (title: string, body: string, onClick?: () => void) => {
      if (typeof window === "undefined" || !("Notification" in window)) return;
      if (!desktopAlertsEnabled || Notification.permission !== "granted") return;
      try {
        const n = new Notification(title, {
          body,
          tag: "skillgap-campus-alert",
        });
        n.onclick = () => {
          window.focus();
          if (onClick) {
            onClick();
          } else {
            setAutomationTab("queue");
            setAutomationModalOpen(true);
          }
          n.close();
        };
      } catch {
        // ignore notification errors on restricted environments
      }
    },
    [desktopAlertsEnabled]
  );

  const refreshAutomation = useCallback(
    async (params?: {
      role?: string;
      city?: string;
      forceScan?: boolean;
    }): Promise<AutomationStatusResponse | null> => {
      if (!user?.user_id) return null;
      try {
        const res = params?.forceScan
          ? await scanAutomationNow({
              userId: user.user_id,
              role: params?.role || user.target_role,
              city: params?.city || user.city,
              forceRefresh: true,
            })
          : await fetchAutomationStatus({
              userId: user.user_id,
              role: params?.role || user.target_role,
              city: params?.city || user.city,
            });
        setAutomationStatus(res);

        const freshPending = res.queued_jobs.filter(
          (j) => j.status === "pending_approval" && !notifiedQueueIdsRef.current.has(j.id)
        );
        if (freshPending.length > 0 && desktopAlertsEnabled) {
          freshPending.forEach((j) => notifiedQueueIdsRef.current.add(j.id));
          const top = freshPending[0];
          sendDesktopAlert(
            `Form Pre-Filled: ${top.title} (${Math.round(top.match_percent)}% match)`,
            `${top.company} — Click here and press "OK / Allow" to auto-submit & track.`,
            () => {
              setAutomationTab("queue");
              setAutomationModalOpen(true);
            }
          );
        }
        return res;
      } catch {
        return null;
      }
    },
    [user, desktopAlertsEnabled, sendDesktopAlert]
  );

  useEffect(() => {
    if (!user?.user_id || user.role !== "student") return;
    let active = true;
    const runFetch = () => {
      if (!active) return;
      void refreshAutomation({ forceScan: Boolean(user.auto_watch_enabled) });
    };
    const initTimer = setTimeout(runFetch, 900);
    const intervalId = user.auto_watch_enabled ? setInterval(runFetch, 5 * 60 * 1000) : null;
    return () => {
      active = false;
      clearTimeout(initTimer);
      if (intervalId) clearInterval(intervalId);
    };
  }, [user?.user_id, user?.role, user?.auto_watch_enabled, refreshAutomation]);

  const enableDesktopAlerts = useCallback(async (): Promise<boolean> => {
    if (typeof window === "undefined" || !("Notification" in window)) {
      setDesktopPerm("unsupported");
      return false;
    }
    const perm = await Notification.requestPermission();
    setDesktopPerm(perm);
    const ok = perm === "granted";
    setDesktopAlertsEnabled(ok);
    try {
      localStorage.setItem(ALERTS_PREF_KEY, ok ? "1" : "0");
    } catch {
      // ignore
    }
    if (user) {
      void syncAuthSession({
        email: user.email,
        full_name: user.full_name,
        role: user.role,
        college_code: user.college_code,
        college_name: user.college_name,
        desktop_alerts: ok,
      }).catch(() => {});
    }
    if (ok) {
      try {
        new Notification("SkillGap Campus Alerts Enabled", {
          body: "You will get desktop alerts when high-match jobs or skill updates trigger.",
        });
      } catch {
        // ignore
      }
    }
    return ok;
  }, [user]);

  const refreshAlerts = useCallback(
    async (params: {
      role: string;
      city: string;
      skills: string[];
      matchScore: number;
      simulateInactive?: boolean;
    }): Promise<SmartAlertsResponse | null> => {
      try {
        const res = await evaluateSmartAlerts({
          user_id: user?.user_id ?? null,
          role: params.role,
          city: params.city,
          skills: params.skills,
          match_score: params.matchScore,
          days_inactive: user?.days_inactive ?? 0,
          simulate_inactive: params.simulateInactive ?? false,
        });
        setAlerts(res);
        const elig = res.alerts.find((a) => a.branch === "eligible");
        if (elig && desktopAlertsEnabled) {
          sendDesktopAlert(elig.title, elig.message);
        }
        return res;
      } catch {
        return null;
      }
    },
    [user, desktopAlertsEnabled, sendDesktopAlert]
  );

  const updateCollegeLink = useCallback(
    async (collegeCode: string | null): Promise<string | null> => {
      if (!user) return null;
      const clean = collegeCode?.trim() ? collegeCode.trim().toUpperCase() : null;
      const res = await linkStudentCollege({ user_id: user.user_id, college_code: clean });
      const nextUser: UserProfileResponse = {
        ...user,
        college_code: res.college_code,
      };
      setUser(nextUser);
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(nextUser));
      } catch {
        // ignore storage errors
      }
      return res.college_code;
    },
    [user]
  );

  return (
    <AuthContext.Provider
      value={{
        user,
        authConfig,
        authModalOpen,
        authModalTab,
        authReason,
        applications,
        alerts,
        applyTarget,
        desktopPerm,
        desktopAlertsEnabled,
        inviteCollegeCode,
        automationStatus,
        automationModalOpen,
        automationTab,
        resumeExcerpt,
        setResumeExcerpt,
        updateUserProfile,
        openAutomationModal,
        closeAutomationModal,
        refreshAutomation,
        openAuthModal,
        closeAuthModal,
        setAuthModalTab,
        requireAuth,
        signIn,
        signInWithGoogleSupabase,
        signOut,
        updateCollegeLink,
        openGuidedApply,
        closeGuidedApply,
        addLoggedApplication,
        enableDesktopAlerts,
        sendDesktopAlert,
        refreshAlerts,
      }}
    >
      {children}
    </AuthContext.Provider>
  );
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext);
  if (!ctx) {
    throw new Error("useAuth must be used inside <AuthProvider>");
  }
  return ctx;
}
