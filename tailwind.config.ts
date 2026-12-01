import type { Config } from "tailwindcss";

const config: Config = {
  content: [
    "./app/**/*.{js,ts,jsx,tsx,mdx}",
    "./components/**/*.{js,ts,jsx,tsx,mdx}",
    "./lib/**/*.{js,ts,jsx,tsx,mdx}"
  ],
  theme: {
    extend: {
      colors: {
        ink: "#17211b",
        moss: "#3f6f54",
        leaf: "#6f9a72",
        clay: "#b66f48",
        marigold: "#d9a441",
        mist: "#eef3ef",
        paper: "#fbfbf7"
      },
      boxShadow: {
        panel: "0 1px 2px rgb(23 33 27 / 0.08)"
      }
    }
  },
  plugins: []
};

export default config;
