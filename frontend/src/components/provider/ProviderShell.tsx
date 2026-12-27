"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  Check,
  History,
  Home,
  LogOut,
  Menu,
  Package,
  PlusCircle,
  Settings,
  Star,
  Truck,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { ProviderLeafMark } from "@/components/provider/ProviderHelpers";

const NAV_GROUPS = [
  {
    label: "Main",
    items: [
      { href: "/provider", label: "Dashboard", icon: Home },
      { href: "/provider/post", label: "Post Surplus Food", icon: PlusCircle },
      { href: "/provider/batches", label: "My Food Batches", icon: Package },
      { href: "/provider/pickups", label: "Allocations & Pickups", icon: Truck },
    ],
  },
  {
    label: "Impact",
    items: [
      { href: "/provider/history", label: "Donation History", icon: History },
      { href: "/provider/analytics", label: "Impact & Analytics", icon: BarChart3 },
      { href: "/provider/certificates", label: "Certificates", icon: Award },
      { href: "/provider/feedback", label: "Pickup Feedback", icon: Star },
    ],
  },
  {
    label: "Account",
    items: [
      { href: "/provider/profile", label: "Organization Profile", icon: Building2 },
      { href: "/provider/notifications", label: "Notifications", icon: Bell },
      { href: "/provider/settings", label: "Settings & Support", icon: Settings },
    ],
  },
];

export function ProviderShell({ children }: { children: React.ReactNode }) {
  const { user, loading, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();
  const [mobileOpen, setMobileOpen] = useState(false);

  const handleLogout = () => {
    logout();
    router.push("/login/provider");
  };

  if (loading) {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center text-sm text-[var(--text-secondary)]">
        Loading Provider Portal...
      </div>
    );
  }

  if (!user || user.role !== "provider") {
    return (
      <div className="min-h-screen bg-[var(--bg-primary)] flex items-center justify-center p-6">
        <div className="rounded-[20px] bg-[var(--bg-card)] border border-[var(--border)] p-8 max-w-md w-full text-center space-y-4 shadow-2xl">
          <ProviderLeafMark className="w-12 h-10 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[var(--text-primary)]">
            Provider access required
          </h1>
          <p className="text-sm text-[var(--text-secondary)]">
            Sign in with your hotel, restaurant, canteen, or caterer account.
          </p>
          <Link href="/login/provider" className="taker-btn-primary w-full">
            Go to Provider Login
          </Link>
        </div>
      </div>
    );
  }

  const sidebarContent = (
    <div className="flex flex-col h-full bg-[var(--bg-sidebar)] text-[var(--text-primary)] border-r border-[var(--border)] relative overflow-hidden">
      {/* Subtle botanical ambient light */}
      <div
        aria-hidden="true"
        className="pointer-events-none absolute -bottom-16 -left-16 h-56 w-56 rounded-full bg-[#A8D66D]/10 blur-3xl"
      />

      {/* Brand Header */}
      <div className="px-5 pt-4 pb-3 flex flex-col items-center text-center relative z-10 shrink-0">
        <button
          onClick={() => setMobileOpen(false)}
          className="lg:hidden absolute top-4 right-4 p-1 text-[var(--text-secondary)] hover:text-[var(--text-primary)]"
          aria-label="Close menu"
        >
          <X className="h-5 w-5" />
        </button>
        <Link href="/provider" className="flex flex-col items-center gap-1.5 group">
          <ProviderLeafMark className="w-9 h-7 transition-transform group-hover:scale-105" />
          <span className="font-display text-[19px] font-extrabold tracking-[0.06em] text-[var(--text-primary)] leading-none">
            FAIR-FOOD
          </span>
          <span className="text-[10.5px] tracking-wide text-[var(--text-muted)]">
            Share · Support · Sustain
          </span>
        </Link>
      </div>

      {/* Primary Navigation */}
      <nav className="flex-1 overflow-y-auto no-scrollbar px-3 space-y-2.5 pb-2 relative z-10">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-0.5">
            <p className="px-3.5 text-[9.5px] font-semibold uppercase tracking-[0.14em] text-[var(--text-muted)] pb-0.5">
              {group.label}
            </p>
            {group.items.map((item) => {
              const active =
                item.href === "/provider"
                  ? pathname === "/provider"
                  : pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setMobileOpen(false)}
                  className={`flex items-center gap-2.5 px-3.5 h-[34px] rounded-full text-[12.5px] font-medium transition duration-200 ${
                    active
                      ? "bg-gradient-to-r from-[#526B41] to-[#3B4F30] text-[var(--text-primary)] font-semibold border border-[var(--border-hover)] shadow-[0_6px_22px_rgba(168,214,109,0.12)]"
                      : "text-[var(--text-secondary)] hover:bg-[var(--bg-elevated)] hover:text-[var(--text-primary)]"
                  }`}
                >
                  <Icon
                    className={`h-[15px] w-[15px] shrink-0 transition-colors ${
                      active ? "text-[var(--primary)]" : "text-[var(--text-muted)]"
                    }`}
                  />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Pinned Verified Partner & Sign Out */}
      <div className="p-3 space-y-2 relative z-10 shrink-0">
        <div className="rounded-[14px] bg-[var(--bg-card)] border border-[var(--border)] px-3 py-2 flex items-center gap-2.5">
          <span className="h-7 w-7 rounded-full bg-[var(--primary)] text-[#080C0B] flex items-center justify-center shrink-0 shadow-[0_0_12px_rgba(168,214,109,0.22)]">
            <Check className="h-3.5 w-3.5 stroke-[2.8]" />
          </span>
          <div className="leading-tight min-w-0">
            <p className="text-xs font-semibold text-[var(--text-primary)] truncate">
              Verified Donor
            </p>
            <p className="text-[10px] text-[var(--text-muted)]">Active Partner</p>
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
      <aside className="hidden lg:block w-[226px] xl:w-[15.5%] xl:min-w-[220px] xl:max-w-[240px] shrink-0 h-screen sticky top-0">
        {sidebarContent}
      </aside>

      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[244px] h-full shadow-2xl">{sidebarContent}</div>
          <div
            className="flex-1 bg-black/65 backdrop-blur-sm"
            onClick={() => setMobileOpen(false)}
          />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col bg-[var(--bg-primary)]">
        <header className="lg:hidden px-4 py-3 border-b border-[var(--border)] bg-[var(--bg-sidebar)] flex items-center justify-between">
          <button
            onClick={() => setMobileOpen(true)}
            className="h-9 w-9 rounded-lg bg-[var(--bg-elevated)] border border-[var(--border)] flex items-center justify-center"
            aria-label="Open menu"
          >
            <Menu className="h-5 w-5 text-[var(--text-primary)]" />
          </button>
          <span className="font-display font-bold tracking-wide text-[var(--text-primary)]">
            FAIR-FOOD
          </span>
          <Link
            href="/provider/notifications"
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
