import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Preserve the validated native-audio frontend's lint policy when porting it.
  { files: ["components/*.{ts,tsx}", "features/**/components/*.{ts,tsx}", "shared/hooks/*.ts"], rules: {
    "react-hooks/set-state-in-effect": "off", "react-hooks/refs": "off", "@next/next/no-img-element": "off",
  } },
  // Keep browser code independent of secrets, D1 and server handlers.
  {
    files: ["components/**/*.{ts,tsx}", "features/**/components/**/*.{ts,tsx}", "features/**/client/**/*.ts", "features/**/domain/**/*.ts", "shared/**/*.{ts,tsx}"],
    rules: { "no-restricted-imports": ["error", { patterns: [{
      group: ["**/server/**", "@/server/**", "**/db/**", "@/db/**", "cloudflare:workers", "node:*", "next/headers", "next/server"],
      message: "Browser/domain code uses feature types and HTTP APIs; server and database code stay on the Worker.",
    }] }] },
  },
  {
    files: ["features/**/server/**/*.ts", "server/**/*.ts", "db/**/*.ts"],
    rules: { "no-restricted-imports": ["error", { patterns: [{
      group: ["**/components/**", "@/components/**", "**/client/**", "**/shared/hooks/**", "**/shared/api/client"],
      message: "Server handlers use feature models; do not depend on React components or browser helpers.",
    }] }] },
  },
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "dist/**", "outputs/**", "coverage/**", "playwright-report/**", "test-results/**", ".qa/**", ".sites-runtime/**",
    "next-env.d.ts",
  ]),
  {
    files: ["components/ui/**/*.{ts,tsx}", "hooks/use-mobile.ts"],
    rules: {
      // These files are vendored verbatim from shadcn@4.17.0. Keep the
      // registry source intact while applying the stricter rules to Site code.
      "@typescript-eslint/no-unused-vars": "off",
      "react-hooks/purity": "off",
      "react-hooks/set-state-in-effect": "off",
    },
  },
]);

export default eslintConfig;
