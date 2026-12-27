"use client";

import { usePathname } from "next/navigation";

export function PageContainer({ children }: { children: React.ReactNode }) {
  const pathname = usePathname();
  if (
    pathname === "/" ||
    pathname === "/register" ||
    pathname?.startsWith("/login") ||
    pathname?.startsWith("/admin") ||
    pathname?.startsWith("/provider") ||
    pathname?.startsWith("/taker")
  ) {
    return <main>{children}</main>;
  }
  return (
    <>
      <main className="mx-auto max-w-7xl px-4 sm:px-6 lg:px-8 py-8">{children}</main>
      <footer className="border-t border-stone-200/80 mt-16 py-6 text-center text-xs text-muted">
        FAIR-FOOD · Live surplus food coordination · Ratings are user feedback, not food-safety certification.
      </footer>
    </>
  );
}
