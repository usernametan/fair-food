"use client";

import Link from "next/link";
import { ArrowLeft } from "lucide-react";
import { TealMistShader } from "@/components/TealMistShader";
import { FairFoodLogo } from "@/components/FairFoodLogo";
import { ShineBorder } from "@/components/ShineBorder";

export const AUTH_INPUT_CLS =
  "w-full h-11 rounded-xl border border-white/15 bg-white/[0.06] px-3.5 font-sans text-sm text-white placeholder:text-white/35 backdrop-blur-md transition focus:border-[#4FD1C5]/60 focus:bg-white/10 focus:outline-none focus:ring-2 focus:ring-[#4FD1C5]/20";

export const AUTH_BUTTON_CLS =
  "w-full h-11 inline-flex items-center justify-center gap-2 rounded-xl border border-white/25 bg-white/15 px-5 font-sans text-sm font-medium text-white shadow-[0_8px_28px_rgba(6,33,43,0.35)] backdrop-blur-xl transition duration-200 hover:border-white/45 hover:bg-white/25 active:scale-[0.98] disabled:opacity-50 disabled:cursor-not-allowed";

interface AuthShellProps {
  eyebrow: string;
  title: string;
  subtitle: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function AuthShell({
  eyebrow,
  title,
  subtitle,
  maxWidthClass = "max-w-[410px]",
  children,
}: AuthShellProps) {
  return (
    <div className="relative min-h-screen w-full overflow-hidden bg-[#06212B] flex flex-col">
      <TealMistShader />

      {/* Minimal floating header matching the home page */}
      <header className="relative z-20 w-full max-w-[1360px] mx-auto px-6 sm:px-10 lg:px-14 h-20 flex items-center justify-between gap-6">
        <Link href="/" className="hover:opacity-90 transition">
          <FairFoodLogo />
        </Link>

        <Link
          href="/"
          className="inline-flex items-center gap-2 rounded-full border border-white/20 bg-white/10 px-4 py-1.5 font-sans text-[12.5px] font-medium text-white/85 text-depth-nav backdrop-blur-xl transition hover:border-white/40 hover:bg-white/20 hover:text-white"
        >
          <ArrowLeft className="h-3.5 w-3.5 text-white/75" />
          <span>Back to home</span>
        </Link>
      </header>

      {/* Strictly centered glassmorphism login card with perimeter-only ShineBorder */}
      <main className="relative z-10 flex-1 w-full px-4 sm:px-6 pb-8 pt-2 flex items-center justify-center">
        <div className={`relative w-full ${maxWidthClass} overflow-hidden rounded-2xl border border-white/10 bg-[#051820]/60 p-6 sm:p-7 shadow-[inset_0_1px_0_rgba(255,255,255,0.16),0_32px_100px_rgba(0,0,0,0.6)] backdrop-blur-2xl`}>
          <ShineBorder
            borderWidth={1.5}
            duration={7}
            shineColor={["#4FD1C5", "#38BDF8", "#34D399", "#FACC15", "#FB7185", "#4FD1C5"]}
          />

          <div className="relative z-10 space-y-5">
            <div className="space-y-1.5">
              <p className="font-sans text-[10.5px] font-medium uppercase tracking-[0.2em] text-white/50">
                {eyebrow}
              </p>
              <h1 className="font-brand text-[28px] font-medium leading-tight tracking-[-0.025em] text-white text-depth-body">
                {title}
              </h1>
              <p className="font-sans text-[13px] leading-relaxed text-white/60">
                {subtitle}
              </p>
            </div>

            {children}
          </div>
        </div>
      </main>
    </div>
  );
}
