import type { Config } from "tailwindcss";
import animate from "tailwindcss-animate";
import typography from "@tailwindcss/typography";

const hsl = (v: string) => `hsl(var(--${v}) / <alpha-value>)`;

export default {
  darkMode: ["class"],
  content: ["./index.html", "./src/**/*.{ts,tsx}"],
  theme: {
    container: { center: true, padding: "1rem", screens: { "2xl": "1100px" } },
    extend: {
      fontFamily: {
        sans: ["Poppins", "system-ui", "sans-serif"],
        display: ["Orbitron", "sans-serif"],
      },
      colors: {
        background: hsl("background"), foreground: hsl("foreground"),
        card: { DEFAULT: hsl("card"), foreground: hsl("card-foreground") },
        popover: { DEFAULT: hsl("popover"), foreground: hsl("popover-foreground") },
        primary: { DEFAULT: hsl("primary"), foreground: hsl("primary-foreground") },
        secondary: { DEFAULT: hsl("secondary"), foreground: hsl("secondary-foreground") },
        muted: { DEFAULT: hsl("muted"), foreground: hsl("muted-foreground") },
        accent: { DEFAULT: hsl("accent"), foreground: hsl("accent-foreground") },
        destructive: { DEFAULT: hsl("destructive"), foreground: hsl("destructive-foreground") },
        border: hsl("border"), input: hsl("input"), ring: hsl("ring"),
        perf: {
          excellent: hsl("performance-excellent"), good: hsl("performance-good"),
          average: hsl("performance-average"), below: hsl("performance-below"),
        },
      },
      borderRadius: { lg: "var(--radius)", md: "calc(var(--radius) - 2px)", sm: "calc(var(--radius) - 4px)" },
      boxShadow: { cyan: "var(--shadow-cyan)", "cyan-lg": "var(--shadow-cyan-lg)", card: "var(--shadow-card)" },
      backgroundImage: {
        ocean: "var(--gradient-ocean)", cyan: "var(--gradient-cyan)",
        "card-grad": "var(--gradient-card)", aqua: "var(--gradient-aqua)",
      },
      keyframes: {
        "ring-pulse": { "0%": { transform: "scale(1)", opacity: ".7" }, "100%": { transform: "scale(2.4)", opacity: "0" } },
        "holo-sweep": { "0%": { transform: "translateX(-120%)" }, "100%": { transform: "translateX(120%)" } },
      },
      animation: { "ring-pulse": "ring-pulse 2.2s ease-out infinite", "holo-sweep": "holo-sweep .8s ease-out" },
    },
  },
  plugins: [animate, typography],
} satisfies Config;
