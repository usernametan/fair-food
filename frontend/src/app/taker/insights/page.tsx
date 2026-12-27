"use client";

import { useEffect, useState } from "react";
import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Line,
  LineChart,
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

const PIE_COLORS = ["#ADC178", "#6C584C", "#A98467", "#DDE5B6"];

export default function CollectionInsightsPage() {
  const [data, setData] = useState<InsightsData | null>(null);

  useEffect(() => {
    apiFetch<InsightsData>("/api/v1/taker/insights").then(setData).catch(() => {});
  }, []);

  return (
    <div className="space-y-6">
      <div>
        <h1 className="font-display text-3xl sm:text-4xl font-bold text-taker-brownDark">Collection Insights</h1>
        <p className="mt-1 text-sm text-taker-brown/75">Understand your organization&apos;s food collection activity based on real records.</p>
      </div>

      {data && (
        <>
          <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
            <div className="rounded-[18px] bg-taker-surface border border-taker-brown/12 p-5"><p className="text-xs text-taker-brown/70">Meals Collected</p><p className="mt-1 font-display text-3xl font-bold text-taker-brownDark">{data.total_meals_collected}</p></div>
            <div className="rounded-[18px] bg-taker-tea/60 border border-taker-olive/50 p-5"><p className="text-xs text-taker-brown/70">Successful Collections</p><p className="mt-1 font-display text-3xl font-bold text-taker-brownDark">{data.successful_collections}</p></div>
            <div className="rounded-[18px] bg-taker-surface border border-taker-brown/12 p-5"><p className="text-xs text-taker-brown/70">Avg Meals / Pickup</p><p className="mt-1 font-display text-3xl font-bold text-taker-copper">{data.avg_meals_per_pickup}</p></div>
            <div className="rounded-[18px] bg-taker-tea/60 border border-taker-olive/50 p-5"><p className="text-xs text-taker-brown/70">Active Providers</p><p className="mt-1 font-display text-3xl font-bold text-taker-brownDark">{data.providers_collected_from}</p></div>
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-12 gap-5">
            <div className="lg:col-span-7 rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-3">
              <h2 className="font-display text-xl font-bold text-taker-brownDark">Monthly Collection Trend</h2>
              <div className="h-64">
                <ResponsiveContainer width="100%" height="100%">
                  <LineChart data={data.monthly_trend}>
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                    <XAxis dataKey="month" tick={{ fontSize: 12, fill: "#6C584C" }} />
                    <YAxis tick={{ fontSize: 12, fill: "#6C584C" }} />
                    <Tooltip contentStyle={{ borderRadius: 12, borderColor: "#DDE5B6", background: "#FCF9F0" }} />
                    <Line type="monotone" dataKey="meals" stroke="#ADC178" strokeWidth={3} dot={{ r: 4, fill: "#A98467" }} />
                  </LineChart>
                </ResponsiveContainer>
              </div>
            </div>

            <div className="lg:col-span-5 rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-3">
              <h2 className="font-display text-xl font-bold text-taker-brownDark">Food Category Split</h2>
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie data={data.category_distribution} dataKey="meals" nameKey="category" innerRadius={50} outerRadius={82}>
                      {data.category_distribution.map((_, i) => (
                        <Cell key={i} fill={PIE_COLORS[i % PIE_COLORS.length]} />
                      ))}
                    </Pie>
                    <Tooltip />
                  </PieChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>

          <div className="rounded-[20px] bg-taker-surface border border-taker-brown/12 p-6 shadow-editorial space-y-3">
            <h2 className="font-display text-xl font-bold text-taker-brownDark">Provider Collection Summary</h2>
            {data.provider_summary.length === 0 ? (
              <p className="text-sm text-taker-brown/70">No completed collections recorded yet.</p>
            ) : (
              <div className="h-56">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.provider_summary} layout="vertical">
                    <CartesianGrid strokeDasharray="3 3" stroke="#E5DEC9" />
                    <XAxis type="number" tick={{ fontSize: 12, fill: "#6C584C" }} />
                    <YAxis dataKey="provider" type="category" width={150} tick={{ fontSize: 12, fill: "#6C584C" }} />
                    <Tooltip />
                    <Bar dataKey="meals" fill="#A98467" radius={[0, 8, 8, 0]} />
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
