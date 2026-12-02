import { keys } from "@/lib/queryKeys";
import { useQuery, useQueryClient } from "@tanstack/react-query";
import { useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { diagramsRepo } from "@/lib/repos/diagrams";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { cn } from "@/lib/utils";

type Shape =
  | { t: "line" | "wall"; x1: number; y1: number; x2: number; y2: number }
  | { t: "rect" | "circle"; x1: number; y1: number; x2: number; y2: number }
  | { t: "text"; x: number; y: number; text: string }
  | { t: "sym"; x: number; y: number; sym: string };
type Data = { shapes: Shape[]; scale: number };

const W = 800, H = 500, GRID = 20;
const SYMBOLS: [string, string][] = [["GPO", "Power point"], ["SW", "Switch"], ["LT", "Light"], ["TAP", "Tap"], ["HWS", "Hot water"], ["AC", "Air con"], ["SB", "Switchboard"], ["WC", "Toilet"], ["DR", "Drain"], ["M", "Meter"]];
const TOOLS = [["wall", "Wall"], ["line", "Measure"], ["rect", "Box"], ["circle", "Circle"], ["text", "Text"], ["sym", "Symbol"]] as const;
const snap = (n: number) => Math.round(n / (GRID / 2)) * (GRID / 2);
const len = (s: { x1: number; y1: number; x2: number; y2: number }, scale: number) => (Math.hypot(s.x2 - s.x1, s.y2 - s.y1) * scale).toFixed(2) + " m";

export function SiteDiagramEditor({ initial, onSave }: { initial: Data; onSave: (d: Data) => Promise<void> }) {
  const [data, setData] = useState<Data>(initial);
  const [tool, setTool] = useState<(typeof TOOLS)[number][0]>("wall");
  const [sym, setSym] = useState("GPO");
  const [draft, setDraft] = useState<Shape | null>(null);
  const ref = useRef<SVGSVGElement>(null);
  const pt = (e: React.PointerEvent) => {
    const r = ref.current!.getBoundingClientRect();
    return { x: snap(((e.clientX - r.left) / r.width) * W), y: snap(((e.clientY - r.top) / r.height) * H) };
  };
  const add = (s: Shape) => setData((d) => ({ ...d, shapes: [...d.shapes, s] }));
  function down(e: React.PointerEvent) {
    const p = pt(e);
    if (tool === "text") { const text = prompt("Label text"); if (text) add({ t: "text", x: p.x, y: p.y, text }); return; }
    if (tool === "sym") { add({ t: "sym", x: p.x, y: p.y, sym }); return; }
    (e.target as Element).setPointerCapture?.(e.pointerId);
    setDraft({ t: tool, x1: p.x, y1: p.y, x2: p.x, y2: p.y });
  }
  function move(e: React.PointerEvent) {
    if (!draft || !("x1" in draft)) return;
    const p = pt(e);
    setDraft({ ...draft, x2: p.x, y2: p.y });
  }
  function up() {
    if (draft && "x1" in draft && (draft.x1 !== draft.x2 || draft.y1 !== draft.y2)) add(draft);
    setDraft(null);
  }
  const all = draft ? [...data.shapes, draft] : data.shapes;

  return (
    <div className="space-y-2">
      <div className="flex flex-wrap items-center gap-1">
        {TOOLS.map(([k, l]) => <button key={k} onClick={() => setTool(k)} className={cn("rounded-md border px-2.5 py-1 text-sm", tool === k && "bg-primary text-primary-foreground")}>{l}</button>)}
        {tool === "sym" && <select aria-label="Symbol" className="h-8 rounded-md border bg-background px-1 text-sm" value={sym} onChange={(e) => setSym(e.target.value)}>{SYMBOLS.map(([s, l]) => <option key={s} value={s}>{l} ({s})</option>)}</select>}
        <span className="ml-2 text-xs text-muted-foreground">1 square =</span>
        <Input aria-label="Metres per grid square" type="number" step="0.1" className="h-8 w-20" value={+(data.scale * GRID).toFixed(2)} onChange={(e) => setData({ ...data, scale: Math.max(0.01, +e.target.value) / GRID })} />
        <span className="text-xs text-muted-foreground">m</span>
        <Button size="sm" variant="outline" className="ml-auto" onClick={() => setData({ ...data, shapes: data.shapes.slice(0, -1) })} disabled={!data.shapes.length}>Undo</Button>
        <Button size="sm" variant="outline" onClick={() => confirm("Clear the whole diagram?") && setData({ ...data, shapes: [] })}>Clear</Button>
        <Button size="sm" onClick={() => onSave(data)}>Save</Button>
      </div>
      <svg ref={ref} viewBox={`0 0 ${W} ${H}`} className="w-full touch-none rounded-md border bg-card" onPointerDown={down} onPointerMove={move} onPointerUp={up}>
        <defs><pattern id="g" width={GRID} height={GRID} patternUnits="userSpaceOnUse"><path d={`M ${GRID} 0 L 0 0 0 ${GRID}`} fill="none" className="stroke-border" strokeWidth="1" /></pattern></defs>
        <rect width={W} height={H} fill="url(#g)" />
        {all.map((s, i) => <ShapeView key={i} s={s} scale={data.scale} />)}
      </svg>
    </div>
  );
}

function ShapeView({ s, scale }: { s: Shape; scale: number }) {
  if (s.t === "wall" || s.t === "line") {
    const mx = (s.x1 + s.x2) / 2, my = (s.y1 + s.y2) / 2;
    return <g>
      <line x1={s.x1} y1={s.y1} x2={s.x2} y2={s.y2} className={s.t === "wall" ? "stroke-foreground" : "stroke-primary"} strokeWidth={s.t === "wall" ? 6 : 2} strokeDasharray={s.t === "line" ? "6 4" : undefined} strokeLinecap="round" />
      <text x={mx} y={my - 8} textAnchor="middle" className="fill-primary text-[13px] font-semibold">{len(s, scale)}</text>
    </g>;
  }
  if (s.t === "rect") return <rect x={Math.min(s.x1, s.x2)} y={Math.min(s.y1, s.y2)} width={Math.abs(s.x2 - s.x1)} height={Math.abs(s.y2 - s.y1)} className="fill-primary/10 stroke-foreground" strokeWidth={2} />;
  if (s.t === "circle") return <ellipse cx={(s.x1 + s.x2) / 2} cy={(s.y1 + s.y2) / 2} rx={Math.abs(s.x2 - s.x1) / 2} ry={Math.abs(s.y2 - s.y1) / 2} className="fill-primary/10 stroke-foreground" strokeWidth={2} />;
  if (s.t === "text") return <text x={s.x} y={s.y} className="fill-foreground text-[15px]">{s.text}</text>;
  if (s.t !== "sym") return null;
  return <g><circle cx={s.x} cy={s.y} r={14} className="fill-background stroke-primary" strokeWidth={2} /><text x={s.x} y={s.y + 4} textAnchor="middle" className="fill-primary text-[9px] font-bold">{s.sym}</text></g>;
}

/** Diagrams attached to a job: list, create, edit, print. */
export function JobDiagrams({ jobId }: { jobId: string }) {
  const qc = useQueryClient();
  const [open, setOpen] = useState<string | null>(null);
  const { data: rows = [] } = useQuery({ queryKey: [keys.diagrams, jobId], queryFn: () => diagramsRepo.forJob(jobId) });
  const refresh = () => qc.invalidateQueries({ queryKey: [keys.diagrams, jobId] });
  async function create() {
    try { const data = await diagramsRepo.create(jobId, `Site diagram ${rows.length + 1}`); refresh(); setOpen(data.id); }
    catch (e) { toast.error((e as Error).message); }
  }
  return (
    <div className="space-y-3 rounded-lg border bg-card p-4">
      <div className="flex items-center justify-between"><h3 className="font-semibold">Site diagrams</h3><Button size="sm" variant="outline" onClick={create}>New diagram</Button></div>
      {rows.length === 0 && <p className="text-sm text-muted-foreground">Sketch the layout, walls with measurements, and where the power points, taps or units go.</p>}
      {rows.map((d) => (
        <div key={d.id} className="space-y-2">
          <div className="flex items-center gap-2">
            <Input defaultValue={d.title} className="h-8 max-w-xs" onBlur={async (e) => { await diagramsRepo.rename(d.id, e.target.value); refresh(); }} />
            <button className="text-sm text-primary" onClick={() => setOpen(open === d.id ? null : d.id)}>{open === d.id ? "Close" : "Open"}</button>
            <button className="text-sm text-destructive" onClick={async () => { if (!confirm("Delete this diagram?")) return; await diagramsRepo.remove(d.id); refresh(); }}>Delete</button>
          </div>
          {open === d.id && <SiteDiagramEditor initial={(d.data as unknown as Data) ?? { shapes: [], scale: 0.05 }} onSave={async (data) => {
            try { await diagramsRepo.save(d.id, data); toast.success("Diagram saved"); refresh(); } catch (e) { toast.error((e as Error).message); }
          }} />}
        </div>
      ))}
    </div>
  );
}
