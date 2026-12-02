import { keys } from "@/lib/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { divisionsRepo } from "@/lib/repos/divisions";

export const useDivisions = () => useQuery({ queryKey: [keys.divisions], queryFn: divisionsRepo.active });
export function DivisionPicker({ value, onChange, className }: { value: string | null; onChange: (id: string | null) => void; className?: string }) {
  const { data = [] } = useDivisions(); if (!data.length) return null;
  return <select aria-label="Division" className={className ?? "h-9 rounded-md border bg-background px-2 text-sm"} value={value ?? ""} onChange={(e) => onChange(e.target.value || null)}><option value="">Main business brand</option>{data.map((d) => <option key={d.id} value={d.id}>{d.name}</option>)}</select>;
}
