"use client";

import { useId, useState } from "react";
import { Lock, Send, ShieldAlert, Sparkles, X } from "lucide-react";
import { sendCareerChat } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import type { ChatHistoryMessage } from "@/lib/types";

interface CareerChatbotProps {
  role: string;
  city: string;
  branch: string;
  skills: string[];
  matchScore: number;
  coveredSkills: string[];
  missingSkills: string[];
}

interface UiChatMessage extends ChatHistoryMessage {
  allowed?: boolean;
  engineMode?: string;
}

function RobotMascot({
  size = 64,
  headOnly = false,
  thinking = false,
}: {
  size?: number;
  headOnly?: boolean;
  thinking?: boolean;
}) {
  const uid = useId().replace(/:/g, "");
  const gradBody = `robot-body-${uid}`;
  const gradHelmet = `robot-helmet-${uid}`;
  const gradGlow = `robot-glow-${uid}`;

  if (headOnly) {
    return (
      <svg
        width={size}
        height={size}
        viewBox="0 0 64 64"
        fill="none"
        xmlns="http://www.w3.org/2000/svg"
        aria-hidden="true"
      >
        <defs>
          <linearGradient id={gradHelmet} x1="12" y1="8" x2="54" y2="56" gradientUnits="userSpaceOnUse">
            <stop offset="0%" stopColor="#818CF8" />
            <stop offset="55%" stopColor="#6366F1" />
            <stop offset="100%" stopColor="#0891B2" />
          </linearGradient>
        </defs>
        {/* Antenna */}
        <line x1="32" y1="14" x2="32" y2="7" stroke="#67E8F9" strokeWidth="2.6" strokeLinecap="round" />
        <circle cx="32" cy="6" r="4" fill={thinking ? "#FBBF24" : "#22D3EE"} />
        <circle cx="30.8" cy="4.8" r="1.3" fill="#FFFFFF" opacity="0.85" />
        {/* Ears */}
        <rect x="7" y="27" width="6" height="14" rx="3" fill="#4F46E5" />
        <rect x="51" y="27" width="6" height="14" rx="3" fill="#0E7490" />
        {/* Head */}
        <rect x="12" y="14" width="40" height="36" rx="16" fill={`url(#${gradHelmet})`} stroke="#E0E7FF" strokeWidth="1.5" />
        {/* Visor */}
        <rect x="17" y="22" width="30" height="20" rx="9" fill="#0B1020" />
        {/* Eyes */}
        <g className="robot-eye">
          <ellipse cx="25.5" cy="31" rx="3.1" ry="3.8" fill="#22D3EE" />
          <circle cx="24.5" cy="29.6" r="1.1" fill="#FFFFFF" />
          <ellipse cx="38.5" cy="31" rx="3.1" ry="3.8" fill="#22D3EE" />
          <circle cx="37.5" cy="29.6" r="1.1" fill="#FFFFFF" />
        </g>
        {/* Rosy cheeks */}
        <ellipse cx="21" cy="36.5" rx="2.3" ry="1.2" fill="#F472B6" opacity="0.55" />
        <ellipse cx="43" cy="36.5" rx="2.3" ry="1.2" fill="#F472B6" opacity="0.55" />
        {/* Cute smile */}
        <path d="M27.5 36.5 Q32 40 36.5 36.5" stroke="#67E8F9" strokeWidth="2" strokeLinecap="round" fill="none" />
      </svg>
    );
  }

  return (
    <svg
      width={size}
      height={Math.round(size * 1.12)}
      viewBox="0 0 80 90"
      fill="none"
      xmlns="http://www.w3.org/2000/svg"
      aria-hidden="true"
      className="overflow-visible drop-shadow-[0_10px_18px_rgba(79,70,229,0.42)]"
    >
      <defs>
        <linearGradient id={gradHelmet} x1="16" y1="10" x2="64" y2="54" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#A5B4FC" />
          <stop offset="45%" stopColor="#6366F1" />
          <stop offset="100%" stopColor="#0891B2" />
        </linearGradient>
        <linearGradient id={gradBody} x1="22" y1="48" x2="58" y2="76" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#EEF2FF" />
          <stop offset="100%" stopColor="#C7D2FE" />
        </linearGradient>
        <radialGradient id={gradGlow} cx="50%" cy="50%" r="50%">
          <stop offset="0%" stopColor="#22D3EE" stopOpacity="0.95" />
          <stop offset="100%" stopColor="#6366F1" stopOpacity="0" />
        </radialGradient>
      </defs>

      {/* Hover ground shadow */}
      <ellipse cx="40" cy="84" rx="18" ry="4" fill="#020617" className="robot-shadow" />

      <g className="robot-float">
        {/* Waving Left Arm */}
        <g className="robot-wave-arm">
          <path
            d="M22 54 C14 50, 10 42, 12 36"
            stroke="#818CF8"
            strokeWidth="5.5"
            strokeLinecap="round"
            fill="none"
          />
          <circle cx="11.5" cy="35" r="4.2" fill="#22D3EE" stroke="#E0E7FF" strokeWidth="1.2" />
        </g>

        {/* Right Arm */}
        <path
          d="M58 54 C65 56, 67 62, 64 67"
          stroke="#6366F1"
          strokeWidth="5.5"
          strokeLinecap="round"
          fill="none"
        />
        <circle cx="63.5" cy="67.5" r="3.8" fill="#A5B4FC" stroke="#4F46E5" strokeWidth="1.2" />

        {/* Little Thruster Feet */}
        <rect x="28" y="71" width="9" height="7" rx="4" fill="#4F46E5" />
        <rect x="43" y="71" width="9" height="7" rx="4" fill="#0E7490" />
        <ellipse cx="32.5" cy="79" rx="3" ry="1.6" fill="#22D3EE" opacity="0.8" />
        <ellipse cx="47.5" cy="79" rx="3" ry="1.6" fill="#22D3EE" opacity="0.8" />

        {/* Rounded Cartoon Body */}
        <rect x="23" y="48" width="34" height="25" rx="12" fill={`url(#${gradBody})`} stroke="#818CF8" strokeWidth="1.6" />
        {/* Chest Core Screen */}
        <rect x="31" y="54" width="18" height="12" rx="6" fill="#1E1B4B" />
        <circle cx="40" cy="60" r="6.5" fill={`url(#${gradGlow})`} />
        <path
          d="M36 60 H38.2 L39.5 57.5 L41 62.5 L42.2 60 H44"
          stroke="#34D399"
          strokeWidth="1.8"
          strokeLinecap="round"
          strokeLinejoin="round"
        />

        {/* Antenna */}
        <line x1="40" y1="15" x2="40" y2="7" stroke="#67E8F9" strokeWidth="2.8" strokeLinecap="round" />
        <circle cx="40" cy="6.2" r="4.5" fill="#22D3EE" />
        <circle cx="38.5" cy="4.8" r="1.4" fill="#FFFFFF" opacity="0.9" />

        {/* Ear Headphones */}
        <rect x="13" y="25" width="6" height="14" rx="3" fill="#4F46E5" stroke="#C7D2FE" strokeWidth="1" />
        <rect x="61" y="25" width="6" height="14" rx="3" fill="#0E7490" stroke="#A5F3FC" strokeWidth="1" />

        {/* Rounded Robot Head */}
        <rect x="18" y="14" width="44" height="36" rx="17" fill={`url(#${gradHelmet})`} stroke="#E0E7FF" strokeWidth="1.6" />
        {/* Helmet Specular Highlight */}
        <path d="M27 18.5 Q40 16.5 52 19" stroke="#FFFFFF" strokeWidth="2" strokeLinecap="round" opacity="0.45" />

        {/* Dark Glass Visor */}
        <rect x="23" y="21.5" width="34" height="21" rx="10" fill="#0B1020" stroke="#312E81" strokeWidth="1" />

        {/* Animated Blinking Cartoon Eyes */}
        <g className="robot-eye">
          <ellipse cx="32.5" cy="31" rx="3.4" ry="4.2" fill="#22D3EE" />
          <circle cx="31.3" cy="29.4" r="1.25" fill="#FFFFFF" />
          <ellipse cx="47.5" cy="31" rx="3.4" ry="4.2" fill="#22D3EE" />
          <circle cx="46.3" cy="29.4" r="1.25" fill="#FFFFFF" />
        </g>

        {/* Cute Rosy Cheeks */}
        <ellipse cx="27.5" cy="36.5" rx="2.5" ry="1.3" fill="#F472B6" opacity="0.65" />
        <ellipse cx="52.5" cy="36.5" rx="2.5" ry="1.3" fill="#F472B6" opacity="0.65" />

        {/* Happy Cartoon Smile */}
        <path d="M35.5 36.5 Q40 40.5 44.5 36.5" stroke="#67E8F9" strokeWidth="2.1" strokeLinecap="round" fill="none" />
      </g>
    </svg>
  );
}

