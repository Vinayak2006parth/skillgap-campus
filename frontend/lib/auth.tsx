"use client";

import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from "react";
import { useRouter } from "next/navigation";
import type { Session } from "@supabase/supabase-js";
import {
  evaluateSmartAlerts,
  fetchAuthConfig,
  fetchAutomationStatus,
  fetchUserApplications,
  linkStudentCollege,
  scanAutomationNow,
  syncAuthSession,
} from "./api";
import { getSupabaseClient, isSupabaseEnvConfigured } from "./supabase";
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

export interface SupabaseSignUpParams {
  fullName: string;
  email: string;
  password: string;
  role?: "student" | "tpo";
  collegeCode?: string | null;
  collegeName?: string | null;
  targetRole?: string;
  city?: string;
  branch?: string;
  skills?: string[];
}

export interface SupabaseSignInParams {
  email: string;
  password: string;
  role?: "student" | "tpo";
  collegeCode?: string | null;
  collegeName?: string | null;
  targetRole?: string;
  city?: string;
  branch?: string;
  skills?: string[];
}

export interface SignUpResult {
  needsEmailConfirmation: boolean;
  email: string;
}

interface AuthContextValue {
  user: UserProfileResponse | null;
  authReady: boolean;
  supabaseConfigured: boolean;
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
  requireAuth: (reason: string, afterLogin: () => void, tab?: "student" | "tpo", redirectNext?: string) => void;
  signIn: (params: SignInParams) => Promise<UserProfileResponse>;
  signUpWithSupabase: (params: SupabaseSignUpParams) => Promise<SignUpResult>;
  signInWithSupabase: (params: SupabaseSignInParams) => Promise<UserProfileResponse>;
  signInWithGoogleSupabase: (tab: "student" | "tpo", collegeCode?: string) => Promise<void>;
  signOut: () => Promise<void>;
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
const PENDING_APPLY_KEY = "sgc-pending-apply-job";

function formatAuthError(message: string): string {
  const lower = message.toLowerCase();
  if (lower.includes("invalid login credentials")) {
    return "Invalid email or password. Please check your credentials and try again.";
  }
  if (lower.includes("email not confirmed")) {
    return "Please confirm your email address using the verification link sent to your inbox before signing in.";
  }
  if (lower.includes("user already registered") || lower.includes("already been registered")) {
    return "An account with this email already exists. Please sign in instead.";
  }
  if (lower.includes("password should be at least")) {
    return "Password must be at least 6 characters long.";
  }
  return message;
}

export function AuthProvider({ children }: { children: React.ReactNode }) {
  const router = useRouter();
  const [user, setUser] = useState<UserProfileResponse | null>(null);
  const [authReady, setAuthReady] = useState(false);
  const [authConfig, setAuthConfig] = useState<AuthConfigResponse>({
    supabase_configured: isSupabaseEnvConfigured(),
  });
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

  const supabase = useMemo(
    () => getSupabaseClient(authConfig.supabase_url, authConfig.supabase_anon_key),
    [authConfig.supabase_url, authConfig.supabase_anon_key]
  );

  const supabaseConfigured = Boolean(supabase);

  const syncSessionProfile = useCallback(
    async (
      session: Session,
      overrides?: Partial<Omit<SignInParams, "email" | "accessToken">>
    ): Promise<UserProfileResponse> => {
      const sbUser = session.user;
      const meta = (sbUser.user_metadata || {}) as Record<string, unknown>;
      const resolvedEmail = sbUser.email || "";
      const resolvedName =
        overrides?.fullName?.trim() ||
        (typeof meta.full_name === "string" ? meta.full_name.trim() : "") ||
        resolvedEmail.split("@")[0] ||
        "Student";
      const resolvedRole: "student" | "tpo" =
        overrides?.role || (meta.role === "tpo" ? "tpo" : "student");
      const resolvedCollegeCode =
        overrides?.collegeCode ??
        (typeof meta.college_code === "string" && meta.college_code.trim()
          ? meta.college_code.trim().toUpperCase()
          : null);

      const client = getSupabaseClient(authConfig.supabase_url, authConfig.supabase_anon_key);
      if (client) {
        try {
          await client.from("profiles").upsert(
            {
              id: sbUser.id,
              full_name: resolvedName,
              email: resolvedEmail,
              role: resolvedRole,
            },
            { onConflict: "id" }
          );
        } catch {
          // profiles table may not be created yet; do not block login
        }
      }

      let profile: UserProfileResponse;
      try {
        profile = await syncAuthSession({
          access_token: session.access_token,
          user_id: sbUser.id,
          email: resolvedEmail,
          full_name: resolvedName,
          role: resolvedRole,
          college_code: resolvedCollegeCode,
          college_name: overrides?.collegeName ?? null,
          target_role: overrides?.targetRole,
          city: overrides?.city,
          branch: overrides?.branch,
          skills: overrides?.skills,
        });
      } catch {
        profile = {
          user_id: sbUser.id,
          email: resolvedEmail,
          full_name: resolvedName,
          role: resolvedRole,
          college_code: resolvedCollegeCode,
          college_name: overrides?.collegeName ?? null,
          target_role: overrides?.targetRole || "Web Developer",
          city: overrides?.city || "Jaipur",
          branch: overrides?.branch || "CSE",
          skills: overrides?.skills || [],
          desktop_alerts: false,
          days_inactive: 0,
          is_inactive: false,
          auth_mode: "supabase",
          created_at: sbUser.created_at || new Date().toISOString(),
        };
      }

      setUser(profile);
      try {
        localStorage.setItem(USER_STORAGE_KEY, JSON.stringify(profile));
      } catch {
        // ignore storage errors
      }
      void fetchUserApplications(profile.user_id).then(setApplications).catch(() => {});
      return profile;
    },
    [authConfig.supabase_url, authConfig.supabase_anon_key]
  );

  // Initialize notifications + fetch backend auth config
  useEffect(() => {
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
          // ignore
        }
      } else {
        setDesktopPerm("unsupported");
      }
    }

