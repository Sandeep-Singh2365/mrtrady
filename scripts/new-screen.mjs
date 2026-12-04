#!/usr/bin/env node
// Creates the Next.js page wrapper for a screen. Run from the repo root:
//   node scripts/new-screen.mjs "_authenticated/jobs.$id" "(app)/jobs/[id]"
// The screen file (apps/web/src/screens/<screen>.tsx) exports `Route = defineScreen(path)({ component, head })`.
import { existsSync, mkdirSync, writeFileSync } from "node:fs";
import { join } from "node:path";
const [screen, appPath] = process.argv.slice(2);
if (!screen || !appPath) { console.error('usage: node scripts/new-screen.mjs "<screen path under src/screens>" "<app dir under apps/web/app>"'); process.exit(1); }
if (!existsSync(join("apps/web/src/screens", `${screen}.tsx`))) { console.error(`apps/web/src/screens/${screen}.tsx not found`); process.exit(1); }
const dir = join("apps/web/app", appPath);
const file = join(dir, "page.tsx");
if (existsSync(file)) { console.error(`${file} already exists`); process.exit(1); }
mkdirSync(dir, { recursive: true });
writeFileSync(file, `"use client";
// Page wrapper (scripts/new-screen.mjs) — the screen itself is @/screens/${screen}.tsx
import { Suspense } from "react";
import { ScreenView } from "@/lib/navigation";
import { Route } from "@/screens/${screen}";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ScreenView route={Route} />
    </Suspense>
  );
}
`);
console.log(`created ${file}`);
