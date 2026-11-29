"use client";

import { useEffect, useState } from "react";
import { Building2, Compass, Moon, Radar, Sun } from "lucide-react";

export type AppView = "form" | "results" | "campus";

interface NavbarProps {
  activeView: AppView;
  onNavigate: (view: AppView) => void;
  hasResults: boolean;
}

export function Navbar({ activeView, onNavigate, hasResults }: NavbarProps) {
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

  const navItems: { id: AppView; label: string; icon: React.ReactNode; disabled?: boolean }[] = [
    { id: "form", label: "Skill Input", icon: <Compass className="h-4 w-4" aria-hidden="true" /> },
    {
      id: "results",
      label: "Market & Roadmap",
      icon: <Radar className="h-4 w-4" aria-hidden="true" />,
      disabled: !hasResults,
    },
    { id: "campus", label: "Placement Cell", icon: <Building2 className="h-4 w-4" aria-hidden="true" /> },
  ];

  return (
    <header
      className="sticky top-0 z-40 border-b"
      style={{
        background: "var(--glass-bg)",
        backdropFilter: "blur(14px)",
        WebkitBackdropFilter: "blur(14px)",
        borderColor: "var(--glass-border)",
      }}
    >
      <div className="mx-auto flex max-w-[1200px] items-center justify-between gap-3 px-4 py-3 sm:px-6">
        <button
          type="button"
          onClick={() => onNavigate("form")}
          className="flex cursor-pointer items-center gap-2.5 text-left"
        >
          <span
            className="flex h-9 w-9 items-center justify-center rounded-xl text-white shadow-md"
            style={{ background: "var(--brand-gradient)" }}
          >
            <Radar className="h-5 w-5" aria-hidden="true" />
          </span>
          <div>
            <span className="block text-base font-bold leading-tight">SkillGap Campus</span>
            <span className="hidden text-xs sm:block" style={{ color: "var(--muted)" }}>
              Live Hiring Intelligence
            </span>
          </div>
        </button>

        <nav aria-label="Primary views" className="flex items-center gap-1 sm:gap-2">
          {navItems.map((item) => {
            const active = activeView === item.id;
            return (
              <button
                key={item.id}
                type="button"
                disabled={item.disabled}
                onClick={() => onNavigate(item.id)}
                className="flex min-h-[44px] cursor-pointer items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-medium transition-colors sm:px-4 sm:text-sm disabled:cursor-not-allowed disabled:opacity-40"
                style={
                  active
                    ? {
                        background: "var(--brand-gradient)",
                        color: "#ffffff",
                        boxShadow: "var(--glow-shadow)",
                      }
                    : {
                        color: "var(--text)",
                        border: "1px solid transparent",
                      }
                }
              >
                {item.icon}
                <span>{item.label}</span>
              </button>
            );
          })}
        </nav>

        <button
          type="button"
          onClick={toggleTheme}
          aria-label={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          title={theme === "dark" ? "Switch to light theme" : "Switch to dark theme"}
          className="btn-secondary flex min-h-[44px] min-w-[44px] items-center justify-center p-2.5"
        >
          {theme === "dark" ? (
            <Sun className="h-4 w-4 text-amber-300" aria-hidden="true" />
          ) : (
            <Moon className="h-4 w-4 text-indigo-600" aria-hidden="true" />
          )}
        </button>
      </div>
    </header>
  );
}
