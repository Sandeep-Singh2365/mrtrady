import { Button } from "@/components/ui/button";

export function ListState({ loading, error, retry }: { loading: boolean; error: Error | null; retry: () => unknown }) {
  if (error) return <div role="alert" className="flex flex-wrap items-center gap-3 border border-destructive p-3 text-sm"><span>{error.message}</span><Button variant="outline" size="sm" onClick={retry}>Retry</Button></div>;
  if (loading) return <div role="status" className="animate-pulse py-3 text-sm text-muted-foreground">Loading records…</div>;
  return null;
}
/** First-time empty list: one clear "create your first …" button instead of a blank table. */
export function FirstRecord({ show, title, hint, action, onAction }: { show: boolean; title: string; hint: string; action: string; onAction: () => void }) {
  if (!show) return null;
  return (
    <div className="rounded-lg border-2 border-dashed bg-card p-8 text-center">
      <p className="text-lg font-semibold">{title}</p>
      <p className="mx-auto mt-1 max-w-md text-sm text-muted-foreground">{hint}</p>
      <Button size="lg" className="mt-4" onClick={onAction}>{action}</Button>
    </div>
  );
}
