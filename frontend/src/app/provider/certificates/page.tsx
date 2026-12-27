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
          <h1 className="font-display text-3xl sm:text-4xl font-bold text-olivecharcoal">
            Certificates &amp; Recognition
          </h1>
          <p className="mt-1 text-sm text-muted">
            Digital sustainability certificates earned through verified FAIR-FOOD donations.
          </p>
        </div>
        <button onClick={() => window.print()} className="btn-secondary">
          <Printer className="h-4 w-4" /> Print Certificate
        </button>
      </div>

      {/* Featured Certificate */}
      <div className="provider-card-warm p-10 relative overflow-hidden text-center space-y-4 border-2 border-bronze/40">
        <LeafSprig className="w-36 h-36 text-sage/25 absolute -top-6 -left-6" />
        <LeafSprig className="w-36 h-36 text-bronze/25 absolute -bottom-6 -right-6 rotate-180" />
        <Award className="h-12 w-12 text-bronze-dark mx-auto" />
        <p className="text-xs uppercase tracking-[0.2em] text-sage-dark font-semibold">
          Certificate of Community Impact
        </p>
        <h2 className="font-display text-4xl font-bold text-olivecharcoal">
          {user?.provider_profile?.organization_name || "Partner Organization"}
        </h2>
        <p className="text-sm text-muted max-w-lg mx-auto leading-relaxed">
          Recognized for verified surplus food redistribution totaling{" "}
          <strong className="text-olivecharcoal">{meals.toLocaleString()} meals donated</strong>{" "}
          through the FAIR-FOOD platform.
        </p>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        {certs.map((c) => {
          const unlocked = meals >= c.target;
          return (
            <div key={c.target} className={`provider-card p-5 space-y-2 ${unlocked ? "" : "opacity-60"}`}>
              <Award className={`h-6 w-6 ${unlocked ? "text-bronze-dark" : "text-muted"}`} />
              <p className="font-display font-bold text-olivecharcoal">{c.title}</p>
              <p className="text-xs text-muted">{unlocked ? "Unlocked & verified" : `${c.target - meals} meals to go`}</p>
            </div>
          );
        })}
      </div>
    </div>
  );
}