    let cancelled = false;
    fetchAuthConfig()
      .then((cfg) => {
        if (!cancelled) {
          setAuthConfig((prev) => ({
            supabase_configured: cfg.supabase_configured || isSupabaseEnvConfigured(),
            supabase_url: cfg.supabase_url ?? prev.supabase_url,
            supabase_anon_key: cfg.supabase_anon_key ?? prev.supabase_anon_key,
          }));
        }
      })
      .catch(() => {
        // Backend config optional if NEXT_PUBLIC_SUPABASE_* is set
      });

    return () => {
      cancelled = true;
    };
  }, []);

  // Load initial Supabase session & listen to auth state changes
  useEffect(() => {
    let mounted = true;

    if (!supabase) {
      // Fallback: restore local user if Supabase is not yet configured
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
        // ignore
      }
      setAuthReady(true);
      return;
    }

    void supabase.auth
      .getSession()
      .then(async ({ data }) => {
        if (!mounted) return;
        if (data.session) {
          await syncSessionProfile(data.session);
        } else {
          setUser(null);
          try {
            localStorage.removeItem(USER_STORAGE_KEY);
          } catch {
            // ignore
          }
        }
      })
      .finally(() => {
        if (mounted) setAuthReady(true);
      });

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (!mounted) return;
      if (event === "SIGNED_OUT" || !session) {
        setUser(null);
        setApplications([]);
        try {
          localStorage.removeItem(USER_STORAGE_KEY);
        } catch {
          // ignore
        }
      } else if (
        event === "SIGNED_IN" ||
        event === "TOKEN_REFRESHED" ||
        event === "USER_UPDATED"
      ) {
        void syncSessionProfile(session);
      }
    });

    return () => {
      mounted = false;
      subscription.unsubscribe();
    };
  }, [supabase, syncSessionProfile]);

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
    (
      reason: string,
      afterLogin: () => void,
      tab: "student" | "tpo" = "student",
      redirectNext?: string
    ) => {
      if (user && (tab === "student" || user.role === tab)) {
        afterLogin();
        return;
      }
      if (!user) {
        const target =
          redirectNext ||
          (typeof window !== "undefined" ? `${window.location.pathname}${window.location.search}` : "/");
        router.push(`/login?next=${encodeURIComponent(target)}`);
        return;
      }
      pendingActionRef.current = afterLogin;
      setAuthModalTab(tab);
      setAuthReason(reason);
      setAuthModalOpen(true);
    },
    [user, router]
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

  const signUpWithSupabase = useCallback(
    async (params: SupabaseSignUpParams): Promise<SignUpResult> => {
      if (!supabase) {
        throw new Error(
          "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env."
        );
      }

      const role = params.role || "student";
      const cleanEmail = params.email.trim().toLowerCase();
      const cleanName = params.fullName.trim();
      const cleanCode = params.collegeCode?.trim().toUpperCase() || null;

      const { data, error } = await supabase.auth.signUp({
        email: cleanEmail,
        password: params.password,
        options: {
          emailRedirectTo: typeof window !== "undefined" ? `${window.location.origin}/login` : undefined,
          data: {
            full_name: cleanName,
            role,
            college_code: cleanCode,
          },
        },
      });

      if (error) {
        throw new Error(formatAuthError(error.message));
      }

      // Supabase returns an empty identities array when email already exists and confirmation is enabled
      if (data.user && Array.isArray(data.user.identities) && data.user.identities.length === 0) {
        throw new Error("An account with this email already exists. Please sign in instead.");
      }

      if (data.session) {
        await syncSessionProfile(data.session, {
          fullName: cleanName,
          role,
          collegeCode: cleanCode,
          collegeName: params.collegeName,
          targetRole: params.targetRole,
          city: params.city,
          branch: params.branch,
          skills: params.skills,
        });
        setAuthModalOpen(false);
        setAuthReason("");
        const resume = pendingActionRef.current;
        pendingActionRef.current = null;
        if (resume) requestAnimationFrame(() => resume());
        return { needsEmailConfirmation: false, email: cleanEmail };
      }

      return { needsEmailConfirmation: true, email: cleanEmail };
    },
    [supabase, syncSessionProfile]
  );

  const signInWithSupabase = useCallback(
    async (params: SupabaseSignInParams): Promise<UserProfileResponse> => {
      if (!supabase) {
        throw new Error(
          "Supabase is not configured. Set NEXT_PUBLIC_SUPABASE_URL and NEXT_PUBLIC_SUPABASE_ANON_KEY in frontend/.env."
        );
      }

      const { data, error } = await supabase.auth.signInWithPassword({
        email: params.email.trim().toLowerCase(),
        password: params.password,
      });

      if (error) {
        throw new Error(formatAuthError(error.message));
      }
      if (!data.session) {
        throw new Error("Unable to establish a session. Please verify your email or try again.");
      }

      const profile = await syncSessionProfile(data.session, {
        role: params.role,
        collegeCode: params.collegeCode,
        collegeName: params.collegeName,
        targetRole: params.targetRole,
        city: params.city,
        branch: params.branch,
        skills: params.skills,
      });

      setAuthModalOpen(false);
      setAuthReason("");
      const resume = pendingActionRef.current;
      pendingActionRef.current = null;
      if (resume) {
        requestAnimationFrame(() => resume());
      }
      return profile;
    },
    [supabase, syncSessionProfile]
  );

  const signInWithGoogleSupabase = useCallback(
    async (tab: "student" | "tpo", collegeCode?: string) => {
      if (!supabase) return;
      try {
        sessionStorage.setItem("sgc-oauth-meta", JSON.stringify({ role: tab, collegeCode: collegeCode || "" }));
      } catch {
        // ignore
      }
      await supabase.auth.signInWithOAuth({
        provider: "google",
        options: {
          redirectTo: window.location.origin,
        },
      });
    },
    [supabase]
  );

  const signOut = useCallback(async () => {
    if (supabase) {
      try {
        await supabase.auth.signOut();
      } catch {
        // ignore network errors during signOut
      }
    }
    setUser(null);
    setApplications([]);
    setAutomationStatus(null);
    notifiedQueueIdsRef.current.clear();
    setAlerts(null);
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
  // }, [supabase]);

  const openGuidedApply = useCallback(
    (job: GuidedApplyTarget) => {
      if (!user) {
        try {
          sessionStorage.setItem(PENDING_APPLY_KEY, JSON.stringify(job));
        } catch {
          // ignore
        }
        const target =
          typeof window !== "undefined"
            ? `${window.location.pathname}${window.location.search || "?view=results"}`
            : "/?view=results";
        router.push(`/login?next=${encodeURIComponent(target)}`);
        return;
      }
      setApplyTarget(job);
    },
    [user, router]
  );

  // Restore any pending Guided Apply target after login redirect
  useEffect(() => {
    if (!authReady || !user) return;
    try {
      const raw = sessionStorage.getItem(PENDING_APPLY_KEY);
      if (raw) {
        sessionStorage.removeItem(PENDING_APPLY_KEY);
        const parsed = JSON.parse(raw) as GuidedApplyTarget;
        if (parsed?.job_id) {
          setApplyTarget(parsed);
        }
      }
    } catch {
      // ignore
    }
  }, [authReady, user]);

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
        authReady,
        supabaseConfigured,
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
        signUpWithSupabase,
        signInWithSupabase,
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
