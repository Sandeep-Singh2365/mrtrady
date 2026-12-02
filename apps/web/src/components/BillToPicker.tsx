import { toast } from "@/lib/toast";
import { clientsRepo } from "@/lib/repos/clients";
import { ClientPicker } from "@/components/ClientPicker";
import { Label } from "@/components/ui/label";

/** "Bill to" account (real-estate agent, landlord, head office): invoices go there; jobs stay at this client's site. */
export function BillToPicker({ clientId, value, onSaved }: { clientId: string; value: string | null; onSaved: () => void }) {
  async function set(id: string) {
    try { await clientsRepo.setBillingClient(clientId, id || null); toast.success(id ? "Invoices will go to the bill-to account" : "Invoices go to this client"); onSaved(); }
    catch (e) { toast.error(e); }
  }
  return (
    <div className="space-y-1">
      <Label>Bill invoices to</Label>
      <ClientPicker value={value ?? ""} allowEmpty onChange={(id) => set(id)} allowCreate={false} emptyLabel="This client" ariaLabel="Bill invoices to" placeholder="Search agent / landlord…" />
      <p className="text-xs text-muted-foreground">For tenants, strata or agency work. New invoices are addressed to this account.</p>
    </div>
  );
}
