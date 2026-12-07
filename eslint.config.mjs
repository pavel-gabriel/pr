import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";

export default defineConfig([
  ...nextVitals,
  ...nextTs,
  globalIgnores([
    ".next/**",
    "node_modules/**",
    "out/**",
    // director/ e aplicație separată, cu propriul eslint/tsconfig
    "director/**",
    // live-website/ e vechiul site static (Bootstrap 4 + jQuery 2019),
    // păstrat doar ca referință pentru conținut; nu îl lintăm.
    "live-website/**",
  ]),
]);
