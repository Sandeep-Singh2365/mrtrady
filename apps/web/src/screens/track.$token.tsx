import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { addMinutes, format, formatDistanceToNow } from "date-fns";
import { getTracking } from "@/lib/public.functions";
import { distanceKm, liveEtaMinutes } from "@/lib/location";

export const Route = createFileRoute("/track/$token")({
  head: () => ({
    meta: [
      { title: "Track your technician — Mr Trady" },
      { name: "description", content: "See when your technician will arrive." },
      { property: "og:title", content: "Track your technician — Mr Trady" },
      { property: "og:description", content: "See when your technician will arrive." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
      { name: "robots", content: "noindex" },
    ],
  }),
  component: Track,
});

function Track() {
  const { token } = Route.useParams();
  const { data, isLoading } = useQuery({ queryKey: [keys.track, token], queryFn: () => getTracking({ data: { token } }), refetchInterval: 15000 });
  if (isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (!data) return <div className="p-10 text-center">This tracking link is not valid.</div>;
  const km = data.loc && data.site ? distanceKm(data.loc, data.site) : null;
  const arriving = km != null ? addMinutes(new Date(), liveEtaMinutes(km)) : data.on_my_way_at && data.eta_minutes ? addMinutes(new Date(data.on_my_way_at), data.eta_minutes) : null;
  const done = ["completed", "invoiced", "paid"].includes(data.status);
  const onSite = data.status === "in_progress";
  return (
    <div className="min-h-screen bg-background py-10">
      <div className="mx-auto max-w-lg space-y-4 px-4">
        <div className="hazard-stripe h-1.5 rounded" />
        <div className="font-display text-2xl font-bold">{data.business?.name}</div>
        <div className="rounded-lg border bg-card p-6 text-center">
          <div className="text-sm text-muted-foreground">Job #{data.job_no} · {data.title}</div>
          {done ? <h1 className="mt-3 text-2xl font-bold">Job complete — thank you!</h1>
            : onSite ? <h1 className="mt-3 text-2xl font-bold">{data.tech ?? "Your technician"} is on site</h1>
            : arriving ? (
              <>
                <h1 className="mt-3 text-2xl font-bold">{data.tech ?? "Your technician"} is on the way</h1>
                <p className="mt-2 text-4xl font-display font-bold text-primary">{format(arriving, "h:mm a")}</p>
                <p className="text-sm text-muted-foreground">estimated arrival</p>
              </>
            ) : <h1 className="mt-3 text-xl font-semibold">Scheduled {data.scheduled_start ? format(new Date(data.scheduled_start), "EEE d MMM, h:mm a") : "soon"}</h1>}
          {km != null && !done && !onSite && <p className="mt-1 text-sm text-muted-foreground">About {km < 1 ? `${Math.round(km * 1000)} m` : `${km.toFixed(1)} km`} away</p>}
          {data.loc && !done && !onSite && (
            <iframe title="Technician location" className="mt-4 h-64 w-full rounded-md border" loading="lazy"
              src={`https://www.openstreetmap.org/export/embed.html?bbox=${data.loc.lng - 0.02},${data.loc.lat - 0.012},${data.loc.lng + 0.02},${data.loc.lat + 0.012}&layer=mapnik&marker=${data.loc.lat},${data.loc.lng}`} />
          )}
          {data.loc && !done && (
            <a className="mt-4 inline-block text-sm text-primary underline" target="_blank" rel="noreferrer" href={`https://maps.google.com/?q=${data.loc.lat},${data.loc.lng}`}>
              See location on map (updated {formatDistanceToNow(new Date(data.loc.recorded_at))} ago)
            </a>
          )}
        </div>
        {data.business?.phone && <p className="text-center text-sm text-muted-foreground">Questions? Call <a className="text-primary" href={`tel:${data.business.phone}`}>{data.business.phone}</a></p>}
      </div>
    </div>
  );
}
