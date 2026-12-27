"use client";

import Link from "next/link";
import { usePathname, useRouter } from "next/navigation";
import { Leaf, LogOut } from "lucide-react";
import { useAuth } from "@/lib/auth";

export function Navbar() {
  const { user, logout } = useAuth();
  const pathname = usePathname();
  const router = useRouter();

  // Home, Auth screens, and Provider/Taker/Admin Portals own their full-bleed layouts
  if (
    pathname === "/" ||
    pathname === "/register" ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/provider") ||
    pathname?.startsWith("/taker")
  ) {
    return null;
  }

  const handleLogout = () => {
    logout();
    router.push("/");
  };

  return (
    <header className="sticky top-0 z-30 border-b border-stone-200/80 bg-cornsilk/90 backdrop-blur-md">
      <div className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
        <Link href="/" className="flex items-center gap-2.5">
          <span className="h-9 w-9 rounded-xl bg-sage text-cornsilk flex items-center justify-center">
            <Leaf className="h-5 w-5" />
          </span>
          <span className="font-display text-xl font-bold tracking-tight text-olivecharcoal">
            FAIR<span className="text-sage">-FOOD</span>
          </span>
        </Link>

        <nav className="hidden md:flex items-center gap-1.5 text-sm">
          {!user && (
            <>
              <Link href="/login/provider" className={`px-3 py-1.5 rounded-lg font-medium transition ${pathname === "/login/provider" ? "bg-beige text-olivecharcoal" : "text-muted hover:bg-papaya/60"}`}>
                Provider Login
              </Link>
              <Link href="/login/taker" className={`px-3 py-1.5 rounded-lg font-medium transition ${pathname === "/login/taker" ? "bg-papaya text-olivecharcoal" : "text-muted hover:bg-papaya/60"}`}>
                Taker Login
              </Link>
            </>
          )}
          {user?.role === "provider" && (
            <Link href="/provider" className="px-3 py-1.5 rounded-lg font-medium bg-beige text-olivecharcoal">
              Provider Portal
            </Link>
          )}
          {user?.role === "taker" && (
            <Link href="/taker" className="px-3 py-1.5 rounded-lg font-medium bg-papaya text-olivecharcoal">
              Live Food Feed
            </Link>
          )}
          {user?.role === "admin" && (
            <Link href="/admin" className="px-3 py-1.5 rounded-lg font-medium bg-olivecharcoal text-cornsilk">
              Admin Control Center
            </Link>
          )}
        </nav>

        <div className="flex items-center gap-2.5">
          {user ? (
            <>
              <div className="hidden sm:block text-right leading-tight">
                <p className="text-xs font-medium text-olivecharcoal">{user.full_name}</p>
                <p className="text-[11px] uppercase tracking-wider text-sage font-mono">{user.role}</p>
              </div>
              <button onClick={handleLogout} className="btn-secondary !px-3 !py-1.5 !text-xs">
                <LogOut className="h-3.5 w-3.5" /> Sign out
              </button>
            </>
          ) : (
            <Link href="/register" className="btn-bronze !py-2 !px-3.5 !text-xs">
              Join FAIR-FOOD
            </Link>
          )}
        </div>
      </div>
    </header>
  );
}
