"use client";

import { useState } from "react";
import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import {
  Award,
  BarChart3,
  Bell,
  Building2,
  CheckCircle2,
  History,
  Home,
  Leaf,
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
import { HeritageSkyline, LeafSprig } from "@/components/provider/ProviderHelpers";

const NAV_GROUPS = [
  {
    label: "Main Menu",
    items: [
      { href: "/provider", label: "Dashboard", icon: Home },
      { href: "/provider/post", label: "Post Surplus Food", icon: PlusCircle },
      { href: "/provider/batches", label: "My Food Batches", icon: Package },
      { href: "/provider/pickups", label: "Allocations & Pickups", icon: Truck },
    ],
  },
  {
    label: "Donation Management",
    items: [
      { href: "/provider/history", label: "Donation History", icon: History },
      { href: "/provider/analytics", label: "Impact & Analytics", icon: BarChart3 },
      { href: "/provider/certificates", label: "Certificates", icon: Award },
      { href: "/provider/feedback", label: "Pickup Feedback", icon: Star },
    ],
  },
  {
    label: "Organization",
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
      <div className="min-h-screen bg-cornsilk flex items-center justify-center text-sm text-muted">
        Loading Provider Portal...
      </div>
    );
  }

  if (!user || user.role !== "provider") {
    return (
      <div className="min-h-screen bg-cornsilk flex items-center justify-center p-6">
        <div className="provider-card p-8 max-w-md w-full text-center space-y-4">
          <span className="h-12 w-12 mx-auto rounded-2xl bg-beige text-sage flex items-center justify-center">
            <Leaf className="h-6 w-6" />
          </span>
          <h1 className="font-display text-2xl font-bold text-olivecharcoal">Provider access required</h1>
          <p className="text-sm text-muted">Sign in with your hotel, restaurant, canteen, or caterer account.</p>
          <Link href="/login/provider" className="btn-bronze w-full">
            Go to Provider Login
          </Link>
        </div>
      </div>
    );
  }

  const orgName = user.provider_profile?.organization_name || user.full_name;
  const isVerified = user.provider_profile?.is_verified ?? true;
  const todayLabel = new Date().toLocaleDateString(undefined, {
    weekday: "long",
    month: "short",
    day: "numeric",
    year: "numeric",
  });

  const sidebarContent = (
    <div className="flex flex-col h-full bg-gradient-to-b from-[#7B744B] via-[#6B643E] to-[#595232] text-[#FDF2D4] relative overflow-hidden">
      {/* Subtle botanical motif */}
      <LeafSprig className="w-40 h-40 text-[#F8DFB0]/20 absolute -bottom-2 -left-6 rotate-12" />
      <LeafSprig className="w-28 h-28 text-[#E8C98A]/18 absolute top-52 -right-8 -rotate-45" />

      {/* Brand */}
      <div className="px-5 pt-6 pb-5 flex items-center justify-between relative z-10">
        <Link href="/provider" className="flex flex-col items-start gap-1">
          <div className="flex items-center gap-2.5">
            <span className="h-9 w-9 rounded-xl bg-teagreen/25 border border-cornsilk/25 flex items-center justify-center">
              <Leaf className="h-5 w-5 text-cornsilk" />
            </span>
            <span className="font-display text-xl font-bold tracking-tight text-cornsilk">
              FAIR-FOOD
            </span>
          </div>
          <span className="text-[11px] text-cornsilk/70 pl-0.5">Good food. Fair distribution.</span>
        </Link>
        <button onClick={() => setMobileOpen(false)} className="lg:hidden p-1 text-cornsilk/80">
          <X className="h-5 w-5" />
        </button>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3.5 space-y-5 pb-4 relative z-10">
        {NAV_GROUPS.map((group) => (
          <div key={group.label} className="space-y-1">
            <p className="px-3 text-[10px] font-semibold uppercase tracking-[0.14em] text-cornsilk/55 mb-1.5">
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
                  className={`flex items-center gap-3 px-3.5 py-2.5 rounded-xl text-[13.5px] font-medium transition ${
                    active
                      ? "bg-[#F8E9C4] text-[#3B3729] shadow-sm"
                      : "text-[#FDF2D4]/88 hover:bg-[#F8DFB0]/14 hover:text-[#FFF8E4]"
                  }`}
                >
                  <Icon className={`h-4 w-4 shrink-0 ${active ? "text-[#7A5424]" : "text-[#F8DFB0]/80"}`} />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom tagline + heritage skyline + logout */}
      <div className="pt-3 border-t border-[#F8DFB0]/15 space-y-2 relative z-10">
        <p className="text-[11px] text-center text-[#FDF2D4]/80 leading-snug px-4">
          Together for a<br />zero-waste future.
        </p>
        <div className="px-4">
          <button
            onClick={handleLogout}
            className="w-full flex items-center justify-center gap-2 rounded-xl border border-[#F8DFB0]/25 bg-[#F8DFB0]/12 py-1.5 text-xs font-medium text-[#FDF2D4] hover:bg-[#F8DFB0]/22 transition"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
        <HeritageSkyline className="w-full h-12 text-[#F8DFB0]/18 -mb-1" />
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-cornsilk flex">
      {/* Desktop Fixed Sidebar (~250px) */}
      <aside className="hidden lg:block w-[252px] shrink-0 h-screen sticky top-0 p-3 pr-0">
        <div className="h-full rounded-[24px] overflow-hidden shadow-editorial">
          {sidebarContent}
        </div>
      </aside>

      {/* Mobile Drawer */}
      {mobileOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[260px] h-full shadow-2xl">{sidebarContent}</div>
          <div className="flex-1 bg-olivecharcoal/40 backdrop-blur-[1px]" onClick={() => setMobileOpen(false)} />
        </div>
      )}

      {/* Main Content */}
      <div className="flex-1 min-w-0 flex flex-col">
        {/* Compact Editorial Top Bar */}
        <header className="px-5 sm:px-8 lg:px-10 pt-5 pb-3 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              onClick={() => setMobileOpen(true)}
              className="lg:hidden h-10 w-10 rounded-xl bg-beige/70 border border-[#DDD5B8] flex items-center justify-center text-olivecharcoal"
              aria-label="Open navigation"
            >
              <Menu className="h-5 w-5" />
            </button>
            <p className="text-[11px] font-semibold uppercase tracking-[0.14em] text-[#7D826E] truncate">
              {todayLabel}
            </p>
          </div>

          <div className="flex items-center gap-3 shrink-0">
            <Link
              href="/provider/notifications"
              className="h-10 w-10 rounded-full bg-[#FFF8E6] border border-[#E6CFA5] flex items-center justify-center text-olivecharcoal hover:bg-[#F8DFB0] transition shadow-sm"
              aria-label="Notifications"
            >
              <Bell className="h-4.5 w-4.5" />
            </Link>
            <Link
              href="/provider/profile"
              className="flex items-center gap-2.5 rounded-full bg-[#FFF8E6] border border-[#E6CFA5] pl-1.5 pr-3.5 py-1 hover:bg-[#F8DFB0]/70 transition shadow-sm"
            >
              <span className="h-8 w-8 rounded-full bg-[#F1DBA9] text-[#6E4B1F] font-display font-bold text-sm flex items-center justify-center">
                {orgName.charAt(0).toUpperCase()}
              </span>
              <div className="hidden sm:block leading-tight text-left">
                <p className="text-xs font-semibold text-olivecharcoal">{orgName}</p>
                {isVerified && (
                  <p className="text-[10px] text-[#5B682B] font-medium flex items-center gap-0.5">
                    Verified <CheckCircle2 className="h-2.5 w-2.5" />
                  </p>
                )}
              </div>
            </Link>
          </div>
        </header>

        <div className="flex-1 px-5 sm:px-8 lg:px-10 pb-12 pt-1 max-w-[1440px] w-full">
          {children}
        </div>
      </div>
    </div>
  );
}
