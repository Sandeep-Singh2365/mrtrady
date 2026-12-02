"use client";
import { ErrorComponent } from "@/screens/__root";

export default function Error({ error, reset }: { error: Error; reset: () => void }) {
  return <ErrorComponent error={error} reset={reset} />;
}
