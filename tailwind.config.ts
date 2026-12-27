import type { Config } from "tailwindcss";
import typography from "@tailwindcss/typography";

const token = (name: string) => `hsl(var(--${name}) / <alpha-value>)`;
const pair = (name: string) => ({ DEFAULT: token(name), foreground: token(`${name}-foreground`) });

export default {
  darkMode: ["class"],
  content: ["./app/**/*.{ts,tsx}", "./src/**/*.{ts,tsx}"],
  theme: {
    extend: {
      fontFamily: {
        sans: ["var(--font-sans)", "system-ui", "sans-serif"],
      },
      colors: {
        border: token("border"),
        input: token("input"),
        ring: token("ring"),
        background: token("background"),
        foreground: token("foreground"),
        primary: pair("primary"),
        secondary: pair("secondary"),
        destructive: pair("destructive"),
        muted: pair("muted"),
        accent: pair("accent"),
        popover: pair("popover"),
        card: pair("card"),
        facet: { DEFAULT: token("facet"), faint: token("facet-faint") },
        truth: token("truth"),
        falsehood: token("falsehood"),
        uncertain: token("uncertain"),
        bias: {
          "far-left": token("left-3"),
          left: token("left-2"),
          "center-left": token("left-1"),
          center: token("center"),
          "center-right": token("right-1"),
          right: token("right-2"),
          "far-right": token("right-3"),
        },
      },
      typography: {
        facets: {
          css: {
            "--tw-prose-body": "hsl(var(--foreground))",
            "--tw-prose-headings": "hsl(var(--foreground))",
            "--tw-prose-links": "hsl(var(--primary))",
            "--tw-prose-bullets": "hsl(var(--muted-foreground))",
            "--tw-prose-invert-body": "hsl(var(--foreground))",
            "--tw-prose-invert-headings": "hsl(var(--foreground))",
            "--tw-prose-invert-links": "hsl(var(--primary))",
            "--tw-prose-invert-bullets": "hsl(var(--muted-foreground))",
            "h2, h3": { textWrap: "balance" },
            a: { textUnderlineOffset: "4px" },
          },
        },
      },
      maxWidth: { site: "84rem" },
      borderRadius: {
        lg: "calc(var(--radius) + 2px)",
        md: "var(--radius)",
        sm: "calc(var(--radius) - 2px)",
      },
    },
  },
  plugins: [typography],
} satisfies Config;
