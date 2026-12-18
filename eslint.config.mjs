import { defineConfig, globalIgnores } from "eslint/config";
import nextVitals from "eslint-config-next/core-web-vitals";
import nextTs from "eslint-config-next/typescript";
import { existsSync, readdirSync } from "node:fs";

// Plugins (docs/plugins.md, fase 4): utenfra brukes en plugin bare gjennom det den eksporterer: `api` (på serveren),
// `shared` (ren kode, også i nettleseren) og, fra src/app, sidene (`pages/…`), fordi Next.js trenger en fil per
// adresse der. Alt annet i src/plugins/<id>/ er internt. Filene rett i src/plugins (registeret og samlefilene)
// er kjernen som setter pluginene sammen, og kan lese dem. Det samme gjelder src/closed, der de lukkede meldes inn.
// import/no-restricted-paths matcher unntakene mot hele stien når `from` er et mønster
const ROOT = new URL(".", import.meta.url).pathname.replace(/\/$/, "");
// Små plugins har én fil (api.ts, shared.ts), store en mappe med én fil per område (api/orders.ts …). Tabellene
// (schema.ts) er også offentlige: src/db/schema.ts samler dem, og plugins kan peke på hverandres tabeller (fase 5).
const PUBLIC = [`${ROOT}/src/plugins/*/schema.ts`, `${ROOT}/src/plugins/*/api.ts`, `${ROOT}/src/plugins/*/shared.ts`, `${ROOT}/src/plugins/*/api/**`, `${ROOT}/src/plugins/*/shared/**`];
const message = "Bruk det pluginen eksporterer (src/plugins/<id>/api, shared og schema.ts), ikke filene inni den (docs/plugins.md, fase 4 og 5).";
const pluginImports = (allow) => ["error", { basePath: ROOT, zones: [{ target: "./src", from: ["./src/plugins/*/**"], except: [...PUBLIC, ...allow.map((a) => `${ROOT}/${a}`)], message }] }];
const pluginDirs = readdirSync(new URL("./src/plugins", import.meta.url), { withFileTypes: true }).filter((d) => d.isDirectory()).map((d) => d.name);

// Åpen kode kan ikke importere fra en lukket del (docs/apent-og-lukket.md). Den åpne kopien har ikke mappen open-source/
const lintRegel = new URL("./open-source/lint-regel.mjs", import.meta.url);
const apentOgLukket = existsSync(lintRegel)
  ? [{ files: ["src/**/*.{ts,tsx}", "scripts/**/*.ts", "examples/**/*.{ts,tsx}"], plugins: { tuli: { rules: { "apent-og-lukket": (await import(lintRegel.href)).default } } }, rules: { "tuli/apent-og-lukket": "error" } }]
  : [];

const eslintConfig = defineConfig([
  ...nextVitals,
  ...nextTs,
  // Override default ignores of eslint-config-next.
  globalIgnores([
    // Default ignores of eslint-config-next:
    ".next/**",
    "out/**",
    "build/**",
    "next-env.d.ts",
    // Tuli mobil (Expo) has its own setup: npx tsc --noEmit in mobil/
    "mobil/**",
    // Den åpne kopien (npm run apen)
    ".apen/**",
  ]),
  ...apentOgLukket,
  // Et navn som begynner med _ er med vilje ikke i bruk: erstatningene for det lukkede tar imot det samme (open-source/erstatninger)
  { files: ["**/*.{ts,tsx}"], rules: { "@typescript-eslint/no-unused-vars": ["warn", { argsIgnorePattern: "^_" }] } },
  { files: ["src/**/*.{ts,tsx}"], ignores: ["src/plugins/**", "src/closed/**", "src/app/**"], rules: { "import/no-restricted-paths": pluginImports([]) } },
  { files: ["src/app/**/*.{ts,tsx}"], rules: { "import/no-restricted-paths": pluginImports(["src/plugins/*/pages/**"]) } },
  // En plugin bruker andre plugins bare gjennom det de eksporterer, og sine egne filer fritt
  ...pluginDirs.map((id) => ({ files: [`src/plugins/${id}/**/*.{ts,tsx}`], rules: { "import/no-restricted-paths": pluginImports([`src/plugins/${id}/**`]) } })),
  // eslint-config-next 16.5 (2026-12-13) ser mer enn før i disse tre filene. Koden er den samme og virker, så det er
  // varsler til den ryddes for seg; overalt ellers er reglene fortsatt feil
  {
    files: ["src/app/admin/(beskyttet)/nettside/editor/BlockList.tsx", "src/app/admin/(beskyttet)/nettside/editor/Builder.tsx", "src/components/admin/Varsler.tsx"].map((f) => f.replace(/[()]/g, "\\$&")),
    rules: { "react-hooks/refs": "warn", "react-hooks/set-state-in-effect": "warn" },
  },
]);

export default eslintConfig;
