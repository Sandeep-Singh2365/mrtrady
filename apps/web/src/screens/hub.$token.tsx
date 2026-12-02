import { createFileRoute, Link, useNavigate } from "@/compat/router";
import { useEffect, useState } from "react";
import { openHub } from "@/lib/hub.functions";

export const Route = createFileRoute("/hub/$token")({
  head: () => ({ meta: [{ title: "Opening your Client Hub — Mr Trady" }, { name: "description", content: "Signing you in to your Client Hub." }, { property: "og:title", content: "Client Hub — Mr Trady" }, { property: "og:description", content: "Signing you in to your Client Hub." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: OpenHub,
});

function OpenHub() {
  const { token } = Route.useParams();
  const navigate = useNavigate();
  const [bad, setBad] = useState(false);
  useEffect(() => {
    if (!/^[a-f0-9]{32}$/.test(token)) { setBad(true); return; }
    openHub({ data: { token } }).then((r) => r.portal ? navigate({ to: "/portal/$token", params: { token: r.portal }, replace: true }) : setBad(true)).catch(() => setBad(true));
  }, [token, navigate]);
  return (
    <div className="grid min-h-screen place-items-center p-6 text-center">
      {bad ? <div className="space-y-2"><p>This sign-in link has expired or was already used.</p><Link to="/hub" className="text-primary underline">Get a new link</Link></div> : <p className="text-muted-foreground">Signing you in…</p>}
    </div>
  );
}
