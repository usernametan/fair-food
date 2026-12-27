"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  BarChart3,
  Bell,
  Building2,
  Check,
  ClipboardList,
  Compass,
  Globe,
  History,
  Home,
  LogOut,
  Menu,
  Star,
  Truck,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { TakerLeafMark } from "@/components/taker/TakerHelpers";

const NAV_ITEMS = [
  { href: "/taker", label: "Dashboard", icon: Home },
  { href: "/taker/explore", label: "Explore Food", icon: Compass },
  { href: "/taker/requests", label: "My Requests", icon: ClipboardList },
  { href: "/taker/pickups", label: "Pickup Management", icon: Truck },
  { href: "/taker/history", label: "Collection History", icon: History },
  { href: "/taker/insights", label: "Collection Insights", icon: BarChart3 },
  { href: "/taker/feedback", label: "Food Feedback", icon: Star },
  { href: "/taker/profile", label: "Organization Profile", icon: Building2 },
];

export function TakerShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [drawerOpen, setDrawerOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push("/login/taker");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Loading Taker Portal...
      </div>
    );
  }

  if (!user || user.role !== "taker") {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center p-6">
        <div className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border)] p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
          <TakerLeafMark className="w-12 h-10 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Taker access required
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sign in with your approved NGO, foundation, shelter, or community kitchen account.
          </p>
          <Link
            href="/login/taker"
            className="inline-flex items-center justify-center w-full rounded-full bg-[var(--primary)] px-5 py-2.5 text-sm font-semibold text-[#080C0B] hover:bg-[var(--primary-hover)] transition"
          >
            Go to Taker Login
          </Link>
        </div>
      </div>
    );
  }

  const sidebar = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--text-primary)] border-r border-[var(--border)] relative overflow-hidden">
      {/* Subtle botanical ambient light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[#A8D66D]/10 blur-3xl"
      />

      {/* Brand Header */}
      <div className="px-5 pt-5 pb-4 flex flex-col items-center text-center relative z-10 shrink-0">
        <button
          onClick={() => setDrawerOpen(false)}
          className="lg:hidden absolute top-4 right-4 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
        <Link href="/taker" className="flex flex-col items-center gap-2 group">
          <TakerLeafMark className="w-10 h-8 transition-transform group-hover:scale-105" />
          <span className="font-display text-[20px] font-extrabold tracking-[0.06em] text-[var(--text-primary)] leading-none">
            FAIR-FOOD
          </span>
          <span className="text-[11px] tracking-wide text-[var(--text-muted)]">
            Share · Support · Sustain
          </span>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 overflow-y-auto no-scrollbar px-3 space-y-1 pb-2 relative z-10">
        {NAV_ITEMS.map((item) => {
          const active =
            item.href === "/taker" ? pathname === "/taker" : pathname?.startsWith(item.href);
          const Icon = item.icon;
          return (
            <Link
              key={item.href}
              href={item.href}
              onClick={() => setDrawerOpen(false)}
              className={`flex items-center gap-3 px-4 h-[39px] rounded-full text-[13px] font-medium transition duration-200 ${
                active
                  ? "bg-gradient-to-r from-[#526B41] to-[#3B4F30] text-[var(--text-primary)] font-semibold border border-[var(--border-hover)] shadow-[0_6px_22px_rgba(168,214,109,0.12)]"
                  : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
              }`}
            >
              <Icon
                className={`h-[17px] w-[17px] shrink-0 transition-colors ${
                  active ? "text-[var(--primary)]" : "text-[var(--text-muted)]"
                }`}
              />
              <span className="truncate">{item.label}</span>
            </Link>
          );
        })}
      </nav>

      {/* Bottom Pinned Sustainability, Verified NGO & Sign Out Blocks */}
      <div className="p-3 space-y-2 relative z-10 shrink-0">
        <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--border)] px-3 py-2.5 flex items-center gap-2.5">
          <span className="h-8 w-8 rounded-full bg-[var(--bg-elevated)] border border-[var(--border-hover)] text-[var(--primary)] flex items-center justify-center shrink-0">
            <Globe className="h-3.5 w-3.5" />
          </span>
          <p className="text-[11px] font-medium leading-[1.3] text-[var(--text-secondary)]">
            Together for a zero food waste society
          </p>
        </div>

        <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--border)] px-3 py-2 flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-full bg-[var(--primary)] text-[#080C0B] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(168,214,109,0.22)]">
            <Check className="h-3.5 w-3.5 stroke-[2.8]" />
          </span>
          <div className="leading-tight min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
              Verified NGO
            </p>
            <p className="text-[10px] text-[var(--text-muted)]">Active Member</p>
          </div>
        </div>

        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-2 rounded-[12px] border border-[var(--border)] bg-[var(--bg-card)] py-2 text-xs font-medium text-[var(--text-secondary)] hover:border-[var(--border-hover)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)] transition"
        >
          <LogOut className="h-3.5 w-3.5" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[var(--bg-primary)] text-[var(--text-primary)] flex">
      <aside className="hidden lg:block w-[224px] xl:w-[15.5%] xl:min-w-[208px] xl:max-w-[236px] shrink-0 h-screen sticky top-0">
        {sidebar}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[244px] h-full shadow-2xl">{sidebar}</div>
          <div className="flex-1 bg-black/65 backdrop-blur-sm" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col bg-[var(--bg-primary)]">
        <header className="lg:hidden px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-sidebar)] flex items-center justify-between">
          <button
            onClick={() => setDrawerOpen(true)}
            className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-[var(--text-primary)]" />
          </button>
          <span className="font-display font-bold tracking-wide text-[var(--text-primary)]">
            FAIR-FOOD
          </span>
          <Link
            href="/taker/notifications"
            className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center"
            aria-label="Notifications"
          >
            <Bell className="h-4 w-4 text-[var(--text-primary)]" />
          </Link>
        </header>

        <div className="flex-1 px-4 sm:px-6 lg:px-7 py-5 w-full max-w-[1600px] mx-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
