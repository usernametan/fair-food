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

const PIE_COLORS = ["#6F785A", "#D4A373", "#CCD5AE", "#9AA87C"];

export default function ImpactAnalyticsPage() {
  const [data, setData] = useState<AnalyticsData | null>(null);

  useEffect(() => {
    apiFetch<AnalyticsData>("/api/v1/provider/analytics").then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            Impact &amp; Analytics
          </h1>
          <p className="mt-1 text-sm text-muted">
            Measure meals donated, waste diverted, and monthly community impact for CSR reporting.
          </p>
        </div>
        <button onClick={() => window.print()} className="btn-secondary">
          <Printer className="h-4 w-4" /> Print CSR Report
        </button>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="provider-card-warm p-5">
              <p className="text-xs uppercase tracking-wider text-muted">Meals Donated</p>
              <p className="mt-1 font-display text-3xl font-bold text-olivecharcoal">
                {data.total_meals_donated.toLocaleString()}
              </p>
            </div>
            <div className="provider-card p-5">
              <p className="text-xs uppercase tracking-wider text-muted">Waste Diverted</p>
              <p className="mt-1 font-display text-3xl font-bold text-sage-dark">
                {data.waste_diverted_kg.toLocaleString()} kg
              </p>
            </div>
            <div className="provider-card p-5">
              <p className="text-xs uppercase tracking-wider text-muted">Completion Rate</p>
              <p className="mt-1 font-display text-3xl font-bold text-olivecharcoal">
                {data.pickup_completion_rate}%
              </p>
            </div>
            <div className="provider-card p-5">
              <p className="text-xs uppercase tracking-wider text-muted">Organizations Reached</p>
              <p className="mt-1 font-display text-3xl font-bold text-bronze-dark">
                {data.organizations_reached}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 provider-card p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-olivecharcoal">Monthly Donation Trend</h2>
              <div className="h-72">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.monthly_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#EAE3C9" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6B6E5F" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#6B6E5F" }} />
                    <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#E6DFC5" }} />
                    <Bar dataKey="meals" radius={[8, 8, 0, 0]}>
                      {data.monthly_trend.map((_, i, arr) => (
                        <Cell key={i} fill={i === arr.length - 1 ? "#D4A373" : "#737B5C"} />
                      ))}
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 provider-card p-6 space-y-4">
              <h2 className="font-display text-xl font-bold text-olivecharcoal">Food Category Split</h2>
              <div className="h-60">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.category_distribution} dataKey="meals" nameKey="category" innerRadius={55} outerRadius={88}>
                      {data.category_distribution.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <div className="flex flex-wrap gap-2 justify-center">
                {data.category_distribution.map((c, i) => (
                  <span key={c.category} className="inline-flex items-center gap-1.5 text-xs text-muted">
                    <span className="h-2.5 w-2.5 rounded-full" style={{ backgroundColor: PIE_COLORS[i % PIE_COLORS.length] }} />
                    {c.category} ({c.meals})
                  </span>
                ))}
              </div>
            </div>
          </div>

          <div className="provider-card p-6 space-y-4">
            <h2 className="font-display text-xl font-bold text-olivecharcoal flex items-center gap-2">
              <Award className="h-5 w-5 text-bronze-dark" /> Donation Milestones
            </h2>
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
              {data.milestones.map((m) => (
                <div
                  key={m.target}
                  className={`rounded-2xl border p-4 space-y-1.5 ${
                    m.achieved ? "bg-[#E2EAD1]/65 border-[#C5D3A8]" : "bg-cornsilk/60 border-[#E6DFC5]"
                  }`}
                >
                  <div className="flex items-center justify-between">
                    <span className="font-display font-bold text-olivecharcoal">{m.target.toLocaleString()}</span>
                    {m.achieved && <CheckCircle2 className="h-4 w-4 text-[#4A642E]" />}
                  </div>
                  <p className="text-xs text-muted">{m.label}</p>
                </div>
              ))}
            </div>
          </div>
        </>
      )}
    </div>
  );
}
