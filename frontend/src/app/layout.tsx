import type { Metadata } from "next";
import { Fraunces, Instrument_Serif, Inter, Manrope } from "next/font/google";
import "./globals.css";
import { AuthProvider } from "@/lib/auth";
import { Navbar } from "@/components/Navbar";
import { PageContainer } from "@/components/PageContainer";

const manrope = Manrope({
  subsets: ["latin"],
  variable: "--font-manrope",
  weight: ["500", "600", "700", "800"],
});

const inter = Inter({
  subsets: ["latin"],
  variable: "--font-inter",
});

const instrumentSerif = Instrument_Serif({
  subsets: ["latin"],
  weight: "400",
  style: ["normal", "italic"],
  variable: "--font-serif-display",
});

const fraunces = Fraunces({
  subsets: ["latin"],
  weight: ["400", "500", "600"],
  variable: "--font-fraunces",
});

export const metadata: Metadata = {
  title: "FAIR-FOOD — Live Surplus Food Redistribution",
  description: "Connecting food providers with NGOs and community kitchens fairly and automatically.",
};

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html lang="en" className={`${manrope.variable} ${inter.variable} ${instrumentSerif.variable} ${fraunces.variable}`}>
      <body className="min-h-screen bg-cornsilk text-olivecharcoal font-sans">
        <AuthProvider>
          <Navbar />
          <PageContainer>{children}</PageContainer>
        </AuthProvider>
      </body>
    </html>
  );
}
