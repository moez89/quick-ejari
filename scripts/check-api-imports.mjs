/**
 * Checks that every relative import inside api/ resolves.
 *
 * A handler at api/ root importing "../_lib/auth.mjs" resolves outside the api
 * directory and only fails at runtime, as a 500 on a live endpoint. That has
 * happened twice, so it is a CI check now rather than a thing to remember.
 *
 * Run: node scripts/check-api-imports.mjs
 */
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { dirname, join, resolve } from "node:path";

const root = resolve("api");
const files = [];

const walk = (dir) => {
  for (const entry of readdirSync(dir)) {
    const full = join(dir, entry);
    if (statSync(full).isDirectory()) walk(full);
    else if (entry.endsWith(".mjs")) files.push(full);
  }
};

walk(root);

const importRe = /from\s+["'](\.[^"']*)["']/g;
const problems = [];

for (const file of files) {
  const source = readFileSync(file, "utf8");
  for (const match of source.matchAll(importRe)) {
    const specifier = match[1];
    const target = resolve(dirname(file), specifier);
    if (!existsSync(target)) {
      problems.push(`${file.replace(process.cwd(), ".")} imports ${specifier}, which resolves to ${target} and does not exist`);
    }
  }
}

if (problems.length) {
  console.error("Broken relative imports:");
  for (const problem of problems) console.error(`  - ${problem}`);
  process.exit(1);
}

console.log(`api import check: ${files.length} files, all relative imports resolve`);
