"use client";

import { useMemo, useRef, useState } from "react";
import { AnimatePresence, motion } from "framer-motion";
import { Plus, Sparkles } from "lucide-react";
import { searchSkills, type SkillSuggestionMatch } from "@/lib/skillCatalog";

interface SkillInputAutocompleteProps {
  inputId: string;
  value: string;
  onChangeValue: (v: string) => void;
  existingSkills: string[];
  rolePreferredSkills?: string[];
  onAddSkill: (skill: string) => void;
  placeholder?: string;
  hasError?: boolean;
  addButtonLabel?: string;
}

export function SkillInputAutocomplete({
  inputId,
  value,
  onChangeValue,
  existingSkills,
  rolePreferredSkills = [],
  onAddSkill,
  placeholder = "Type any skill (e.g. React, py, k8s, SQL, Docker)...",
  hasError = false,
  addButtonLabel = "Add",
}: SkillInputAutocompleteProps) {
  const [open, setOpen] = useState(false);
  const [activeIdx, setActiveIdx] = useState(0);
  const blurTimerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const suggestions: SkillSuggestionMatch[] = useMemo(
    () => searchSkills(value, existingSkills, rolePreferredSkills, 8),
    [value, existingSkills, rolePreferredSkills]
  );

  const commitSkill = (skillName: string) => {
    const clean = skillName.trim();
    if (!clean) return;
    onAddSkill(clean);
    setActiveIdx(0);
    setOpen(false);
  };

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (e.key === "ArrowDown") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIdx((prev) => (prev + 1) % suggestions.length);
      }
      return;
    }

    if (e.key === "ArrowUp") {
      if (suggestions.length > 0) {
        e.preventDefault();
        setOpen(true);
        setActiveIdx((prev) => (prev - 1 + suggestions.length) % suggestions.length);
      }
      return;
    }

    if (e.key === "Escape") {
      setOpen(false);
      return;
    }

    if (e.key === "Enter" || e.key === ",") {
      e.preventDefault();
      const rawClean = value.replace(/,$/, "").trim();
      if (open && suggestions.length > 0 && rawClean.length > 0) {
        const picked = suggestions[Math.min(activeIdx, suggestions.length - 1)];
        // Prefer exact/alias match if user is typing a partial token; otherwise commit picked
        commitSkill(picked.name);
      } else {
        commitSkill(rawClean);
      }
    }
  };

  return (
    <div className="relative">
      <div className="flex min-w-0 gap-2">
        <div className="relative min-w-0 flex-1">
          <input
            id={inputId}
            type="text"
            role="combobox"
            aria-expanded={open && suggestions.length > 0}
            aria-autocomplete="list"
            aria-controls={`${inputId}-suggestions`}
            value={value}
            onFocus={() => {
              if (blurTimerRef.current) clearTimeout(blurTimerRef.current);
              setOpen(true);
            }}
            onBlur={() => {
              blurTimerRef.current = setTimeout(() => setOpen(false), 150);
            }}
            onChange={(e) => {
              onChangeValue(e.target.value);
              setActiveIdx(0);
              setOpen(true);
            }}
            onKeyDown={handleKeyDown}
            placeholder={placeholder}
            className="min-h-[44px] w-full rounded-xl border px-3.5 text-sm"
            style={{
              background: "var(--surface)",
              borderColor: hasError ? "var(--danger)" : open ? "var(--primary)" : "var(--border)",
              color: "var(--text)",
            }}
          />

          {/* Live Skill Autocomplete Dropdown */}
          <AnimatePresence>
            {open && suggestions.length > 0 && (
              <motion.ul
                id={`${inputId}-suggestions`}
                role="listbox"
                initial={{ opacity: 0, y: -4 }}
                animate={{ opacity: 1, y: 0 }}
                exit={{ opacity: 0, y: -4 }}
                transition={{ duration: 0.14 }}
                className="themed-scrollbar absolute left-0 right-0 z-50 mt-1.5 max-h-64 overflow-y-auto rounded-xl border p-1.5 shadow-2xl"
                style={{
                  background: "var(--surface)",
                  borderColor: "var(--border)",
                  boxShadow: "0 16px 40px rgba(0, 0, 0, 0.45)",
                }}
              >
                <li
                  className="px-2.5 py-1 text-[10px] font-semibold uppercase tracking-wider"
                  style={{ color: "var(--muted)" }}
                >
                  {value.trim()
                    ? `Matching skills (${suggestions.length}) — Enter or click to add`
                    : "Top suggested skills — type to search 85+ skills"}
                </li>
                {suggestions.map((item, idx) => {
                  const isActive = idx === activeIdx;
                  return (
                    <li
                      key={item.name}
                      role="option"
                      aria-selected={isActive}
                      onMouseDown={(e) => {
                        e.preventDefault();
                        commitSkill(item.name);
                      }}
                      onMouseEnter={() => setActiveIdx(idx)}
                      className="flex cursor-pointer items-center justify-between gap-2 rounded-lg px-2.5 py-2 text-xs transition-colors"
                      style={{
                        background: isActive ? "rgba(99, 102, 241, 0.18)" : "transparent",
                      }}
                    >
                      <div className="flex min-w-0 items-center gap-2">
                        <span className="font-semibold" style={{ color: "var(--text)" }}>
                          {item.name}
                        </span>
                        {item.matchedAlias && (
                          <span className="text-[11px]" style={{ color: "var(--muted)" }}>
                            via &ldquo;{item.matchedAlias}&rdquo;
                          </span>
                        )}
                        {item.isRoleRecommended && (
                          <span
                            className="inline-flex items-center gap-0.5 rounded-full px-2 py-0.5 text-[10px] font-semibold"
                            style={{
                              background: "rgba(34, 211, 238, 0.14)",
                              color: "var(--accent)",
                            }}
                          >
                            <Sparkles className="h-2.5 w-2.5" aria-hidden="true" />
                            Role fit
                          </span>
                        )}
                      </div>
                      <span
                        className="shrink-0 rounded-md px-2 py-0.5 text-[10px] font-medium"
                        style={{
                          background: "var(--elevated)",
                          color: "var(--muted)",
                        }}
                      >
                        {item.category}
                      </span>
                    </li>
                  );
                })}
              </motion.ul>
            )}
          </AnimatePresence>
        </div>

        <button
          type="button"
          onClick={() => commitSkill(value)}
          className="btn-secondary flex min-h-[44px] items-center gap-1.5 px-4 text-sm font-medium"
        >
          <Plus className="h-4 w-4" aria-hidden="true" />
          <span>{addButtonLabel}</span>
        </button>
      </div>
    </div>
  );
}
