import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
  ],
  theme: {
    extend: {
      colors: {
        "beri-navy": "var(--beri-navy)",
        "beri-navy-light": "var(--beri-navy-light)",
        "beri-navy-mid": "var(--beri-navy-mid)",
        "beri-blue": "var(--beri-blue)",
        "beri-blue-light": "var(--beri-blue-light)",
        "beri-gold": "var(--beri-gold)",
        "beri-gold-light": "var(--beri-gold-light)",
        "beri-white": "var(--beri-white)",
        "beri-white-soft": "var(--beri-white-soft)",
        "beri-surface": "var(--beri-surface)",
        "beri-user-bubble": "var(--beri-user-bubble)",
        "beri-error": "var(--beri-error)",
        "beri-success": "var(--beri-success)",
      },
    },
  },
  plugins: [],
};

export default config;
