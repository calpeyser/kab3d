import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./src/pages/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/components/**/*.{js,ts,jsx,tsx,mdx}",
    "./src/app/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      fontFamily: {
        sans: ["Inter", "system-ui", "sans-serif"],
        serif: ["Cinzel", "Georgia", "serif"],
        mono: ["JetBrains Mono", "ui-monospace", "monospace"],
      },
      colors: {
        obsidian: {
          950: "#05070e",
          900: "#090d1a",
          800: "#11182c",
          700: "#1b2542",
        },
        gold: {
          300: "#f7e09b",
          400: "#ecc86b",
          500: "#d4a843",
          600: "#b08427",
        },
      },
    },
  },
  plugins: [],
};

export default config;
