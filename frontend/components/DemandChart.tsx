"use client";

import { useId, useMemo, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import type { SkillDemandItem } from "@/lib/types";

interface DemandChartProps {
  skills: SkillDemandItem[];
  coveredSkills: string[];
  onSelectSkill: (item: SkillDemandItem) => void;
}

interface ChartDatum {
  skill: string;
  demandPct: number;
  mentionCount: number;
  totalPostings: number;
  status: "covered" | "high_gap" | "medium_gap";
  gradientKey: "covered" | "high" | "medium";
  raw: SkillDemandItem;
}

export function DemandChart({ skills, coveredSkills, onSelectSkill }: DemandChartProps) {
  const uid = useId().replace(/:/g, "");
  const [hoveredSkill, setHoveredSkill] = useState<string | null>(null);
  const [clickPulse, setClickPulse] = useState(false);

  const coveredSet = useMemo(
    () => new Set(coveredSkills.map((s) => s.toLowerCase())),
    [coveredSkills]
  );

  const data: ChartDatum[] = useMemo(
    () =>
      skills.slice(0, 15).map((item) => {
        const isCovered = coveredSet.has(item.skill.toLowerCase());
        const pct = Number((item.demand_share * 100).toFixed(1));
        let status: ChartDatum["status"] = "medium_gap";
        let gradientKey: ChartDatum["gradientKey"] = "medium";
        if (isCovered) {
          status = "covered";
          gradientKey = "covered";
        } else if (pct >= 20) {
          status = "high_gap";
          gradientKey = "high";
        }
        return {
          skill: item.skill,
          demandPct: pct,
          mentionCount: item.mention_count,
          totalPostings: item.total_postings,
          status,
          gradientKey,
          raw: item,
        };
      }),
    [skills, coveredSet]
  );

  const summaryText = useMemo(() => {
    const top3 = data.slice(0, 3).map((d) => `${d.skill} (${d.demandPct}%)`).join(", ");
    return `Top market skills ranked by weighted demand share: ${top3}. Click any bar to inspect the underlying postings.`;
  }, [data]);

  const handleBarClick = (datum?: ChartDatum) => {
    if (!datum?.raw) return;
    setClickPulse(true);
    setTimeout(() => setClickPulse(false), 320);
    onSelectSkill(datum.raw);
  };

  return (
    <div
      className="glass-card p-5 transition-all duration-300 sm:p-6"
      style={{
        borderColor: clickPulse ? "var(--accent)" : undefined,
        boxShadow: clickPulse ? "0 0 0 1px var(--accent), 0 0 24px rgba(34,211,238,0.28)" : undefined,
      }}
    >
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h3 className="text-xl font-bold">Market Skill Demand (Top 15)</h3>
          <p className="text-sm" style={{ color: "var(--muted)" }}>
            Click any bar or skill to open the posting evidence drawer.
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3 text-xs">
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-emerald-400 to-teal-300" aria-hidden="true" />
            <span>Covered</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-rose-500 to-red-400" aria-hidden="true" />
            <span>High-Priority Gap</span>
          </span>
          <span className="inline-flex items-center gap-1.5">
            <span className="h-2.5 w-2.5 rounded-full bg-gradient-to-r from-amber-500 to-yellow-300" aria-hidden="true" />
            <span>Medium Gap</span>
          </span>
        </div>
      </div>

      <p className="sr-only">{summaryText}</p>

      <div
        className="mt-5 h-[430px] w-full"
        role="img"
        aria-label={summaryText}
      >
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={data}
            layout="vertical"
            margin={{ top: 4, right: 20, left: 10, bottom: 4 }}
            onMouseLeave={() => setHoveredSkill(null)}
          >
            <defs>
              <linearGradient id={`${uid}-covered`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#10B981" stopOpacity={0.88} />
                <stop offset="100%" stopColor="#34D399" stopOpacity={1} />
              </linearGradient>
              <linearGradient id={`${uid}-high`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#E11D48" stopOpacity={0.88} />
                <stop offset="100%" stopColor="#FB7185" stopOpacity={1} />
              </linearGradient>
              <linearGradient id={`${uid}-medium`} x1="0" y1="0" x2="1" y2="0">
                <stop offset="0%" stopColor="#D97706" stopOpacity={0.88} />
                <stop offset="100%" stopColor="#FBBF24" stopOpacity={1} />
              </linearGradient>
            </defs>

            <CartesianGrid strokeDasharray="3 3" stroke="var(--border)" horizontal={false} />
            <XAxis
              type="number"
              domain={[0, 100]}
              tickFormatter={(v) => `${v}%`}
              stroke="var(--muted)"
              fontSize={12}
            />
            <YAxis
              type="category"
              dataKey="skill"
              width={122}
              stroke="var(--text)"
              fontSize={12}
              tickLine={false}
            />
            <Tooltip
              cursor={{ fill: "rgba(99, 102, 241, 0.08)" }}
              content={({ active, payload }) => {
                if (!active || !payload?.length) return null;
                const d = payload[0].payload as ChartDatum;
                return (
                  <div
                    className="tooltip-enter rounded-xl border px-3.5 py-2.5 text-xs shadow-xl"
                    style={{
                      background: "var(--elevated)",
                      borderColor: "var(--border)",
                      color: "var(--text)",
                    }}
                  >
                    <p className="font-semibold">{d.skill}</p>
                    <p className="mt-1 tabular-nums" style={{ color: "var(--muted)" }}>
                      Appears in{" "}
                      <strong style={{ color: "var(--text)" }}>
                        {d.mentionCount} of {d.totalPostings}
                      </strong>{" "}
                      postings ({d.demandPct}%)
                    </p>
                    <p className="mt-1 text-[11px]" style={{ color: "var(--accent)" }}>
                      Click bar to inspect postings →
                    </p>
                  </div>
                );
              }}
            />
            <Bar
              dataKey="demandPct"
              radius={[0, 8, 8, 0]}
              cursor="pointer"
              isAnimationActive={true}
              animationBegin={0}
              animationDuration={800}
              animationEasing="ease-out"
              onClick={(entry) => handleBarClick(entry as unknown as ChartDatum)}
              onMouseEnter={(entry) => {
                const datum = entry as unknown as ChartDatum;
                if (datum?.skill) setHoveredSkill(datum.skill);
              }}
            >
              {data.map((entry) => {
                const isHovered = hoveredSkill === entry.skill;
                return (
                  <Cell
                    key={entry.skill}
                    fill={`url(#${uid}-${entry.gradientKey})`}
                    fillOpacity={hoveredSkill && !isHovered ? 0.38 : 1}
                    stroke={isHovered ? "var(--accent)" : "transparent"}
                    strokeWidth={isHovered ? 1.5 : 0}
                  />
                );
              })}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );
}
