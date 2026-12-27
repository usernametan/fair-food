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
  HelpCircle,
  History,
  Home,
  LogOut,
  Menu,
  Settings,
  Star,
  Truck,
  Users,
  X,
} from "lucide-react";
import { useAuth } from "@/lib/auth";
import { TakerLeafMark, TakerLeafSprig } from "@/components/taker/TakerHelpers";

const NAV_GROUPS = [
  {
    label: "",
    items: [
      { href: "/taker", label: "Dashboard", icon: Home },
      { href: "/taker/explore", label: "Explore Food", icon: Compass },
      { href: "/taker/requests", label: "My Requests", icon: ClipboardList },
      { href: "/taker/pickups", label: "Pickup Management", icon: Truck },
    ],
  },
  {
    label: "",
    items: [
      { href: "/taker/history", label: "Collection History", icon: History },
      { href: "/taker/insights", label: "Collection Insights", icon: BarChart3 },
      { href: "/taker/feedback", label: "Food Feedback", icon: Star },
    ],
  },
  {
    label: "ORGANIZATION",
    items: [
      { href: "/taker/profile", label: "Organization Profile", icon: Building2 },
      { href: "/taker/team", label: "Team Management", icon: Users },
      { href: "/taker/notifications", label: "Notifications", icon: Bell },
      { href: "/taker/settings", label: "Settings", icon: Settings },
      { href: "/taker/support", label: "Help & Support", icon: HelpCircle },
    ],
  },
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
      <div className="min-h-screen bg-[#F5F0DC] flex items-center justify-center text-sm text-[#6C584C]">
        Loading Taker Portal...
      </div>
    );
  }

  if (!user || user.role !== "taker") {
    return (
      <div className="min-h-screen bg-[#F5F0DC] flex items-center justify-center p-6">
        <div className="rounded-[24px] bg-[#FFFDF4] border border-[#DDD4B8] p-8 max-w-md w-full text-center space-y-4 shadow-editorial">
          <TakerLeafMark className="w-12 h-10 mx-auto" />
          <h1 className="font-display text-2xl font-bold text-[#413A2E]">Taker access required</h1>
          <p className="text-sm text-[#6C584C]">Sign in with your approved NGO, foundation, shelter, or community kitchen account.</p>
          <Link href="/login/taker" className="inline-flex items-center justify-center w-full rounded-full bg-[#B08358] px-5 py-2.5 text-sm font-semibold text-white hover:bg-[#9B7046] transition">
            Go to Taker Login
          </Link>
        </div>
      </div>
    );
  }

  const sidebar = (
    <div className="flex flex-col h-full bg-[#DDE3C0] text-[#464232] border-r border-[#CBD2AC] relative overflow-hidden">
      {/* Subtle botanical bottom sprig behind badge */}
      <TakerLeafSprig className="w-36 h-36 text-[#8C9A63]/35 absolute bottom-10 -left-4 rotate-6" />

      {/* Centered Brand Header matching concept art */}
      <div className="px-5 pt-6 pb-4 flex flex-col items-center text-center relative z-10">
        <button onClick={() => setDrawerOpen(false)} className="lg:hidden absolute top-4 right-4 p-1 text-[#464232]">
          <X className="h-5 w-5" />
        </button>
        <Link href="/taker" className="flex flex-col items-center gap-1">
          <TakerLeafMark className="w-11 h-9" />
          <span className="font-display text-2xl font-extrabold tracking-tight text-[#3E3A2A] leading-none">
            FAIR-FOOD
          </span>
          <span className="text-[11px] text-[#66634B]">Share · Support · Sustain</span>
        </Link>
        <span className="mt-3 inline-flex items-center gap-1.5 rounded-full bg-[#92A164] px-4 py-1 text-xs font-semibold text-[#FAF8EC] shadow-xs">
          <Users className="h-3.5 w-3.5" /> Taker Portal
        </span>
      </div>

      {/* Nav Groups */}
      <nav className="flex-1 overflow-y-auto px-3.5 space-y-3 pb-4 relative z-10">
        {NAV_GROUPS.map((g, gi) => (
          <div key={gi} className={gi > 0 ? "pt-3 border-t border-[#C4CCA1]/70 space-y-1" : "space-y-1"}>
            {g.label && (
              <p className="px-3 text-[10px] font-bold uppercase tracking-[0.14em] text-[#6D6A50] mb-1.5">
                {g.label}
              </p>
            )}
            {g.items.map((item) => {
              const active =
                item.href === "/taker" ? pathname === "/taker" : pathname?.startsWith(item.href);
              const Icon = item.icon;
              return (
                <Link
                  key={item.href}
                  href={item.href}
                  onClick={() => setDrawerOpen(false)}
                  className={`flex items-center gap-3 px-4 h-[41px] rounded-full text-[13.5px] font-medium transition ${
                    active
                      ? "bg-[#FAF6E4] text-[#3B3728] font-semibold shadow-sm"
                      : "text-[#464232]/90 hover:bg-[#FAF6E4]/45 hover:text-[#333022]"
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{item.label}</span>
                </Link>
              );
            })}
          </div>
        ))}
      </nav>

      {/* Bottom Verified NGO Card matching concept art */}
      <div className="p-4 space-y-2 relative z-10">
        <div className="rounded-[16px] bg-[#FAF6E4]/95 border border-[#D4CFAF] px-3.5 py-2.5 flex items-center gap-2.5 shadow-sm">
          <span className="h-7 w-7 rounded-full bg-[#686E42] text-white flex items-center justify-center shrink-0">
            <Check className="h-4 w-4 stroke-[2.5]" />
          </span>
          <div className="leading-tight min-w-0">
            <p className="text-xs font-bold text-[#3B3728] truncate">Verified NGO</p>
            <p className="text-[10px] text-[#6F6B54]">Active Member</p>
          </div>
        </div>
        <button
          onClick={handleLogout}
          className="w-full flex items-center justify-center gap-1.5 rounded-full border border-[#BFC79B] bg-transparent py-1.5 text-[11px] font-medium text-[#524E3B] hover:bg-[#FAF6E4]/50 transition"
        >
          <LogOut className="h-3 w-3" /> Sign out
        </button>
      </div>
    </div>
  );

  return (
    <div className="min-h-screen bg-[#F5F0DC] text-[#3E3A2A] flex">
      <aside className="hidden lg:block w-[238px] shrink-0 h-screen sticky top-0">
        {sidebar}
      </aside>

      {drawerOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex">
          <div className="w-[248px] h-full shadow-2xl">{sidebar}</div>
          <div className="flex-1 bg-[#3E3A2A]/40" onClick={() => setDrawerOpen(false)} />
        </div>
      )}

      <div className="flex-1 min-w-0 flex flex-col">
        <header className="lg:hidden px-4 py-3 border-b border-[#D5CFB1] bg-[#DDE3C0] flex items-center justify-between">
          <button onClick={() => setDrawerOpen(true)} className="h-9 w-9 rounded-lg bg-[#FAF6E4] flex items-center justify-center" aria-label="Open menu">
            <Menu className="h-5 w-5 text-[#3E3A2A]" />
          </button>
          <span className="font-display font-bold text-[#3E3A2A]">FAIR-FOOD</span>
          <Link href="/taker/notifications" className="h-9 w-9 rounded-lg bg-[#FAF6E4] flex items-center justify-center">
            <Bell className="h-4 w-4 text-[#3E3A2A]" />
          </Link>
        </header>

        <div className="flex-1 px-4 sm:px-6 lg:px-8 py-5 max-w-[1440px] w-full mx-auto">
          {children}
        </div>
      </div>
    </div>
  );
}
