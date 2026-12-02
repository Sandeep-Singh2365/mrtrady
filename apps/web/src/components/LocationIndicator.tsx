import { useEffect, useState } from "react";
import { MapPin } from "lucide-react";
import { setTrackingPaused, trackingPaused } from "@/lib/location";

/** Shown while the technician's location is being shared; one tap pauses or resumes it. */
export function LocationIndicator({ active }: { active: boolean }) {
  const [paused, setPaused] = useState(false);
  useEffect(() => {
    const sync = () => setPaused(trackingPaused());
    sync(); window.addEventListener("mt-tracking", sync);
    return () => window.removeEventListener("mt-tracking", sync);
  }, []);
  if (!active) return null;
  return (
    <div className="grid grid-cols-[auto_minmax(0,1fr)_auto] items-center gap-2 rounded-md border bg-muted/50 px-3 py-2 text-sm">
      <MapPin className={`h-4 w-4 shrink-0 ${paused ? "text-muted-foreground" : "text-primary"}`} />
      <span className="min-w-0">{paused ? "Location sharing paused" : "Sharing your location with the office while you're on this job"}</span>
      <button type="button" className="shrink-0 text-xs font-medium text-primary underline" onClick={() => setTrackingPaused(!paused)}>{paused ? "Resume" : "Pause"}</button>
    </div>
  );
}
