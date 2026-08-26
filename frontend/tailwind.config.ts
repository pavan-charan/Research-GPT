import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        background: "#090D1A",       // Deep space dark background
        surface: "#111726",          // Dark panel background
        borderGlow: "#1E293B",       // Subtle card borders
        brandBlue: "#00E5FF",        // Electric blue accent
        brandBlueHover: "#00B0FF",
        brandPurple: "#D500F9",      // Purple highlights
        brandPurpleHover: "#AA00FF",
        textPrimary: "#F8FAFC",      // High contrast white/slate
        textSecondary: "#94A3B8",    // Slate gray for paragraphs
      },
      backgroundImage: {
        "gradient-radial": "radial-gradient(var(--tw-gradient-stops))",
        "gradient-conic": "conic-gradient(from 180deg at 50% 50%, var(--tw-gradient-stops))",
        "glow-gradient": "linear-gradient(135deg, rgba(0,229,255,0.15) 0%, rgba(213,0,249,0.15) 100%)",
      },
      animation: {
        "pulse-slow": "pulse 3s cubic-bezier(0.4, 0, 0.6, 1) infinite",
        "spin-slow": "spin 8s linear infinite",
      },
    },
  },
  plugins: [],
};
export default config;
