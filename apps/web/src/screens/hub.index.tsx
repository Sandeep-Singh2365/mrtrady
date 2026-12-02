import { createFileRoute } from "@/compat/router";
import { useState } from "react";
import { toast } from "@/lib/toast";
import { requestHubLink } from "@/lib/hub.functions";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";

const title = "Client Hub sign-in — Mr Trady";
const description = "Sign in with your email to see your jobs, quotes, invoices and visits.";
export const Route = createFileRoute("/hub/")({
  head: () => ({ meta: [{ title }, { name: "description", content: description }, { property: "og:title", content: title }, { property: "og:description", content: description }, { property: "og:type", content: "website" }, { name: "twitter:card", content: "summary" }] }),
  component: HubSignIn,
});

function HubSignIn() {
  const [email, setEmail] = useState("");
  const [sent, setSent] = useState(false);
  const [busy, setBusy] = useState(false);
  return (
    <div className="grid min-h-screen place-items-center bg-background p-6">
      <div className="w-full max-w-sm space-y-4 rounded-lg border bg-card p-6">
        <div className="hazard-stripe -mx-6 -mt-6 mb-4 h-1.5 rounded-t-lg" />
        <h1 className="text-2xl font-bold">Client Hub</h1>
        {sent ? (
          <p className="text-sm">If that email is on our books, a sign-in link is on its way. It works once, for one hour.</p>
        ) : (
          <form className="space-y-3" onSubmit={async (e) => { e.preventDefault(); setBusy(true); try { await requestHubLink({ data: { email } }); setSent(true); } catch (err) { toast.error((err as Error).message); } finally { setBusy(false); } }}>
            <p className="text-sm text-muted-foreground">Enter the email we have for you. We'll send a link — no password needed.</p>
            <Input type="email" required value={email} onChange={(e) => setEmail(e.target.value)} placeholder="you@example.com" aria-label="Email" />
            <Button className="w-full" disabled={busy}>Email me a sign-in link</Button>
          </form>
        )}
      </div>
    </div>
  );
}
