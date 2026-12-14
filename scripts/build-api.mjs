import { build } from "esbuild";

/* Bundles the Express app into one ES module for Vercel. Run `npm run build:api`
   and commit api/index.js whenever anything under server/ or shared/ changes. */
await build({
  entryPoints: ["server/vercel-entry.ts"],
  outfile: "api/index.js",
  bundle: true,
  platform: "node",
  format: "esm",
  target: "node20",
  logLevel: "info",
  banner: {
    js: [
      "import { createRequire as __cr } from 'node:module';",
      "import { fileURLToPath as __fu } from 'node:url';",
      "import { dirname as __dn } from 'node:path';",
      "const require = __cr(import.meta.url);",
      "const __filename = __fu(import.meta.url);",
      "const __dirname = __dn(__filename);",
    ].join(" "),
  },
});
