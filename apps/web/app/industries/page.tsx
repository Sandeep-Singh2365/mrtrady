"use client";
// Page wrapper (scripts/new-screen.mjs) — the screen itself is @/screens/industries.tsx
import { Suspense } from "react";
import { ScreenView } from "@/lib/navigation";
import { Route } from "@/screens/industries";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ScreenView route={Route} />
    </Suspense>
  );
}
