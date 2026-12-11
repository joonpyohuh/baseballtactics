import next from "eslint-config-next";

const config = [
  ...next,
  { ignores: [".next/**", "node_modules/**", "playwright-report/**", "test-results/**", "next-env.d.ts", "lib/pixelfx/**"] },
  {
    files: ["sim/**/*.ts"],
    rules: {
      "no-restricted-imports": ["error", { patterns: ["react", "react-dom", "next/*", "zustand", "@/components/*", "@/store/*"] }],
      "no-restricted-properties": ["error", { object: "Math", property: "random", message: "Use sim/rng.ts" }, { object: "Date", property: "now", message: "Sim must be deterministic" }],
    },
  },
];
export default config;
