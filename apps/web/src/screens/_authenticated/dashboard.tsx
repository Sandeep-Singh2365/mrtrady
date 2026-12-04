import { coreRepo } from "@/lib/repos/core";
import { keys } from "@/lib/queryKeys";
import { createFileRoute, Link, Navigate } from "@/compat/router";
import { useQuery } from "@tanstack/react-query";
import { addDays, format, isToday, startOfDay } from "date-fns";
import { PageHeader, StatusPill } from "@/components/AppShell";
import { JOB_SELECT, useSettings } from "@/lib/data";
import type { jobsRepo } from "@/lib/repos/jobs";
import { useMe } from "@/lib/auth";
import { money, STATUS_LABEL, type JobStatus } from "@mrtrady/domain/money";
import { Button } from "@/components/ui/button";
import { GettingStarted, LicenceAlerts } from "@/components/GettingStarted";

export const Route = createFileRoute("/_authenticated/dashboard")({
  head: () => ({ meta: [{ title: "Dashboard — Mr Trady" }] }),
  component: Dashboard,
});

function Dashboard() {
  const { data: me } = useMe();
  const { data: settings } = useSettings();
  const { data: jobs = [] } = useQuery({
    queryKey: [keys.dashJobs],
    enabled: !!me?.isOffice,
    queryFn: async () => {
      const from = startOfDay(new Date()).toISOString(), to = addDays(startOfDay(new Date()), 1).toISOString();
      const [t, u] = await coreRepo.dashboardJobs(from, to);
      return [...(t.data ?? []), ...(u.data ?? [])];
    },
  });
  // One server-side summary instead of downloading invoices, bills and expenses to add up here.
  const { data: money_ } = useQuery({
    queryKey: [keys.dashMoney],
    enabled: !!me?.isOffice,
    queryFn: async () => {
      const { data, error } = await coreRepo.dashboardSummary();
      if (error) throw new Error(error.message);
      const d = (data ?? {}) as Record<string, number | null>;
      const revenue = Number(d["paid_month"] ?? 0), costs = Number(d["costs_month"] ?? 0);
      return {
        margin: revenue > 0 ? Math.round(((revenue - costs) / revenue) * 100) : null,
        unpaid: Number(d["outstanding"] ?? 0), revenue,
        pendingQuotes: Number(d["quotes_open"] ?? 0), requests: Number(d["requests_new"] ?? 0), openJobs: Number(d["jobs_open"] ?? 0),
        rating: d["rating"] == null ? null : Number(d["rating"]),
      };
    },
  });

  if (me && !me.isOffice) return <Navigate to="/my-day" />;

  const today = jobs.filter((j) => j.scheduled_start && isToday(new Date(j.scheduled_start)));
  const unscheduled = jobs.filter(
    (j) => !j.scheduled_start && ["work_order", "quote"].includes(j.status),
  );

  const tiles = settings?.dashboard_tiles ?? ["open_jobs", "today", "outstanding", "revenue_month", "quotes_pending", "requests"];
  const all: Record<string, { label: string; value: string | number; to: string }> = {
    today: { label: "Jobs today", value: today.length, to: "/dispatch" },
    open_jobs: { label: "Open jobs", value: money_?.openJobs ?? 0, to: "/jobs" },
    quotes_pending: { label: "Quotes awaiting reply", value: money_?.pendingQuotes ?? 0, to: "/quotes" },
    outstanding: { label: "Money owed to you", value: money(money_?.unpaid), to: "/invoices" },
    revenue_month: { label: "Paid this month", value: money(money_?.revenue), to: "/reports" },
    requests: { label: "New requests", value: money_?.requests ?? 0, to: "/requests" },
    profit: { label: "Profit margin (this month)", value: money_?.margin == null ? "—" : `${money_.margin}%`, to: "/reports" },
    unscheduled: { label: "Unscheduled jobs", value: unscheduled.length, to: "/dispatch" },
    nps: { label: "Avg rating (6 mo)", value: money_?.rating ? `${money_.rating.toFixed(1)} / 5` : "—", to: "/quality" },
  };
  const stats = tiles.filter((t) => all[t]).map((t) => all[t]!);

  return (
    <>
      <PageHeader
        title={`G'day, ${me?.full_name?.split(" ")[0] ?? ""}`}
        subtitle={format(new Date(), "EEEE d MMMM")}
        actions={
          <Button asChild>
            <Link to="/jobs" search={{ new: true }}>New job</Link>
          </Button>
        }
      />
      <div className="space-y-6 p-6">
        {me?.isAdmin && <GettingStarted orgId={me.orgId} />}
        {me?.isOffice && <LicenceAlerts />}
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-6">
          {stats.map((s) => (
            <Link key={s.label} to={s.to} className="rounded-lg border bg-card p-4 hover:border-primary">
              <div className="text-xs uppercase tracking-wide text-muted-foreground">{s.label}</div>
              <div className="mt-1 font-display text-2xl font-bold">{s.value}</div>
            </Link>
          ))}
        </div>
        <div className="grid gap-6 lg:grid-cols-2">
          <JobList title="Today's schedule" jobs={today} empty="Nothing booked today." />
          <JobList title="Needs scheduling" jobs={unscheduled} empty="All caught up." />
        </div>
      </div>
    </>
  );
}

type J = Awaited<ReturnType<typeof jobsRepo.forSchedule>>[number];

function JobList({ title, jobs, empty }: { title: string; jobs: J[]; empty: string }) {
  return (
    <div className="rounded-lg border bg-card">
      <div className="border-b px-4 py-3 font-display font-semibold">{title}</div>
      {jobs.length === 0 && <p className="p-4 text-sm text-muted-foreground">{empty}</p>}
      <ul className="divide-y">
        {jobs.map((j) => (
          <li key={j.id}>
            <Link
              to="/jobs/$id"
              params={{ id: j.id }}
              className="flex items-center justify-between gap-3 px-4 py-3 hover:bg-muted"
            >
              <div className="min-w-0">
                <div className="truncate font-medium">
                  #{j.job_no} {j.title}
                </div>
                <div className="truncate text-xs text-muted-foreground">
                  {j.clients?.name} · {j.client_sites?.address}
                  {j.scheduled_start && ` · ${format(new Date(j.scheduled_start), "h:mm a")}`}
                </div>
              </div>
              <StatusPill status={j.status} label={STATUS_LABEL[j.status as JobStatus]} />
            </Link>
          </li>
        ))}
      </ul>
    </div>
  );
}
