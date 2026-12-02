import { describe, expect, it } from "vitest";
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join } from "node:path";

function files(dir: string): string[] {
  return readdirSync(dir).flatMap((n) => {
    const p = join(dir, n);
    return statSync(p).isDirectory() ? files(p) : /\.tsx?$/.test(n) ? [p] : [];
  });
}
const DB_IMPORT = /from\s+["']@\/integrations\/supabase\/client(\.server)?["']/;
const DB_CALL = /\bsupabase\s*\.\s*(from|rpc|storage|auth)\b/;

describe("architecture: screens never talk to the database directly", () => {
  it("components (outside ui/ and containers/) do not import the database client", () => {
    const bad = files("src/components")
      .filter((f) => !/[\\/](ui|containers)[\\/]/.test(f))
      .filter((f) => { const s = readFileSync(f, "utf8"); return DB_IMPORT.test(s) || DB_CALL.test(s); });
    expect(bad).toEqual([]);
  });
  it("every signed-in screen uses repositories instead of the database client", () => {
    // Screens moved from src/routes to src/screens in the Next.js port; the sign-in gate is app/(app)/layout.tsx.
    const bad = files("src/screens/_authenticated")
      .filter((f) => { const s = readFileSync(f, "utf8"); return DB_IMPORT.test(s) || DB_CALL.test(s); });
    expect(bad).toEqual([]);
  });
});
