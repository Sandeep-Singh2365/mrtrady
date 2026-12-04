import { describe, expect, it } from "vitest";
import { existsSync, readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function files(dir: string): string[] {
  if (!existsSync(dir)) return [];
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const browserCode = () => [...files("src"), ...files("app")].filter((f) => !/\.test\.tsx?$/.test(f) && !/[\\/]lib[\\/]api[\\/]contracts[\\/]/.test(f));

describe("architecture: the browser reaches data only through the API's operations", () => {
  it("no browser code builds database queries (the API runs them: apps/api/src/modules)", () => {
    const bad = browserCode().filter((f) => /@supabase\/postgrest-js|\.from\(\s*["'][a-z_]+["']\s*\)\s*\.\s*(select|insert|update|upsert|delete)\(/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
  it("no browser code calls the internal data route", () => {
    const bad = browserCode().filter((f) => /["'`]\/api\/data\b/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
  it("repositories in the browser are typed stubs over the API (remote/withLocal), not query code", () => {
    const bad = files("src/lib/repos").filter((f) => !/\.test\./.test(f)).filter((f) => {
      const s = readFileSync(f, "utf8");
      return /\bdb\.|from\(\s*["'][a-z_]+["']\s*\)/.test(s);
    });
    expect(bad).toEqual([]);
  });
  it("screens and components use repositories, not the HTTP layer", () => {
    const bad = [...files("src/screens"), ...files("src/components")].filter((f) => /from\s+["']@\/lib\/api\/(http|rpc)["']/.test(readFileSync(f, "utf8")));
    expect(bad).toEqual([]);
  });
});

describe("generated contracts only need packages the web app declares", () => {
  // Vercel installs apps/web on its own, so a type the contracts take from an API-only package silently becomes `any`
  // there (and the build fails on implicit-any). These three appear only in server-internal declarations that no
  // operation signature uses; removing them from node_modules leaves the web typecheck clean.
  const SERVER_ONLY = new Set(["pg", "express", "@paddle/paddle-node-sdk"]);
  it("every package imported by src/lib/api/contracts is in apps/web/package.json", () => {
    const pkg = JSON.parse(readFileSync("package.json", "utf8"));
    const declared = new Set(Object.keys({ ...pkg.dependencies, ...pkg.devDependencies }));
    const used = new Set<string>();
    for (const f of files("src/lib/api/contracts")) {
      for (const m of readFileSync(f, "utf8").matchAll(/(?:from |import\()"([^".][^"]*)"/g)) {
        const spec = m[1] ?? "";
        const name = spec.startsWith("@") ? spec.split("/").slice(0, 2).join("/") : (spec.split("/")[0] ?? "");
        if (/^(@[a-z0-9-]+\/)?[a-z0-9][a-z0-9._-]*$/.test(name)) used.add(name); // package names only (skips node: and prose in comments)
      }
    }
    expect([...used].filter((n) => !declared.has(n) && !SERVER_ONLY.has(n))).toEqual([]);
  });
});
