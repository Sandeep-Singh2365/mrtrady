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
