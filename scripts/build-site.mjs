#!/usr/bin/env node
/**
 * Build the static ReTeX playground site into `site/` for GitHub Pages
 * (or any static host). Run after `npm run build`:
 *
 *   npm run build:site
 *
 * The playground normally imports `../dist/index.js` through the local dev
 * server (`npm run playground`). Here it is rewritten to `./dist/index.js`
 * and copied next to the library bundle so the folder works on its own.
 */
import { cp, mkdir, readFile, rm, writeFile, access } from "node:fs/promises";
import { join } from "node:path";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("..", import.meta.url));
const out = join(root, "site");

try {
  await access(join(root, "dist", "index.js"));
} catch {
  console.error("dist/index.js is missing — run `npm run build` first.");
  process.exit(1);
}

await rm(out, { recursive: true, force: true });
await mkdir(join(out, "dist"), { recursive: true });

const html = await readFile(join(root, "examples", "playground.html"), "utf8");
const page = html.replace(/(["'])\.\.\/dist\/index\.js\1/g, '"./dist/index.js"');
if (page === html) {
  console.error("Could not find the ../dist/index.js import in examples/playground.html.");
  process.exit(1);
}
await writeFile(join(out, "index.html"), page);

// The library bundle the page imports (browser-safe, no Node built-ins).
for (const f of ["index.js", "index.js.map"]) {
  await cp(join(root, "dist", f), join(out, "dist", f));
}

// Sample content the playground fetches relative to the page.
for (const f of ["ai-response.md", "paper.retex", "sparse-attention.png"]) {
  await cp(join(root, "examples", f), join(out, f));
}

// Serve files as-is (no Jekyll processing on GitHub Pages).
await writeFile(join(out, ".nojekyll"), "");

console.log(`Playground site built → ${out}`);
