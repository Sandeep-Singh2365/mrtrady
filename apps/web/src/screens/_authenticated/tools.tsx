import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { Input } from "@/components/ui/input";
import { Pager } from "@/components/Pager";
import { ListState } from "@/components/ListState";
import { usePagedQuery } from "@/lib/use-paged-query";
import { readPage, searchTerm } from "@mrtrady/domain/paging";
import { createFileRoute } from "@/compat/router";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { toast } from "@/lib/toast";
import { operationsRepo } from "@/lib/repos/operations";
import { rows } from "@/lib/repos/rows";
import { PageHeader } from "@/components/AppShell";
import { Del, QuickAdd, Table } from "@/components/Kit";
import { unwrap, useStaff } from "@/lib/data";
import { Button } from "@/components/ui/button";

export const Route = createFileRoute("/_authenticated/tools")({
  head: () => ({ meta: [{ title: "Tools & plant — Mr Trady" }] }),
  component: Tools,
});

const due = (d: string | null) => {
  if (!d) return "—";
  const days = Math.ceil((new Date(d).getTime() - Date.now()) / 864e5);
  return <span className={days < 0 ? "font-semibold text-destructive" : days < 30 ? "text-primary" : ""}>{d}</span>;
};

function Tools() {
  const qc = useQueryClient();
  const { data: staff = [] } = useStaff();
  const [search, setSearch] = useState("");
  const pg = usePagedQuery("tools", { search }, (a, b) => operationsRepo.toolsPage(search, a, b));
  const data = pg.rows;
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.tools] });
  const who = (id: string | null) => staff.find((s) => s.id === id)?.full_name ?? "Store";
  return (
    <>
      <PageHeader title="Tools & plant" subtitle="Company equipment, vehicles, calibration, rego and test-and-tag." />
      <div className="space-y-4 p-6">
        <QuickAdd fields={[["name", "Name"], ["kind", "Type", [["tool", "Tool"], ["vehicle", "Vehicle"], ["plant", "Plant"], ["meter", "Test meter"]]], ["serial", "Serial"], ["assigned_to", "Held by", staff.map((s) => [s.id, s.full_name])], ["service_due", "Service due", "date"], ["calibration_due", "Calibration due", "date"], ["rego", "Rego"], ["rego_due", "Rego due", "date"], ["test_tag_due", "Test & tag due", "date"]]}
          onAdd={async (r) => { const { error } = await rows("tools").insert({ name: r.name!, kind: r.kind ?? "tool", serial: r.serial, assigned_to: r.assigned_to, service_due: r.service_due, calibration_due: r.calibration_due, rego: r.rego, rego_due: r.rego_due, test_tag_due: r.test_tag_due }); if (error) toast.error(error.message); refresh(); }} />
        <Input aria-label="Search" placeholder="Search name, serial or rego…" className="max-w-xs" value={search} onChange={(e) => setSearch(e.target.value)} />
        <ListState loading={pg.isLoading} error={pg.error} retry={pg.refetch} />
        <Table head={["Name", "Type", "Serial / rego", "Held by", "Service", "Calibration", "Rego due", "Test & tag", ""]} rows={data.map((t) => [t.name, t.kind, t.rego || t.serial || "", who(t.assigned_to), due(t.service_due), due(t.calibration_due), due(t.rego_due), due(t.test_tag_due),
          <div key="a" className="flex items-center gap-2">
            <Button size="sm" variant="outline" onClick={async () => {
              const result = prompt("Test & tag result (Pass/Fail)", "Pass"); if (!result) return;
              const next = new Date(Date.now() + 90 * 864e5).toISOString().slice(0, 10);
              await rows("tool_logs").insert({ tool_id: t.id, kind: "test_tag", result, next_due: next });
              await rows("tools").update(t.id, { test_tag_due: next });
              toast.success(`Logged — next due ${next}`); refresh();
            }}>Log test</Button>
            <Del onClick={async () => { await rows("tools").remove(t.id); refresh(); }} />
          </div>])} />
        <Pager {...pg} />
      </div>
    </>
  );
}
