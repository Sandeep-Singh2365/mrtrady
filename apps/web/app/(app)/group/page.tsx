"use client";
// Page wrapper (scripts/new-screen.mjs) — the screen itself is @/screens/_authenticated/group.tsx
import { Suspense } from "react";
import { ScreenView } from "@/lib/navigation";
import { Route } from "@/screens/_authenticated/group";

export default function Page() {
  return (
    <Suspense fallback={null}>
      <ScreenView route={Route} />
    </Suspense>
  );
}
