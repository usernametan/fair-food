"use client";

import { useEffect, useState } from "react";
import {
  Area,
  AreaChart,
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

interface InsightsData {
  total_meals_collected: number;
  successful_collections: number;
  avg_meals_per_pickup: number;
  providers_collected_from: number;
  monthly_trend: { month: string; meals: number }[];
  category_distribution: { category: string; meals: number }[];
  provider_summary: { provider: string; meals: number }[];
}

const PIE_COLORS = ["#A8D66D", "#82B9C5", "#E9B96E", "#6F9B47"];

export default function CollectionInsightsPage() {
  const [data, setData] = useState<InsightsData | null>(null);

  useEffect(() => {
    apiFetch<InsightsData>("/api/v1/taker/insights").then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-[32px] font-bold text-[var(--text-primary)] tracking-tight">
          Collection Insights
        </h1>
        <p className="mt-1 text-sm text-[var(--text-secondary)]">
          Understand your organization&apos;s food collection activity based on real records.
        </p>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="taker-card p-5">
              <p className="text-xs text-[var(--text-muted)]">Meals Collected</p>
              <p className="mt-1 font-display text-3xl font-bold text-[var(--text-primary)] tabular-nums">
                {data.total_meals_collected}
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-xs text-[var(--text-muted)]">Successful Collections</p>
              <p className="mt-1 font-display text-3xl font-bold text-[var(--primary)] tabular-nums">
                {data.successful_collections}
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-xs text-[var(--text-muted)]">Avg Meals / Pickup</p>
              <p className="mt-1 font-display text-3xl font-bold text-[var(--warning)] tabular-nums">
                {data.avg_meals_per_pickup}
              </p>
            </div>
            <div className="taker-card p-5">
              <p className="text-xs text-[var(--text-muted)]">Active Providers</p>
              <p className="mt-1 font-display text-3xl font-bold text-[var(--info)] tabular-nums">
                {data.providers_collected_from}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-[1.5fr_1fr] gap-5">
            <div className="taker-card-static p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Monthly Collection Trend
              </h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart data={data.monthly_trend}>
                    <defs>
                      <linearGradient id="ins-area" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="0%" stopColor="#A8D66D" stopOpacity="0.3" />
                        <stop offset="100%" stopColor="#A8D66D" stopOpacity="0.0" />
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" stroke="#29332E" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#78847B" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#78847B" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#455B43",
                        background: "#101716",
                        color: "#E7EBDD",
                      }}
                    />
                    <Area
                      type="monotone"
                      dataKey="meals"
                      stroke="#A8D66D"
                      strokeWidth={2.5}
                      fill="url(#ins-area)"
                      dot={{ r: 4, fill: "#C5DEA0", stroke: "#101716", strokeWidth: 1.5 }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="taker-card-static p-6 space-y-3">
              <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
                Food Category Split
              </h2>
              {data.category_distribution.length === 0 ? (
                <div className="h-56 flex items-center justify-center">
                  <p className="text-sm text-[var(--text-muted)]">No completed collections recorded yet.</p>
                </div>
              ) : (
                <div className="h-56">
                  <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                      <Pie data={data.category_distribution} dataKey="meals" nameKey="category" innerRadius={50} outerRadius={82}>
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
              )}
            </div>
          </div>

          <div className="taker-card-static p-6 space-y-3">
            <h2 className="font-display text-xl font-bold text-[var(--text-primary)]">
              Provider Collection Summary
            </h2>
            {data.provider_summary.length === 0 ? (
              <p className="text-sm text-[var(--text-muted)]">No completed collections recorded yet.</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.provider_summary} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#29332E" />
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#78847B" }} />
                    <YAxis dataKey="provider" type="category" width={150} tick={{ fontSize: 12, fill: "#A5AEA6" }} />
                    <Tooltip
                      contentStyle={{
                        borderRadius: 12,
                        borderColor: "#455B43",
                        background: "#101716",
                        color: "#E7EBDD",
                      }}
                    />
                    <Bar dataKey="meals" fill="#A8D66D" radius={[0, 8, 8, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            )}
          </div>
        </>
      )}
    </div>
  );
}
