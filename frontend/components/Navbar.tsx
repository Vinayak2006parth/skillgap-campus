"use client";

import { useEffect, useState } from "react";
import { motion } from "framer-motion";
import { Building2, Columns2, Compass, GraduationCap, Moon, Radar, Sparkles, Sun } from "lucide-react";

export type AppView = "form" | "finder" | "internships" | "results" | "compare" | "campus";

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  hasResults: boolean;
  hasUnseenResults?: boolean;
}

const FALLBACK_GRADIENT = "linear-gradient(135deg, #4f46e5 0%, #6366f1 55%, #06b6d4 100%)";

export function Navbar({
  activeView,
  onNavigate,
  hasResults,
  hasUnseenResults = false,
}: NavbarProps) {
  const [theme, setTheme] = useState<"dark" | "light">("dark");

  useEffect(() => {
    const meta = document.querySelector('meta[name="color-scheme"]');
    const rafId = requestAnimationFrame(() => {
      const current = meta?.getAttribute("content");
      if (current === "light" || current === "dark") {
        setTheme(current);
      }
    });
    const onStorage = (e: StorageEvent) => {
      if (e.key === "sgc-theme" && (e.newValue === "light" || e.newValue === "dark")) {
        setTheme(e.newValue);
        meta?.setAttribute("content", e.newValue);
      }
    };
    window.addEventListener("storage", onStorage);
    return () => {
      cancelAnimationFrame(rafId);
      window.removeEventListener("storage", onStorage);
    };
  }, []);

  const toggleTheme = () => {
    const next = theme === "dark" ? "light" : "dark";
    setTheme(next);
    document.querySelector('meta[name="color-scheme"]')?.setAttribute("content", next);
    try {
      localStorage.setItem("sgc-theme", next);
    } catch {
      // ignore storage errors
    }
  };

  const navItems: {
    id: AppView;
    label: string;
    icon: React.ReactNode;
    showDot?: boolean;
  }[] = [
    { id: "form", label: "Analyzer", icon: <Compass className="h-4 w-4" aria-hidden="true" /> },
    { id: "finder", label: "Best Role", icon: <Sparkles className="h-4 w-4" aria-hidden="true" /> },
    { id: "internships", label: "Internships", icon: <GraduationCap className="h-4 w-4" aria-hidden="true" /> },
    ...(hasResults
      ? [
          {
            id: "results" as AppView,
            label: "My Results",
            icon: <Radar className="h-4 w-4" aria-hidden="true" />,
            showDot: hasUnseenResults && activeView !== "results",
          },
        ]
      : []),
    { id: "compare", label: "Compare", icon: <Columns2 className="h-4 w-4" aria-hidden="true" /> },
    { id: "campus", label: "Placement Cell", icon: <Building2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <header
      className="no-print sticky top-0 z-40 w-full border-b"
      style={{
        background: "var(--glass-bg)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderColor: "var(--glass-border)",
      }}
    >
      <div className="mx-auto flex max-w-[1240px] flex-wrap items-center justify-between gap-2.5 px-3 py-2.5 sm:px-6 lg:flex-nowrap lg:py-3">
        <button
          type="button"
          onClick={() => onNavigate("form")}
          className="group flex shrink-0 cursor-pointer items-center gap-2.5 text-left"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md transition-transform duration-500 group-hover:rotate-45 group-hover:scale-105"
            style={{ background: `var(--brand-gradient, ${FALLBACK_GRADIENT})` }}
          >
            <Radar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="block whitespace-nowrap text-sm font-bold leading-tight sm:text-base">
              SkillGap{" "}
              <span
                className="gradient-text"
                style={{ color: "var(--primary)" }}
              >
                Campus
              </span>
            </span>
            <span className="hidden whitespace-nowrap text-[11px] xl:block" style={{ color: "var(--muted)" }}>
              Live Hiring Intelligence
            </span>
          </div>
        </button>

        <nav
          aria-label="Primary views"
          className="order-3 flex w-full min-w-0 flex-wrap items-center justify-center gap-1 rounded-2xl border p-1 sm:gap-1.5 lg:order-2 lg:w-auto lg:flex-nowrap"
          style={{
            background: "var(--surface)",
            borderColor: "var(--border)",
          }}
        >
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className="relative flex min-h-[36px] shrink-0 cursor-pointer items-center gap-1.5 whitespace-nowrap rounded-xl px-2.5 py-1.5 text-xs font-medium transition-colors sm:min-h-[38px] sm:px-3 sm:text-sm"
                style={{
                  color: active ? "#ffffff" : "var(--text)",
                }}
              >
                {active && (
                  <motion.span
                    layoutId="nav-active-pill"
                    transition={{ type: "spring", stiffness: 380, damping: 32 }}
                    className="absolute inset-0 rounded-xl"
                    style={{
                      background: `var(--brand-gradient, ${FALLBACK_GRADIENT})`,
                      boxShadow: "var(--glow-shadow, 0 4px 14px rgba(99,102,241,0.35))",
                    }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {item.icon}
                  <span>{item.label}</span>
                </span>
                {item.showDot && (
                  <span
                    aria-label="Results ready"
                    className="relative z-10 ml-0.5 flex h-2 w-2"
                  >
                    <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-cyan-400 opacity-75" />
                    <span className="relative inline-flex h-2 w-2 rounded-full bg-cyan-400" />
                  </span>
                )}
              </button>
            );
          })}
        </nav>

        <div className="order-2 flex shrink-0 items-center gap-2 lg:order-3">
          <div className="hidden h-6 w-px lg:block" style={{ background: "var(--border)" }} />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="btn-secondary flex min-h-[40px] min-w-[40px] items-center justify-center p-2"
          >
            {theme === "dark" ? (
              <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
            ) : (
              <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
