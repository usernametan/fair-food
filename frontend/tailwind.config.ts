import type { Config } from "tailwindcss";

const config: Config = {
  content: ["./src/**/*.{js,ts,jsx,tsx,mdx}"],
  theme: {
    extend: {
      colors: {
        teagreen: "#D2CFA0",
        sage: {
          DEFAULT: "#7A764C",
          dark: "#5C5835",
          light: "#989364",
        },
        beige: "#EFE1BC",
        cornsilk: "#FDF4DD",
        papaya: "#F8DFB0",
        bronze: {
          DEFAULT: "#C98A4B",
          hover: "#B37436",
          dark: "#8F5822",
        },
        olivecharcoal: "#3B3729",
        // Warm aliases across the app
        cream: "#FDF4DD",
        stonepanel: "#F3E5C2",
        ink: "#3B3729",
        muted: "#6E634D",
        forest: { DEFAULT: "#5B5D38", hover: "#474A2B", soft: "#EBE6C6" },
        amberwarm: "#C97A2B",
        terracotta: "#B54A24",
        // Dedicated 5-color Taker Portal palette
        taker: {
          cream: "#F0EAD2",
          tea: "#DDE5B6",
          olive: "#ADC178",
          copper: "#A98467",
          copperHover: "#947156",
          brown: "#6C584C",
          brownDark: "#534339",
          surface: "#FCF9F0",
        },
      },
      fontFamily: {
        display: ["var(--font-manrope)", "Manrope", "system-ui", "sans-serif"],
        editorial: ["var(--font-serif-display)", "Georgia", "serif"],
        brand: ["var(--font-fraunces)", "Georgia", "serif"],
        sans: ["var(--font-inter)", "Inter", "system-ui", "sans-serif"],
      },
      boxShadow: {
        editorial: "0 1px 2px rgba(65,70,56,0.04), 0 8px 24px -12px rgba(65,70,56,0.09)",
        soft: "0 2px 10px rgba(65,70,56,0.06)",
      },
      keyframes: {
        shine: {
          "0%": { backgroundPosition: "0% 0%" },
          "50%": { backgroundPosition: "100% 100%" },
          "100%": { backgroundPosition: "0% 0%" },
        },
      },
      animation: {
        shine: "shine var(--duration, 10s) infinite linear",
      },
    },
  },
  plugins: [],
};

export default config;
