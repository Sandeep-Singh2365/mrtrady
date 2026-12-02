import { createFileRoute } from "@/compat/router";
import { ClientOnly } from "@/compat/router";
import { lazy, Suspense } from "react";
import { PageHeader } from "@/components/AppShell";

const StaffMap = lazy(() => import("@/components/StaffMap"));

export const Route = createFileRoute("/_authenticated/map")({
  head: () => ({ meta: [{ title: "Staff map — Mr Trady" }] }),
  component: () => (
    <>
      <PageHeader title="Staff map" subtitle="Live positions of staff who are checked in. Refreshes every 30 seconds." />
      <div className="p-6">
        <ClientOnly fallback={<div className="h-[70vh] rounded-lg border bg-muted" />}>
          <Suspense fallback={<div className="h-[70vh] rounded-lg border bg-muted" />}>
            <StaffMap />
          </Suspense>
        </ClientOnly>
      </div>
    </>
  ),
});
