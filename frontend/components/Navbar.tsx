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
    disabled?: boolean;
    showDot?: boolean;
  }[] = [
    { id: "form", label: "Skill Input", icon: <Compass className="h-4 w-4" aria-hidden="true" /> },
    { id: "finder", label: "Find Best Role", icon: <Sparkles className="h-4 w-4" aria-hidden="true" /> },
    { id: "internships", label: "2nd/3rd Yr Internships", icon: <GraduationCap className="h-4 w-4" aria-hidden="true" /> },
    {
      id: "results",
      label: "Market & Roadmap",
      icon: <Radar className="h-4 w-4" aria-hidden="true" />,
      disabled: !hasResults,
      showDot: hasResults && hasUnseenResults && activeView !== "results",
    },
    {
      id: "compare",
      label: "Compare Roles",
      icon: <Columns2 className="h-4 w-4" aria-hidden="true" />,
    },
    { id: "campus", label: "Placement Cell", icon: <Building2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <header
      className="no-print sticky top-0 z-40 border-b"
      style={{
        background: "var(--glass-bg)",
        backdropFilter: "blur(16px)",
        WebkitBackdropFilter: "blur(16px)",
        borderColor: "var(--glass-border)",
      }}
    >
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-2 px-3 py-2.5 sm:gap-3 sm:px-6 sm:py-3">
        <button
          type="button"
          onClick={() => onNavigate("form")}
          className="group flex cursor-pointer items-center gap-2.5 text-left"
        >
          <span
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-xl text-white shadow-md transition-transform duration-500 group-hover:rotate-45 group-hover:scale-105"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Radar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="block text-sm font-bold leading-tight sm:text-base">
              SkillGap <span className="gradient-text">Campus</span>
            </span>
            <span className="hidden text-[11px] sm:block" style={{ color: "var(--muted)" }}>
              Live Hiring Intelligence
            </span>
          </div>
        </button>

        <nav
          aria-label="Primary views"
          className="flex items-center gap-1 rounded-2xl border p-1 sm:gap-1.5"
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
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                title={item.label}
                className="relative flex min-h-[40px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-1.5 text-xs font-medium transition-colors sm:px-3.5 sm:text-sm disabled:cursor-not-allowed disabled:opacity-40"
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
                      background: "var(--brand-gradient)",
                      boxShadow: "var(--glow-shadow)",
                    }}
                  />
                )}
                <span className="relative z-10 flex items-center gap-1.5">
                  {item.icon}
                  <span className="hidden md:inline">{item.label}</span>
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

        <div className="flex items-center gap-2">
          <div className="hidden h-6 w-px sm:block" style={{ background: "var(--border)" }} />
          <button
            type="button"
            onClick={toggleTheme}
            aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
            className="btn-secondary flex min-h-[42px] min-w-[42px] items-center justify-center p-2"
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
