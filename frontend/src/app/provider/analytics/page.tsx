"use client";

import { useEffect, useState } from "react";
import { Award, CheckCircle2, Printer } from "lucide-react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from "recharts";
import { apiFetch } from "@/lib/api";

interface AnalyticsData {
  total_meals_donated: number;
  waste_diverted_kg: number;
  completed_donations: number;
  organizations_reached: number;
  pickup_completion_rate: number;
  monthly_trend: { month: string; meals: number }[];
  category_distribution: { category: string; meals: number }[];
  milestones: { target: number; label: string; achieved: boolean }[];
}

const PIE_COLORS = ["#A8D66D", "#82B9C5", "#E9B96E", "#6F9B47"];

export default function ImpactAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsData>("/api/v1/provider/analytics").then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Impact &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Measure meals donated, waste diverted, and monthly community impact for CSR reporting.
          </p>
        </div>
        <button onClick={() => window.print()} className="taker-btn-secondary">
          <Printer className="h-4 w-4 text-[var(--primary)]" /> Print CSR Report
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="taker-card p-5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Meals Donated
              </p>
              <p className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {data.total_meals_donated.toLocaleString()}
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Waste Diverted
              </p>
              <p className="mt-1.5 font-display text-3xl font-bold text-[var(--primary)] tabular-nums">
                {data.waste_diverted_kg.toLocaleString()} kg
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Completion Rate
              </p>
              <p className="mt-1.5 font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {data.pickup_completion_rate}%
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-[11px] uppercase tracking-[0.12em] text-[var(--text-muted)]">
                Organizations Reached
              </p>
              <p className="mt-1.5 font-display text-3xl font-bold text-[var(--info)] tabular-nums">
                {data.organizations_reached}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.45fr_1fr] gap-5">
            <div className="taker-card-static p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Monthly Donation Trend
              </h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#29332E" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#A5AEA6" }} axisLine={false} tickLine={false} />
                    <YAxis tick={{ fontSize: 12, fill: "#A5AEA6" }} axisLine={false} tickLine={false} />
                    <Tooltip
                      cursor={{ fill: "rgba(168, 214, 109, 0.08)" }}
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#455B43",
                        background: "#101716",
                        color: "#E7EBDD",
                      }}
                    />
                    <Bar dataKey="meals" radius={[8, 8, 0, 0]}>
                      {data.monthly_trend.map((_, i, arr) => (
                        <Cell key={i} fill={i === arr.length - 1 ? "#A8D66D" : "#455B43"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="taker-card-static p-6 space-y-4 flex flex-col">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Food Category Split
              </h2>
              {data.category_distribution.length === 0 ? (
                <div className="flex-1 flex items-center justify-center py-12 text-sm text-[var(--text-muted)]">
                  No completed donations recorded yet.
                </div>
              ) : (
                <>
                  <div className="h-60">
                    <ResponsiveContainer width="100%" height="100%">
                      <PieChart>
                        <Pie
                          data={data.category_distribution}
                          dataKey="meals"
                          nameKey="category"
                          innerRadius={55}
                          outerRadius={88}
                          stroke="#171E1C"
                          strokeWidth={2}
                        >
                          {data.category_distribution.map((_, i) => (
                            <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                          ))}
                        </Pie>
                        <Tooltip
                          contentStyle={{
                            borderRadius: 12,
                            borderColor: "#455B43",
                            background: "#101716",
                            color: "#E7EBDD",
                          }}
                        />
                      </PieChart>
                    </ResponsiveContainer>
                  </div>
                  <div className="flex flex-wrap gap-3 justify-center">
                    {data.category_distribution.map((c, i) => (
                      <span
                        key={c.category}
                        className="inline-flex items-center gap-1.5 text-xs text-[var(--text-secondary)] capitalize"
                      >
                        <span
                          className="h-2.5 w-2.5 rounded-full"
                          style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }}
                        />
                        {c.category.replace("_", " ")} ({c.meals})
                      </span>
                    ))}
                  </div>
                </>
              )}
            </div>
          </div>

          <div className="taker-card-static p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)] flex items-center gap-2">
              <Award className="h-5 w-5 text-[var(--primary)]" /> Donation Milestones
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.milestones.map((m) => (
                <div
                  key={m.target}
                  className={`rounded-[14px] border p-4 space-y-1.5 ${
                    m.achieved
                      ? "bg-[#1D2F22] border-[#3B6242]"
                      : "bg-[#0D1412] border-[var(--border)]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-lg text-[var(--text-primary)] tabular-nums">
                      {m.target.toLocaleString()}
                    </span>
                    {m.achieved && <CheckCircle2 className="h-4 w-4 text-[var(--primary)]" />}
                  </div>
                  <p className="text-xs text-[var(--text-secondary)]">{m.label}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
