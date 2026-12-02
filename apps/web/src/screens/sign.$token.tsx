import { keys } from "@/lib/queryKeys";
import { createFileRoute } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { useState } from "react";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { getContract, signContract } from "@/lib/hub.functions";
import { SignaturePad } from "@/components/SignaturePad";
import { Input } from "@/components/ui/input";

export const Route = createFileRoute("/sign/$token")({
  head: () => ({ meta: [{ title: "Sign contract — Mr Trady" }, { name: "description", content: "Review and sign your contract online." }, { property: "og:title", content: "Sign contract — Mr Trady" }, { property: "og:description", content: "Review and sign your contract online." }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }, { name: "robots", content: "noindex" }] }),
  component: SignPage,
});

const toDataUrl = (b: Blob) => new Promise<string>((res) => { const r = new FileReader(); r.onload = () => res(r.result as string); r.readAsDataURL(b); });

function SignPage() {
  const { token } = Route.useParams();
  const valid = /^[a-f0-9]{36}$/.test(token);
  const { data, isLoading, refetch } = useQuery({ queryKey: [keys.contract, token], enabled: valid, queryFn: () => getContract({ data: { token } }) });
  const [name, setName] = useState("");
  const [done, setDone] = useState<{ name: string; at: string } | null>(null);
  if (valid && isLoading) return <div className="p-10 text-center text-muted-foreground">Loading…</div>;
  if (!valid || !data) return <div className="p-10 text-center">This signing link is not valid.</div>;
  const { contract: c, business: b } = data;
  return (
    <div className="min-h-screen bg-background py-8">
      <div className="mx-auto max-w-2xl space-y-4 rounded-lg border bg-card p-8" style={{ borderTop: `6px solid ${b?.brand_color ?? "transparent"}` }}>
        {b?.logo_url && <img src={b.logo_url} alt="" className="h-12 w-auto object-contain" />}
        <div className="text-sm text-muted-foreground">{b?.name}{b?.abn ? ` · ABN ${b.abn}` : ""}</div>
        <h1 className="text-2xl font-bold">{c.title}</h1>
        <p className="whitespace-pre-wrap text-sm leading-relaxed">{c.body}</p>
        {c.status === "signed" || done ? (
          <div className="rounded-md bg-success/15 p-4 text-sm">Signed by <b>{done?.name ?? c.signer_name}</b> on {format(new Date(done?.at ?? c.signed_at!), "d MMM yyyy, h:mm a")}. Thank you.</div>
        ) : (
          <div className="space-y-3 border-t pt-4">
            <Input placeholder="Your full name" aria-label="Your full name" value={name} onChange={(e) => setName(e.target.value)} />
            <p className="text-xs text-muted-foreground">By signing you agree to the terms above. Sign in the box below.</p>
            <SignaturePad onSave={async (blob) => {
              if (name.trim().length < 2) { toast.error("Type your full name first"); return; }
              try { await signContract({ data: { token, name, signature: await toDataUrl(blob) } }); toast.success("Signed"); setDone({ name, at: new Date().toISOString() }); refetch(); }
              catch (e) { toast.error((e as Error).message); }
            }} />
          </div>
        )}
      </div>
    </div>
  );
}
