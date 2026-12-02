// ESLint 9 flat config. `npm run lint` = `eslint .`  (written, NOT run: no network here to install eslint-config-next).
import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([".next/**", "node_modules/**", "out/**", "coverage/**", "playwright-report/**", "test-results/**", "next-env.d.ts"]),
  {
    rules: {
      // Keep real mistakes loud; allow an intentionally unused `_name`.
      "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_", varsIgnorePattern: "^_" }],
      "@typescript-eslint/no-explicit-any": "error",
    },
  },
  {
    // Server code must never import the browser Supabase client or the service key from client files; enforced by review + the grep in docs/SECURITY.md.
    files: ["scripts/**/*.mjs"],
    rules: { "no-console": "off" },
  },
]);
