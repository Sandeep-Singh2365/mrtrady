import { keys } from "@/lib/queryKeys";
import { CustomFields } from "@/components/CustomFields";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { format } from "date-fns";
import { toast } from "@/lib/toast";
import { clientDetailRepo } from "@/lib/repos/fieldWork";
import { unwrap } from "@/lib/data";
import { Card, Del, QuickAdd } from "@/components/Kit";

export function ClientContacts({ clientId }: { clientId: string }) {
  const qc = useQueryClient();
  const key = ["contacts", clientId];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => unwrap(await clientDetailRepo.contacts(clientId)) });
  return (
    <Card title="Contacts">
      <ul className="space-y-1 text-sm">
        {data.map((c) => (
          <li key={c.id} className="flex justify-between gap-2 rounded bg-muted p-2">
            <span><b>{c.name}</b>{c.role ? ` · ${c.role}` : ""}<br /><span className="text-muted-foreground">{[c.phone, c.email].filter(Boolean).join(" · ")}</span></span>
            <Del onClick={async () => { await clientDetailRepo.removeContact(c.id); qc.invalidateQueries({ queryKey: key }); }} />
          </li>
        ))}
      </ul>
      <QuickAdd fields={[["name", "Name"], ["role", "Role"], ["phone", "Phone"], ["email", "Email"]]} onAdd={async (r) => { const { error } = await clientDetailRepo.addContact({ client_id: clientId, name: r.name!, role: r.role, phone: r.phone, email: r.email }); if (error) toast.error(error.message); qc.invalidateQueries({ queryKey: key }); }} />
    </Card>
  );
}

export function ClientAssets({ clientId }: { clientId: string }) {
  const qc = useQueryClient();
  const key = ["assets", clientId];
  const { data = [] } = useQuery({ queryKey: key, queryFn: async () => unwrap(await clientDetailRepo.assets(clientId)) });
  const today = format(new Date(), "yyyy-MM-dd");
  return (
    <Card title="Equipment / assets">
      <ul className="space-y-1 text-sm">
        {data.map((a) => (
          <li key={a.id} className="flex justify-between gap-2 rounded bg-muted p-2">
            <span>
              <b>{a.name}</b> {[a.make, a.model].filter(Boolean).join(" ")}{a.serial ? ` · S/N ${a.serial}` : ""}
              <br />
              <span className="text-xs text-muted-foreground">
                {a.installed_on ? `Installed ${format(new Date(a.installed_on), "d MMM yyyy")} · ` : ""}
                {a.service_due ? <span className={a.service_due <= today ? "font-semibold text-destructive" : ""}>Service due {format(new Date(a.service_due), "d MMM yyyy")}</span> : "No service date"}
              </span>
              <details className="mt-1"><summary className="cursor-pointer text-xs text-primary">Extra fields</summary><div className="mt-2"><CustomFields entity="asset" id={a.id} values={a.custom_values as Record<string, unknown>} /></div></details>
            </span>
            <Del onClick={async () => { await clientDetailRepo.removeAsset(a.id); qc.invalidateQueries({ queryKey: key }); }} />
          </li>
        ))}
      </ul>
      <QuickAdd fields={[["name", "Asset"], ["make", "Make"], ["model", "Model"], ["serial", "Serial"], ["installed_on", "Installed", "date"], ["service_due", "Service due", "date"]]} onAdd={async (r) => { const { error } = await clientDetailRepo.addAsset({ client_id: clientId, name: r.name!, make: r.make, model: r.model, serial: r.serial, installed_on: r.installed_on, service_due: r.service_due }); if (error) toast.error(error.message); qc.invalidateQueries({ queryKey: key }); }} />
    </Card>
  );
}

export function ClientTimeline({ clientId }: { clientId: string }) {
  const { data = [] } = useQuery({
    queryKey: [keys.timeline, clientId],
    queryFn: async () => {
      const [q, i, m, j] = await clientDetailRepo.timeline(clientId);
      return [
        ...(q.data ?? []).map((x) => ({ at: x.created_at, text: `Quote #${x.quote_no} (${x.status})` })),
        ...(i.data ?? []).map((x) => ({ at: x.created_at, text: `Invoice #${x.invoice_no} (${x.status})` })),
        ...(m.data ?? []).map((x) => ({ at: x.created_at, text: `${x.channel.toUpperCase()}: ${x.subject ?? ""} (${x.status})` })),
        ...(j.data ?? []).map((x) => ({ at: x.created_at, text: `Job #${x.job_no} ${x.title} created` })),
      ].sort((a, b) => b.at.localeCompare(a.at)).slice(0, 50);
    },
  });
  return (
    <Card title="History timeline">
      <ul className="space-y-2 text-sm">
        {data.map((e, k) => <li key={k} className="border-l-2 border-primary pl-3"><div>{e.text}</div><div className="text-xs text-muted-foreground">{format(new Date(e.at), "d MMM yyyy h:mm a")}</div></li>)}
        {data.length === 0 && <li className="text-muted-foreground">Nothing yet.</li>}
      </ul>
    </Card>
  );
}
