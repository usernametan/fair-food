import Link from "next/link";
import { ArrowRight, Clock, ShieldCheck, Store, Users } from "lucide-react";

export default function HomePage() {
  return (
    <div className="space-y-16 py-6">
      {/* Hero */}
      <section className="max-w-3xl space-y-6">
        <div className="inline-flex items-center gap-2 rounded-full bg-forest-soft px-3.5 py-1 text-xs font-medium text-forest">
          <Clock className="h-3.5 w-3.5" />
          Live surplus drops · Fixed 10-minute request window
        </div>
        <h1 className="font-serif text-5xl sm:text-6xl font-semibold tracking-tight leading-[1.08] text-ink">
          Share surplus food live.{" "}
          <span className="text-forest">Allocated fairly, automatically.</span>
        </h1>
        <p className="text-lg text-muted leading-relaxed">
          No prelisted menu. Hotels, restaurants, and canteens post fresh surplus batches as
          they become available. Nearby NGOs and community kitchens browse the live feed and
          raise requests—our automated platform assigns pickups fairly within minutes.
        </p>
      </section>

      {/* Two Distinct Portals */}
      <section className="grid grid-cols-1 md:grid-cols-2 gap-6">
        <div className="card p-8 flex flex-col justify-between gap-6 border-forest/20">
          <div className="space-y-3">
            <span className="h-12 w-12 rounded-2xl bg-forest-soft text-forest flex items-center justify-center">
              <Store className="h-6 w-6" />
            </span>
            <h2 className="font-serif text-3xl font-semibold">Food Providers</h2>
            <p className="text-sm text-muted leading-relaxed">
              For hotels, restaurants, canteens, and caterers. Upload a surplus batch in 30
              seconds, verify the 4-digit pickup code at handover, and track your community impact.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/login/provider" className="btn-primary">
              Provider Login <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/register?role=provider" className="btn-secondary">
              Register Kitchen
            </Link>
          </div>
        </div>

        <div className="card p-8 flex flex-col justify-between gap-6 border-amberwarm/30">
          <div className="space-y-3">
            <span className="h-12 w-12 rounded-2xl bg-amber-50 text-amberwarm flex items-center justify-center">
              <Users className="h-6 w-6" />
            </span>
            <h2 className="font-serif text-3xl font-semibold">Food Takers</h2>
            <p className="text-sm text-muted leading-relaxed">
              For NGOs, community kitchens, and shelters. Browse nearby live food drops, raise
              requests for the meals you need, confirm approved pickups, and collect using your OTP.
            </p>
          </div>
          <div className="flex flex-wrap gap-3">
            <Link href="/login/taker" className="btn-amber">
              Taker Login <ArrowRight className="h-4 w-4" />
            </Link>
            <Link href="/register?role=taker" className="btn-secondary">
              Register Organization
            </Link>
          </div>
        </div>
      </section>

      {/* How it works */}
      <section className="card p-8 bg-stonepanel/60 space-y-5">
        <h2 className="font-serif text-2xl font-semibold">How every surplus batch works</h2>
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          {[
            ["1", "Provider uploads batch", "Live surplus goes on the feed with a fixed 10-minute request window."],
            ["2", "Takers raise requests", "Eligible organizations request the meals they need before the timer ends."],
            ["3", "Automatic allocation", "At 00:00, our system assigns pickups fairly and asks winners to confirm."],
            ["4", "OTP handover & rating", "Confirm within 5 min, verify the 4-digit pickup code, and rate the transaction."],
          ].map(([n, title, desc]) => (
            <div key={n} className="rounded-xl bg-white border border-stone-200 p-4 space-y-1.5">
              <span className="inline-flex h-6 w-6 items-center justify-center rounded-full bg-forest-soft text-forest font-mono text-xs font-semibold">
                {n}
              </span>
              <p className="font-semibold text-sm text-ink">{title}</p>
              <p className="text-xs text-muted leading-relaxed">{desc}</p>
            </div>
          ))}
        </div>
      </section>

      {/* Discreet Admin Entrance */}
      <div className="flex items-center justify-between border-t border-stone-200 pt-6 text-xs text-muted">
        <span className="flex items-center gap-1.5">
          <ShieldCheck className="h-4 w-4 text-forest" />
          Safe handling confirmation required for every listed batch.
        </span>
        <Link href="/admin/login" className="underline hover:text-ink">
          Admin Control Center →
        </Link>
      </div>
    </div>
  );
}
