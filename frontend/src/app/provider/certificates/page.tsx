"use client";

import { useEffect, useState } from "react";
import { Award, Printer } from "lucide-react";
import { apiFetch } from "@/lib/api";
import { useAuth } from "@/lib/auth";
import { LeafSprig } from "@/components/provider/ProviderHelpers";

export default function CertificatesPage() {
  const { user } = useAuth();
  const [meals, setMeals] = useState(0);

  useEffect(() => {
    apiFetch<{ total_meals_donated: number }>("/api/v1/provider/analytics")
      .then((d) => setMeals(d.total_meals_donated))
      .catch(() => {});
  }, []);

  const certs = [
    { title: "First 100 Meals Shared", target: 100 },
    { title: "Community Helper (500 Meals)", target: 500 },
    { title: "Sustainability Champion (1,000 Meals)", target: 1000 },
    { title: "Zero-Waste Leader (5,000 Meals)", target: 5000 },
  ];

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-end justify-between gap-4">
        <div>
          <h1 className="font-display text-3xl sm:text-[34px] font-bold tracking-[-0.02em] text-[var(--text-primary)]">
            Certificates &amp; Recognition
          </h1>
          <p className="mt-1 text-sm text-[var(--text-secondary)]">
            Digital sustainability certificates earned through verified FAIR-FOOD donations.
          </p>
        </div>
        <button onClick={() => window.print()} className="taker-btn-secondary">
          <Printer className="h-4 w-4 text-[var(--primary)]" /> Print Certificate
        </button>
      </div>

      {/* Featured Certificate */}
      <div className="relative overflow-hidden rounded-[22px] border border-[var(--border-hover)] bg-gradient-to-br from-[#171E1C] via-[#1C2820] to-[#101716] p-10 sm:p-12 text-center space-y-4 shadow-[0_14px_40px_rgba(0,0,0,0.3)]">
        <LeafSprig className="w-40 h-40 text-[#A8D66D]/15 absolute -top-6 -left-6" />
        <LeafSprig className="w-40 h-40 text-[#A8D66D]/15 absolute -bottom-6 -right-6 rotate-180" />
        <span className="h-14 w-14 mx-auto rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] flex items-center justify-center relative z-10">
          <Award className="h-7 w-7 text-[var(--primary)]" />
        </span>
        <p className="text-[11px] uppercase tracking-[0.2em] text-[var(--primary-soft)] font-semibold relative z-10">
          Certificate of Community Impact
        </p>
        <h2 className="font-display text-3xl sm:text-4xl font-bold text-[var(--text-primary)] relative z-10">
          {user?.provider_profile?.organization_name || "Partner Organization"}
        </h2>
        <p className="text-sm text-[var(--text-secondary)] max-w-lg mx-auto leading-relaxed relative z-10">
          Recognized for verified surplus food redistribution totaling{" "}
          <strong className="text-[var(--primary)] tabular-nums">
            {meals.toLocaleString()} meals donated
          </strong>{" "}
          through the FAIR-FOOD platform.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {certs.map((c) => {
          const unlocked = meals >= c.target;
          return (
            <div
              key={c.target}
              className={`taker-card p-5 space-y-2 ${
                unlocked ? "!border-[#3B6242] !bg-[#1A261E]" : "opacity-65"
              }`}
            >
              <Award
                className={`h-6 w-6 ${
                  unlocked ? "text-[var(--primary)]" : "text-[var(--text-muted)]"
                }`}
              />
              <p className="font-display font-bold text-[var(--text-primary)]">{c.title}</p>
              <p className="text-xs text-[var(--text-secondary)]">
                {unlocked
                  ? "Unlocked & verified"
                  : `${(c.target - meals).toLocaleString()} meals to go`}
              </p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