export function CareerChatbot({
  role,
  city,
  branch,
  skills,
  matchScore,
  coveredSkills,
  missingSkills,
}: CareerChatbotProps) {
  const { user, requireAuth } = useAuth();
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState("");
  const [busy, setBusy] = useState(false);
  const [messages, setMessages] = useState<UiChatMessage[]>([
    {
      role: "assistant",
      allowed: true,
      content: `Beep-boop! I'm **SkillBot**, your cartoon career buddy. Ask me anything about your **${role}** skill gaps, salary/stipend data in **${city}**, resume tips, or jobs to target next!`,
    },
  ]);
  const [followups, setFollowups] = useState<string[]>([
    `What should I learn first for ${role}?`,
    `What salary can I expect in ${city}?`,
    "How do I improve my resume?",
  ]);

  const handleToggle = () => {
    if (open) {
      setOpen(false);
      return;
    }
    requireAuth(
      "Sign in once to chat with SkillBot, your personalized Career Assistant",
      () => setOpen(true),
      "student"
    );
  };

  const askQuestion = async (rawText: string) => {
    const q = rawText.trim();
    if (!q || busy) return;
    setInput("");
    const nextHistory: UiChatMessage[] = [...messages, { role: "user", content: q }];
    setMessages(nextHistory);
    setBusy(true);
    try {
      const res = await sendCareerChat({
        user_id: user?.user_id ?? null,
        message: q,
        history: nextHistory.slice(-6).map((m) => ({ role: m.role, content: m.content })),
        role,
        city,
        branch,
        skills,
        match_score: matchScore,
        missing_skills: missingSkills,
        covered_skills: coveredSkills,
        use_scrapingdog_chatgpt: true,
      });
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          content: res.reply,
          allowed: res.allowed,
          engineMode: res.engine_mode,
        },
      ]);
      if (res.suggested_followups?.length) {
        setFollowups(res.suggested_followups);
      }
    } catch {
      setMessages((prev) => [
        ...prev,
        {
          role: "assistant",
          allowed: false,
          content: "Could not reach the SkillGap chat endpoint right now. Please try again in a moment.",
        },
      ]);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="no-print fixed bottom-4 right-4 z-30 sm:bottom-5 sm:right-5">
      {!open ? (
        <button
          type="button"
          onClick={handleToggle}
          aria-label="Open SkillBot Career Assistant"
          title="Ask SkillBot — Career, Salary, Resume & Skill Gaps"
          className="group flex cursor-pointer items-center gap-2 rounded-2xl bg-transparent p-0 text-left focus:outline-none"
        >
          {/* Friendly speech-bubble callout */}
          <span
            className="hidden items-center gap-1.5 rounded-2xl border px-3 py-2 shadow-xl transition-all duration-200 group-hover:-translate-x-0.5 md:flex"
            style={{
              background: "var(--glass-elevated-bg)",
              borderColor: "rgba(34, 211, 238, 0.35)",
              color: "var(--text)",
              backdropFilter: "blur(12px)",
            }}
          >
            {!user && <Lock className="h-3 w-3 shrink-0" style={{ color: "var(--accent)" }} aria-hidden="true" />}
            <span>
              <span className="block text-[11px] font-bold leading-tight">
                Hi! Need career help?
              </span>
              <span className="block text-[10px]" style={{ color: "var(--accent)" }}>
                Ask SkillBot
              </span>
            </span>
          </span>

          {/* Floating Cartoon Robot Character */}
          <span className="relative inline-flex items-center justify-center transition-transform duration-200 group-hover:scale-105">
            <RobotMascot size={66} />
            <span
              className="absolute -right-0.5 top-1 flex h-4 w-4 items-center justify-center rounded-full border text-[9px] font-bold"
              style={{
                background: user ? "#10b981" : "#6366f1",
                borderColor: "var(--surface)",
                color: "#ffffff",
              }}
              aria-hidden="true"
            >
              {user ? "AI" : <Lock className="h-2.5 w-2.5" />}
            </span>
          </span>
        </button>
      ) : (
        <div
          className="flex h-[510px] max-h-[82vh] w-[365px] max-w-[92vw] flex-col overflow-hidden rounded-2xl border shadow-2xl"
          style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          role="dialog"
          aria-label="SkillBot Career Chatbot"
        >
          {/* Header with Cartoon Robot Avatar */}
          <div
            className="flex items-center justify-between gap-2 border-b px-3.5 py-2.5"
            style={{ background: "var(--elevated)", borderColor: "var(--border)" }}
          >
            <div className="flex items-center gap-2.5">
              <span
                className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl border"
                style={{
                  background: "rgba(99, 102, 241, 0.14)",
                  borderColor: "rgba(34, 211, 238, 0.35)",
                }}
              >
                <RobotMascot size={36} headOnly thinking={busy} />
              </span>
              <div>
                <div className="flex items-center gap-1.5">
                  <p className="text-xs font-bold">SkillBot · Career Assistant</p>
                  <span className="inline-block h-2 w-2 rounded-full bg-emerald-400" title="Online" />
                </div>
                <p className="text-[10px]" style={{ color: "var(--accent)" }}>
                  Scoped to Skills, Jobs, Resumes &amp; Roadmap
                </p>
              </div>
            </div>
            <button
              type="button"
              onClick={() => setOpen(false)}
              aria-label="Close career chatbot"
              className="btn-secondary p-1.5"
            >
              <X className="h-4 w-4" aria-hidden="true" />
            </button>
          </div>

          {/* Messages */}
          <div className="themed-scrollbar flex-1 space-y-3 overflow-y-auto p-3.5 text-xs">
            {messages.map((m, idx) => (
              <div
                key={`chat-${idx}`}
                className={`flex items-end gap-1.5 ${m.role === "user" ? "justify-end" : "justify-start"}`}
              >
                {m.role === "assistant" && (
                  <span className="mb-0.5 shrink-0">
                    <RobotMascot size={24} headOnly />
                  </span>
                )}
                <div
                  className="max-w-[84%] rounded-2xl border px-3.5 py-2.5 leading-relaxed"
                  style={
                    m.role === "user"
                      ? {
                          background: "var(--brand-gradient)",
                          borderColor: "transparent",
                          color: "#ffffff",
                        }
                      : m.allowed === false
                        ? {
                            background: "rgba(251, 191, 36, 0.1)",
                            borderColor: "rgba(251, 191, 36, 0.35)",
                            color: "var(--text)",
                          }
                        : {
                            background: "var(--elevated)",
                            borderColor: "var(--border)",
                            color: "var(--text)",
                          }
                  }
                >
                  {m.allowed === false && (
                    <p className="mb-1 flex items-center gap-1 text-[10px] font-bold" style={{ color: "var(--warning)" }}>
                      <ShieldAlert className="h-3 w-3" aria-hidden="true" />
                      Career-Topic Guardrail
                    </p>
                  )}
                  <div className="whitespace-pre-wrap">{m.content}</div>
                </div>
              </div>
            ))}
            {busy && (
              <div className="flex items-end gap-1.5 justify-start">
                <RobotMascot size={24} headOnly thinking />
                <div
                  className="rounded-2xl border px-3.5 py-2 text-xs"
                  style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--muted)" }}
                >
                  SkillBot is checking market data...
                </div>
              </div>
            )}
          </div>

          {/* Suggested Follow-ups */}
          <div className="flex flex-wrap gap-1.5 border-t px-3 py-2" style={{ borderColor: "var(--border)" }}>
            {followups.slice(0, 2).map((q) => (
              <button
                key={q}
                type="button"
                disabled={busy}
                onClick={() => void askQuestion(q)}
                className="inline-flex cursor-pointer items-center gap-1 rounded-full border px-2.5 py-1 text-[10px] font-medium hover:border-cyan-400"
                style={{ borderColor: "var(--border)", background: "var(--elevated)", color: "var(--accent)" }}
              >
                <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                <span className="max-w-[200px] truncate">{q}</span>
              </button>
            ))}
          </div>

          {/* Input */}
          <form
            onSubmit={(e) => {
              e.preventDefault();
              void askQuestion(input);
            }}
            className="flex items-center gap-2 border-t p-3"
            style={{ borderColor: "var(--border)" }}
          >
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Ask SkillBot about skills, salary, jobs..."
              className="min-h-[38px] min-w-0 flex-1 rounded-xl border px-3 text-xs"
              style={{ background: "var(--elevated)", borderColor: "var(--border)", color: "var(--text)" }}
            />
            <button
              type="submit"
              disabled={!input.trim() || busy}
              aria-label="Send message"
              className="btn-primary flex min-h-[38px] min-w-[38px] items-center justify-center p-2"
            >
              <Send className="h-3.5 w-3.5" aria-hidden="true" />
            </button>
          </form>
        </div>
      )}
    </div>
  );
}
