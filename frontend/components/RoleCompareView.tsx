"use client";

import { useCallback, useEffect, useId, useMemo, useState } from "react";
import { motion } from "framer-motion";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Legend,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { ArrowRight, CheckCircle2, Columns2, RefreshCw, Sparkles, Trophy } from "lucide-react";
import { analyzeStudent } from "@/lib/api";
import type { AnalyzeResponse } from "@/lib/types";
import { MatchScoreRing } from "./MatchScoreRing";
import { TiltCard } from "./TiltCard";

interface RoleCompareViewProps {
  roles: string[];
  cities: string[];
  branch: string;
  city: string;
  skills: string[];
  onAdoptRole: (role: string, res: AnalyzeResponse) => void;
}

export function RoleCompareView({
  roles,
  cities,
  branch,
  city,
  skills,
  onAdoptRole,
}: RoleCompareViewProps) {
  const uid = useId().replace(/:/g, "");
  const [roleA, setRoleA] = useState(roles[0] || "Web Developer");
  const [roleB, setRoleB] = useState(roles[1] || "Data Analyst");
  const [compareCity, setCompareCity] = useState(city || "Jaipur");
  const [resA, setResA] = useState<AnalyzeResponse | null>(null);
  const [resB, setResB] = useState<AnalyzeResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState("");

  const runComparison = useCallback(async () => {
    setLoading(true);
    setError("");
    try {
      const [a, b] = await Promise.all([
        analyzeStudent({ role: roleA, city: compareCity, branch, skills }),
        analyzeStudent({ role: roleB, city: compareCity, branch, skills }),
      ]);
      setResA(a);
      setResB(b);
    } catch (err) {
      setError(err instanceof Error ? err.message : "Could not compare roles right now.");
    } finally {
      setLoading(false);
    }
  }, [roleA, roleB, compareCity, branch, skills]);

  useEffect(() => {
    const rafId = requestAnimationFrame(() => {
      void runComparison();
    });
    return () => cancelAnimationFrame(rafId);
  }, [runComparison]);

  const winner = useMemo(() => {
    if (!resA || !resB) return null;
    if (Math.abs(resA.match_score - resB.match_score) < 0.5) {
      return {
        tie: true,
        label: "Tie — Equal Fit",
        diff: 0,
        role: resA.role,
        res: resA,
      };
    }
    const aWins = resA.match_score > resB.match_score;
    return {
      tie: false,
      label: aWins ? resA.role : resB.role,
      diff: Number(Math.abs(resA.match_score - resB.match_score).toFixed(1)),
      role: aWins ? resA.role : resB.role,
      res: aWins ? resA : resB,
    };
  }, [resA, resB]);

  const groupedChartData = useMemo(() => {
    if (!resA || !resB) return [];
    const mapA = new Map(resA.top_skills.map((s) => [s.skill, Number((s.demand_share * 100).toFixed(1))]));
    const mapB = new Map(resB.top_skills.map((s) => [s.skill, Number((s.demand_share * 100).toFixed(1))]));
    const keys = Array.from(new Set([...mapA.keys(), ...mapB.keys()])).slice(0, 10);
    return keys.map((skill) => ({
      skill,
      [resA.role]: mapA.get(skill) ?? 0,
      [resB.role]: mapB.get(skill) ?? 0,
    }));
  }, [resA, resB]);

  return (
    <div className="mx-auto max-w-[1200px] space-y-6 px-4 py-8 sm:px-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <div className="flex items-center gap-2">
            <Columns2 className="h-5 w-5 text-cyan-400" aria-hidden="true" />
            <h2 className="text-2xl font-bold sm:text-3xl">Side-by-Side Role Comparison</h2>
          </div>
          <p className="mt-1 text-sm" style={{ color: "var(--muted)" }}>
            Compare your {skills.length} current skills against two target job markets simultaneously.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <select
            aria-label="First role to compare"
            value={roleA}
            onChange={(e) => setRoleA(e.target.value)}
            className="min-h-[42px] rounded-xl border px-3 text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {roles.map((r) => (
              <option key={`a-${r}`} value={r}>
                {r}
              </option>
            ))}
          </select>

          <span className="text-xs font-bold uppercase" style={{ color: "var(--muted)" }}>
            vs
          </span>

          <select
            aria-label="Second role to compare"
            value={roleB}
            onChange={(e) => setRoleB(e.target.value)}
            className="min-h-[42px] rounded-xl border px-3 text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {roles.map((r) => (
              <option key={`b-${r}`} value={r}>
                {r}
              </option>
            ))}
          </select>

          <select
            aria-label="City for role comparison"
            value={compareCity}
            onChange={(e) => setCompareCity(e.target.value)}
            className="min-h-[42px] rounded-xl border px-3 text-sm"
            style={{ background: "var(--surface)", borderColor: "var(--border)", color: "var(--text)" }}
          >
            {Array.from(new Set([compareCity, ...cities])).map((c) => (
              <option key={`c-${c}`} value={c}>
                {c}
              </option>
            ))}
          </select>

          <button
            type="button"
            onClick={runComparison}
            disabled={loading}
            className="btn-secondary flex min-h-[42px] items-center gap-1.5 px-3.5 text-xs font-semibold"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${loading ? "animate-spin" : ""}`} aria-hidden="true" />
            <span>Compare</span>
          </button>
        </div>
      </div>

      {error && (
        <div
          role="alert"
          className="rounded-2xl border px-4 py-3 text-sm"
          style={{ borderColor: "var(--danger)", background: "rgba(248, 113, 113, 0.12)" }}
        >
          {error}
        </div>
      )}

      {loading && (
        <div className="grid gap-6 md:grid-cols-2">
          <div className="skeleton-shimmer h-72" />
          <div className="skeleton-shimmer h-72" />
        </div>
      )}

      {!loading && resA && resB && winner && (
        <>
          {/* Winner Recommendation Banner */}
          <motion.div
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            className="glass-card-elevated flex flex-wrap items-center justify-between gap-4 p-5"
          >
            <div className="flex items-center gap-3.5">
              <span
                className="flex h-11 w-11 shrink-0 items-center justify-center rounded-2xl text-white shadow-md"
                style={{ background: "var(--brand-gradient)" }}
              >
                <Trophy className="h-5 w-5" aria-hidden="true" />
              </span>
              <div>
                <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--accent)" }}>
                  Strongest Career Fit in {compareCity}
                </p>
                <h3 className="text-lg font-bold">
                  {winner.tie
                    ? `${resA.role} and ${resB.role} match your skills equally`
                    : `${winner.label} is a +${winner.diff}% stronger fit for your current skills`}
                </h3>
              </div>
            </div>

            <button
              type="button"
              onClick={() => onAdoptRole(winner.role, winner.res)}
              className="btn-primary flex min-h-[44px] items-center gap-2 px-5 py-2 text-xs font-semibold sm:text-sm"
            >
              <Sparkles className="h-4 w-4" aria-hidden="true" />
              <span>Open Full Roadmap for {winner.role}</span>
              <ArrowRight className="h-4 w-4" aria-hidden="true" />
            </button>
          </motion.div>

          {/* Side-by-side TiltCards */}
          <div className="grid gap-6 md:grid-cols-2">
            {[resA, resB].map((res, idx) => {
              const isWinner = !winner.tie && winner.role === res.role;
              return (
                <TiltCard key={`${res.role}-${idx}`} className="p-6">
                  <div className="flex items-center justify-between gap-2">
                    <div>
                      <span
                        className="text-xs font-semibold uppercase tracking-wider"
                        style={{ color: idx === 0 ? "var(--primary-hover)" : "var(--accent)" }}
                      >
                        Option {idx === 0 ? "A" : "B"} · {res.total_postings} postings
                      </span>
                      <h3 className="text-xl font-bold">{res.role}</h3>
                    </div>
                    {isWinner && (
                      <span
                        className="inline-flex items-center gap-1 rounded-full px-2.5 py-1 text-xs font-semibold"
                        style={{ background: "rgba(52, 211, 153, 0.16)", color: "var(--success)" }}
                      >
                        <Trophy className="h-3.5 w-3.5" aria-hidden="true" />
                        Best Match
                      </span>
                    )}
                  </div>

                  <div className="mt-4 flex justify-center">
                    <MatchScoreRing score={res.match_score} size={156} />
                  </div>

                  <div className="mt-5 grid grid-cols-2 gap-3 border-t pt-4" style={{ borderColor: "var(--border)" }}>
                    <div className="rounded-xl p-3" style={{ background: "rgba(52, 211, 153, 0.08)" }}>
                      <p className="text-xs" style={{ color: "var(--muted)" }}>
                        Covered Top-15
                      </p>
                      <p className="tabular-nums mt-0.5 text-xl font-bold" style={{ color: "var(--success)" }}>
                        {res.covered_skills.length}
                      </p>
                    </div>
                    <div className="rounded-xl p-3" style={{ background: "rgba(248, 113, 113, 0.08)" }}>
                      <p className="text-xs" style={{ color: "var(--muted)" }}>
                        Missing Gaps
                      </p>
                      <p className="tabular-nums mt-0.5 text-xl font-bold" style={{ color: "var(--danger)" }}>
                        {res.missing_skills.length}
                      </p>
                    </div>
                  </div>

                  {res.compensation &&
                    (res.compensation.disclosed_count > 0 || res.compensation.remote_count > 0) && (
                      <div
                        className="mt-3 flex flex-wrap items-center justify-between gap-2 rounded-xl border px-3.5 py-2.5 text-xs"
                        style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                      >
                        <span style={{ color: "var(--muted)" }}>
                          Market Pay:{" "}
                          <strong className="tabular-nums" style={{ color: "var(--success)" }}>
                            {res.compensation.annual_median_lpa
                              ? `₹${res.compensation.annual_median_lpa}L/yr median`
                              : res.compensation.monthly_median_inr
                                ? `₹${Math.round(res.compensation.monthly_median_inr / 1000)}K/mo median`
                                : "Disclosed"}
                          </strong>
                        </span>
                        <span className="tabular-nums" style={{ color: "var(--accent)" }}>
                          {res.compensation.remote_count} remote
                        </span>
                      </div>
                    )}

                  <div className="mt-4">
                    <p className="text-xs font-semibold uppercase tracking-wider" style={{ color: "var(--muted)" }}>
                      Top 4 Gaps to Learn
                    </p>
                    <div className="mt-2 flex flex-wrap gap-1.5">
                      {res.missing_skills.slice(0, 4).map((m) => (
                        <span
                          key={m.skill}
                          className="rounded-full border px-2.5 py-1 text-xs"
                          style={{ borderColor: "var(--border)", background: "var(--elevated)" }}
                        >
                          {m.skill} ({(m.demand_share * 100).toFixed(0)}%)
                        </span>
                      ))}
                      {res.missing_skills.length === 0 && (
                        <span className="inline-flex items-center gap-1 text-xs" style={{ color: "var(--success)" }}>
                          <CheckCircle2 className="h-3.5 w-3.5" aria-hidden="true" /> All top skills covered!
                        </span>
                      )}
                    </div>
                  </div>
                </TiltCard>
              );
            })}
          </div>

          {/* Grouped Demand Comparison Chart */}
          <section className="glass-card p-5 sm:p-6">
            <h3 className="text-xl font-bold">Market Demand Overlap ({resA.role} vs {resB.role})</h3>
            <p className="text-sm" style={{ color: "var(--muted)" }}>
              Percentage of live postings asking for each skill across both roles in {compareCity}.
            </p>
            <div className="mt-4 h-[340px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupedChartData} margin={{ top: 8, right: 20, left: 0, bottom: 20 }}>
                  <defs>
                    <linearGradient id={`${uid}-roleA`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#818CF8" />
                      <stop offset="100%" stopColor="#6366F1" />
                    </linearGradient>
                    <linearGradient id={`${uid}-roleB`} x1="0" y1="0" x2="0" y2="1">
                      <stop offset="0%" stopColor="#22D3EE" />
                      <stop offset="100%" stopColor="#0891B2" />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" vertical={false} />
                  <XAxis dataKey="skill" stroke="var(--muted)" fontSize={11} interval={0} angle={-18} textAnchor="end" height={56} />
                  <YAxis stroke="var(--muted)" fontSize={12} tickFormatter={(v) => `${v}%`} />
                  <Tooltip
                    contentStyle={{
                      background: "var(--elevated)",
                      border: "1px solid var(--border)",
                      borderRadius: "12px",
                      fontSize: "12px",
                    }}
                  />
                  <Legend />
                  <Bar dataKey={resA.role} fill={`url(#${uid}-roleA)`} radius={[6, 6, 0, 0]} />
                  <Bar dataKey={resB.role} fill={`url(#${uid}-roleB)`} radius={[6, 6, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </section>
        </>
      )}
    </div>
  );
}
