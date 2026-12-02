import { ReadOnlyGuard, WriteActions } from "@/components/ReadOnlyGuard";
import { keys } from "@/lib/queryKeys";
import { useStackLabels } from "@/lib/stackLabels";
import { Link, Outlet, useNavigate, useRouter, useRouterState } from "@/compat/router";
import { useQueryClient } from "@tanstack/react-query";
import {
  LayoutDashboard,
  Briefcase,
  CalendarDays,
  Users,
  FileText,
  Receipt,
  Package,
  HardHat,
  Settings,
  Smartphone,
  LogOut,
  Calculator,
  BarChart3,
  MapPinned,
  ClipboardCheck,
  MessageSquare,
  Boxes,
  Menu,
  Inbox,
  Clock,
  Truck,
  Repeat,
  Route as RouteIcon,
  Layers,
  Bell,
  Search,
  FolderKanban,
  Wrench,
  FileBadge,
  Landmark,
  FileSpreadsheet,
  Crown,
  BookImage,
  Megaphone,
  CalendarRange,
  MessagesSquare,
  ScanLine,
  FileSignature,
  History,
  Smile,
  ShieldCheck,
  HandCoins,
  CreditCard,
  Receipt as TaxIcon,
  Network,
  HelpCircle,
  Building,
  Building2,
  ChevronsUpDown,
  Plus,
  LifeBuoy,
  SlidersHorizontal,
  Plug,
  UserCog,
  Lock,
  ArrowLeft,
} from "lucide-react";
import { useFeatures } from "@/lib/features";
import { UpgradePage } from "@/components/UpgradeGate";
import { NAV_ITEMS, NAV_GROUPS, PRIMARY_NAV } from "@/lib/nav";
import { iconFor } from "@/components/navIcons";
import { QuickCreate } from "@/components/QuickCreate";
import { PageHelp, TourOverlay } from "@/components/HelpKit";
import { useEffect } from "react";
import { ArrivalWatcher, OfflineBar } from "@/components/FieldHelpers";
import { CommandMenu, ThemeToggle, useSavedTheme } from "@/components/CommandMenu";
import { registerOfflineSupport, listenForOutboxSync } from "@/lib/pwa";
import { replayOutbox } from "@/lib/offline";
import { useSettings } from "@/lib/data";
import { useQuery } from "@tanstack/react-query";
import { formatDistanceToNow } from "date-fns";
import { useState, type ReactNode } from "react";
import { sessionRepo } from "@/lib/repos/session";
import { useMe, switchOrg } from "@/lib/auth";
import { notificationsRepo } from "@/lib/repos/notifications";
import { cn } from "@/lib/utils";

const officeNav = [
  { to: "/dashboard", label: "Dashboard", icon: LayoutDashboard },
  { to: "/requests", label: "Requests", icon: Inbox },
  { to: "/jobs", label: "Jobs", icon: Briefcase },
  { to: "/dispatch", label: "Dispatch", icon: CalendarDays },
  { to: "/calendar", label: "Calendar", icon: CalendarRange },
  { to: "/projects", label: "Projects", icon: FolderKanban },
  { to: "/inbox", label: "Text inbox", icon: MessagesSquare },
  { to: "/clients", label: "Clients", icon: Users },
  { to: "/quotes", label: "Quotes", icon: FileText },
  { to: "/invoices", label: "Invoices", icon: Receipt },
  { to: "/accounting", label: "Accounting", icon: Calculator },
  { to: "/tax-reports", label: "Tax & sync", icon: TaxIcon },
  { to: "/payroll", label: "Payroll & ABA", icon: Landmark },
  { to: "/memberships", label: "Memberships", icon: Crown },
  { to: "/campaigns", label: "Campaigns", icon: Megaphone },
  { to: "/reports", label: "Reports", icon: BarChart3 },
  { to: "/map", label: "Staff map", icon: MapPinned },
  { to: "/routes", label: "Route planner", icon: RouteIcon },
  { to: "/timesheets", label: "Timesheets", icon: Clock },
  { to: "/service-plans", label: "Service plans", icon: Repeat },
  { to: "/purchase-orders", label: "Purchase orders", icon: Truck },
  { to: "/items", label: "Price list", icon: Package },
  { to: "/price-files", label: "Wholesaler prices", icon: FileSpreadsheet },
  { to: "/catalog", label: "Price book", icon: BookImage },
  { to: "/certificates", label: "Certificates", icon: FileBadge },
  { to: "/tools", label: "Tools & plant", icon: Wrench },
  { to: "/scan", label: "Scan asset", icon: ScanLine },
  { to: "/inventory", label: "Inventory", icon: Boxes },
  { to: "/forms", label: "Forms", icon: ClipboardCheck },
  { to: "/setup", label: "Job setup", icon: Layers },
  { to: "/messages", label: "Messages", icon: MessageSquare },
  { to: "/contracts", label: "Contracts", icon: FileSignature },
  { to: "/subcontractor-bills", label: "Subcontractor bills", icon: HandCoins },
  { to: "/quality", label: "Satisfaction", icon: Smile },
  { to: "/activity", label: "Activity log", icon: History },
  { to: "/staff", label: "Staff", icon: HardHat },
  { to: "/security", label: "Security", icon: ShieldCheck },
  { to: "/settings", label: "Settings", icon: Settings },
  { to: "/divisions", label: "Divisions & brands", icon: Building },
  { to: "/group", label: "All my businesses", icon: Network },
  { to: "/billing", label: "Plan & billing", icon: CreditCard },
  { to: "/help", label: "Help", icon: HelpCircle },
  { to: "/my-day", label: "My Day", icon: Smartphone },
  { to: "/customise", label: "Customise", icon: SlidersHorizontal },
  { to: "/integrations", label: "Integrations", icon: Plug },
  { to: "/preferences", label: "My preferences", icon: UserCog },
] as const;
const staffNav = [
  { to: "/my-day", label: "My Day", icon: Smartphone },
  { to: "/routes", label: "My route", icon: RouteIcon },
  { to: "/timesheets", label: "Timesheets", icon: Clock },
  { to: "/catalog", label: "Price book", icon: BookImage },
  { to: "/scan", label: "Scan asset", icon: ScanLine },
  { to: "/security", label: "Security", icon: ShieldCheck },
  { to: "/preferences", label: "My preferences", icon: UserCog },
  { to: "/help", label: "Help", icon: HelpCircle },
] as const;
const subNav = [
  { to: "/my-day", label: "My jobs", icon: Smartphone },
  { to: "/routes", label: "My route", icon: RouteIcon },
  { to: "/timesheets", label: "Timesheets", icon: Clock },
  { to: "/subcontractor-bills", label: "My bills", icon: HandCoins },
  { to: "/security", label: "Security", icon: ShieldCheck },
  { to: "/preferences", label: "My preferences", icon: UserCog },
  { to: "/help", label: "Help", icon: HelpCircle },
] as const;

function TopBar() {
  const navigate = useNavigate();
  const qc = useQueryClient();
  const [q, setQ] = useState("");
  const [open, setOpen] = useState(false);
  const { data: me } = useMe();
  const { data: notes = [] } = useQuery({
    queryKey: [keys.notifications],
    refetchInterval: 60000,
    queryFn: notificationsRepo.latest,
  });
  const unread = notes.filter((n) => !n.read_at).length;
  async function markAll() {
    const ids = notes.filter((n) => !n.read_at).map((n) => n.id);
    await notificationsRepo.markRead(ids);
    qc.invalidateQueries({ queryKey: [keys.notifications] });
  }
  return (
    <div className="no-print sticky top-0 z-20 flex items-center gap-2 border-b bg-card px-2 py-1.5 sm:px-4 sm:py-2">
      {/* Phones: this single bar replaces the old separate title bar; the menu opens from the bottom "More" tab. */}
      <Link to="/dashboard" aria-label="Mr Trady home" className="grid h-8 w-8 shrink-0 place-items-center rounded-md bg-primary font-display text-sm font-bold text-primary-foreground md:hidden">MT</Link>
      {me?.isOffice && (
        <form className="relative min-w-0 max-w-md flex-1" onSubmit={(e) => { e.preventDefault(); navigate({ to: "/search", search: { q } }); }}>
          <Search className="absolute left-2.5 top-2.5 h-4 w-4 text-muted-foreground" />
          <input aria-label="Search" value={q} onChange={(e) => setQ(e.target.value)} placeholder="Search jobs, clients, quotes, invoice #…" className="h-9 w-full rounded-md border bg-background pl-8 pr-2 text-sm" />
        </form>
      )}
      <div className="ml-auto flex shrink-0 items-center gap-0.5 sm:gap-1"><div className="hidden md:block"><QuickCreate office={!!me?.isOffice} variant="header" /></div><PageHelp /><CommandMenu items={me?.isOffice ? officeNav : staffNav} /><ThemeToggle /></div>
      <div className="relative">
        <button aria-label="Notifications" className="relative rounded-md p-2 hover:bg-muted" onClick={() => setOpen(!open)}>
          <Bell className="h-5 w-5" />
          {unread > 0 && <span className="absolute -right-0.5 -top-0.5 grid h-4 min-w-4 place-items-center rounded-full bg-primary px-1 text-[10px] font-bold text-primary-foreground">{unread}</span>}
        </button>
        {open && (
          <div className="absolute right-0 z-50 mt-2 w-80 rounded-lg border bg-popover p-2 text-popover-foreground shadow-lg">
            <div className="flex items-center justify-between px-2 py-1"><b className="text-sm">Notifications</b><button className="text-xs text-primary" onClick={markAll}>Mark all read</button></div>
            <ul className="max-h-96 overflow-y-auto">
              {notes.map((n) => (
                <li key={n.id}>
                  <button className={cn("w-full rounded-md px-2 py-2 text-left text-sm hover:bg-muted", !n.read_at && "font-semibold")} onClick={async () => { setOpen(false); await notificationsRepo.markRead([n.id]); qc.invalidateQueries({ queryKey: [keys.notifications] }); if (n.link) window.location.assign(n.link); }}>
                    <div>{n.title}</div>
                    {n.body && <div className="truncate text-xs font-normal text-muted-foreground">{n.body}</div>}
                    <div className="text-[11px] font-normal text-muted-foreground">{formatDistanceToNow(new Date(n.created_at))} ago</div>
                  </button>
                </li>
              ))}
              {notes.length === 0 && <li className="px-2 py-4 text-center text-sm text-muted-foreground">Nothing yet.</li>}
            </ul>
          </div>
        )}
      </div>
    </div>
  );
}

export function AppShell() {
  const { data: me } = useMe();
  const qc = useQueryClient();
  const navigate = useNavigate();
  const [open, setOpen] = useState(false);
  useStackLabels();
  // Office sidebar is the short ServiceM8-style list; every other page lives in Settings & tools (/manage).
  const primaryNav = PRIMARY_NAV.map((p) => ({ ...p, icon: iconFor(p.to) }));
  // Office staff can switch to Field mode on site: only the technician pages, big field actions first.
  const [fieldMode, setFieldMode] = useState(false);
  useEffect(() => { setFieldMode(localStorage.getItem("mt_mode") === "field"); }, []);
  const allowed = me?.workMode ?? "field";
  const officeMode = !!me?.isOffice && allowed !== "field" && (allowed === "office" || !fieldMode);
  const nav: readonly { to: string; label: string; icon: typeof Settings }[] = officeMode ? primaryNav : me?.isSub ? subNav : me?.isOffice ? [...staffNav.slice(0, 1), { to: "/jobs", label: "Jobs", icon: Briefcase }, { to: "/calendar", label: "Schedule", icon: CalendarRange }, { to: "/clients", label: "Clients", icon: Users }, ...staffNav.slice(1)] : staffNav;
  const { data: navSettings } = useSettings();
  const menuHidden = (navSettings?.menu_hidden ?? {}) as Record<string, string[]>;
  // Owners/admins use the "admin" column (with a show-everything switch); custom roles have their own column.
  const roleKey = me?.isAdmin ? "admin" : me?.customRoleId ? `custom:${me.customRoleId}` : me?.isOffice ? "office" : "staff";
  const showAll = me?.isAdmin && typeof window !== "undefined" && localStorage.getItem("mt_show_all_menu") === "1";
  const essentials = ["/settings", "/customise", "/billing", "/help", "/preferences", "/manage"];
  const hiddenFor = showAll ? [] : (menuHidden[roleKey] ?? []).filter((t) => !(me?.isAdmin && essentials.includes(t)));
  const { lockedPath } = useFeatures();
  const groupOf = (to: string) => NAV_ITEMS.find((x) => x.to === to)?.group ?? "Business";
  const visibleNav = [...nav].filter((n) => !hiddenFor.includes(n.to));
  const groupHead = (_i: number): string | undefined => undefined;
  void groupOf; void NAV_GROUPS;
  const [orgOpen, setOrgOpen] = useState(false);
  const { data: announcements = [] } = useQuery({
    queryKey: [keys.announcements],
    enabled: !!me?.orgId,
    queryFn: notificationsRepo.announcements,
  });
  const [hiddenAnn, setHiddenAnn] = useState<string | null>(null);
  const { data: settings } = useSettings();
  const { data: aal } = useQuery({
    queryKey: [keys.aal],
    queryFn: async () => {
      const [{ data: lvl }, { data: f }] = await sessionRepo.mfaState();
      return { needsCode: lvl?.nextLevel === "aal2" && lvl.currentLevel !== "aal2", hasFactor: !!f?.totp.some((x) => x.status === "verified") };
    },
  });
  useEffect(() => { registerOfflineSupport(); return listenForOutboxSync(() => replayOutbox()); }, []);
  useSavedTheme();
  useEffect(() => { if (aal?.needsCode) navigate({ to: "/auth", replace: true }); }, [aal?.needsCode, navigate]);
  const mustSetUpMfa = !!(settings?.require_mfa_office && me?.isOffice && aal && !aal.hasFactor);
  const pathname = useRouterState({ select: (r) => r.location.pathname });
  useEffect(() => { if (mustSetUpMfa && pathname !== "/security") navigate({ to: "/security", replace: true }); }, [mustSetUpMfa, pathname, navigate]);

  useEffect(() => { if (me && !me.orgId && pathname !== "/onboarding" && pathname !== "/platform") navigate({ to: "/onboarding", replace: true }); }, [me, pathname, navigate]);
  const current = me?.orgs.find((o) => o.id === me.orgId);
  async function pick(id: string) {
    setOrgOpen(false);
    await switchOrg(id);
    await qc.cancelQueries();
    qc.clear();
    navigate({ to: "/dashboard" });
  }
  async function leaveSupport() {
    if (!me?.orgId) return;
    await notificationsRepo.stopSupportAccess(me.orgId);
    qc.clear();
    navigate({ to: "/platform" });
  }

  if (me && !me.orgId) {
    return <div className="min-h-screen bg-background"><div className="hazard-stripe h-1.5" /><Outlet /></div>;
  }

  async function signOut() {
    await qc.cancelQueries();
    qc.clear();
    await sessionRepo.signOut();
    navigate({ to: "/auth", replace: true });
  }

  return (
    <div className="flex min-h-screen">
      <aside
        className={cn(
          "no-print fixed inset-y-0 left-0 z-40 flex w-60 flex-col bg-sidebar text-sidebar-foreground transition-transform md:static md:translate-x-0",
          open ? "translate-x-0" : "-translate-x-full",
        )}
      >
        <div className="hazard-stripe h-1.5" />
        <div className="flex items-center gap-2 px-5 py-5">
          <div className="grid h-9 w-9 place-items-center rounded-md bg-sidebar-primary font-display text-lg font-bold text-sidebar-primary-foreground">
            MT
          </div>
          <span className="font-display text-xl font-bold text-sidebar-accent-foreground">
            Mr Trady
          </span>
        </div>
        <div className="relative px-3 pb-3">
          <button onClick={() => setOrgOpen(!orgOpen)} className="flex w-full items-center gap-2 rounded-md border border-sidebar-border px-3 py-2 text-left text-sm hover:bg-sidebar-accent" aria-label="Switch business">
            <Building2 className="h-4 w-4 shrink-0 text-sidebar-primary" />
            <span className="flex-1 truncate font-medium text-sidebar-accent-foreground">{me?.orgName ?? "Business"}</span>
            <ChevronsUpDown className="h-3.5 w-3.5 opacity-60" />
          </button>
          {orgOpen && (
            <div className="absolute left-3 right-3 z-50 mt-1 rounded-md border bg-popover p-1 text-popover-foreground shadow-lg">
              {me?.orgs.map((o) => (
                <button key={o.id} onClick={() => pick(o.id)} className={cn("flex w-full items-center justify-between rounded px-2 py-1.5 text-left text-sm hover:bg-muted", o.id === me.orgId && "font-semibold")}>
                  <span className="truncate">{o.name}</span><span className="text-[10px] capitalize text-muted-foreground">{o.support ? "support" : o.role}</span>
                </button>
              ))}
              <Link to="/onboarding" onClick={() => setOrgOpen(false)} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm text-primary hover:bg-muted"><Plus className="h-3.5 w-3.5" /> Add a business</Link>
              {me?.isPlatformAdmin && <Link to="/platform" onClick={() => setOrgOpen(false)} className="flex items-center gap-2 rounded px-2 py-1.5 text-sm hover:bg-muted"><LifeBuoy className="h-3.5 w-3.5" /> Platform admin</Link>}
            </div>
          )}
        </div>
        <nav className="flex-1 space-y-0.5 overflow-y-auto px-3">
          {visibleNav.map((n, i) => (
            <div key={n.to}>
              {groupHead(i) && <div className="px-3 pb-1 pt-3 text-[10px] font-semibold uppercase tracking-wider opacity-60">{groupHead(i)}</div>}
              <Link
                to={n.to}
                onClick={() => setOpen(false)}
                className="flex items-center gap-3 rounded-md px-3 py-2 text-sm font-medium hover:bg-sidebar-accent hover:text-sidebar-accent-foreground"
                activeProps={{ className: "bg-sidebar-accent text-sidebar-primary" }}
              >
                <n.icon className="h-4 w-4" />
                <span className="flex-1">{n.label}</span>
                {lockedPath(n.to) && <Lock aria-label="Not on your plan" className="h-3 w-3 opacity-60" />}
              </Link>
            </div>
          ))}
        </nav>
        <div className="border-t border-sidebar-border p-4">
          <div className="truncate text-sm font-medium text-sidebar-accent-foreground">
            {me?.full_name}
          </div>
          <div className="text-xs capitalize opacity-70">{me?.roles.join(", ")}</div>
          {me?.isOffice && allowed === "both" && (
            <button onClick={() => { const v = !fieldMode; localStorage.setItem("mt_mode", v ? "field" : "office"); setFieldMode(v); navigate({ to: v ? "/my-day" : "/dashboard" }); }}
              className="mt-3 flex w-full items-center justify-center gap-2 rounded-md border border-sidebar-border px-2 py-1.5 text-xs font-medium hover:bg-sidebar-accent">
              {fieldMode ? "Switch to Office mode" : "Switch to Field mode"}
            </button>
          )}
          <button
            onClick={signOut}
            className="mt-3 flex items-center gap-2 text-xs opacity-80 hover:text-sidebar-primary"
          >
            <LogOut className="h-3.5 w-3.5" /> Sign out
          </button>
        </div>
      </aside>
      {open && (
        <div className="fixed inset-0 z-30 bg-foreground/40 md:hidden" onClick={() => setOpen(false)} />
      )}
      <main className="min-w-0 flex-1">
        <TopBar />
        <TourOverlay />
        <OfflineBar />
        {me && <ArrivalWatcher userId={me.id} />}
        {current?.support && (
          <div className="no-print flex flex-wrap items-center gap-2 border-b bg-info/15 px-4 py-2 text-sm">
            You're viewing {me?.orgName} as platform support. Everything you do is logged. <button onClick={leaveSupport} className="font-semibold underline">Leave support view</button>
          </div>
        )}
        {me && !me.writable && (
          <div className="no-print flex flex-wrap items-center gap-2 border-b bg-destructive/15 px-4 py-2 text-sm">
            This business is read-only — the trial ended or a payment is overdue. {me.isOwner ? <Link to="/billing" className="font-semibold underline">Choose a plan</Link> : "Ask the owner to update the plan."}
          </div>
        )}
        {announcements[0] && hiddenAnn !== announcements[0].id && (
          <div className="no-print flex items-start gap-2 border-b bg-accent px-4 py-2 text-sm">
            <span className="flex-1"><b>{announcements[0].title}</b> — {announcements[0].body}</span>
            <button className="text-xs" onClick={() => setHiddenAnn(announcements[0]!.id)}>Dismiss</button>
          </div>
        )}
        {mustSetUpMfa && (
          <div className="no-print flex flex-wrap items-center gap-2 border-b bg-destructive/15 px-4 py-2 text-sm">
            Your business requires two-step login for office staff. <Link to="/security" className="font-semibold underline">Set it up now</Link>
          </div>
        )}
        <div className="pb-16 md:pb-0"><ReadOnlyGuard>{lockedPath(pathname) ? <UpgradePage feature={lockedPath(pathname)!} /> : <Outlet />}</ReadOnlyGuard></div>
        <nav aria-label="Quick tabs" className="no-print fixed inset-x-0 bottom-0 z-30 grid grid-cols-5 border-t bg-card md:hidden">
          {(officeMode
            ? ([["/dashboard", "Home", LayoutDashboard], ["/jobs", "Jobs", Briefcase], null, ["/clients", "Clients", Users]] as const)
            : ([["/my-day", "My day", Smartphone], ["/jobs", "Jobs", Briefcase], null, ["/calendar", "Schedule", CalendarRange]] as const)
          ).map((t) => t === null ? <QuickCreate key="new" office={officeMode} variant="tab" /> : (
            <Link key={t[0]} to={t[0]} className="flex min-h-14 flex-col items-center justify-center gap-0.5 py-2 text-[11px] text-muted-foreground" activeProps={{ className: "text-primary" }}>
              {(() => { const Icon = t[2]; return <Icon className="h-5 w-5" />; })()}{t[1]}
            </Link>
          ))}
          <button onClick={() => setOpen(true)} className="flex flex-col items-center gap-0.5 py-2 text-[11px] text-muted-foreground"><Menu className="h-5 w-5" />More</button>
        </nav>
      </main>
    </div>
  );
}

export function PageHeader({
  title,
  subtitle,
  actions,
}: {
  title: string;
  subtitle?: string | undefined;
  actions?: ReactNode;
}) {
  const path = useRouterState({ select: (r) => r.location.pathname });
  const showBack = !TOP_LEVEL.has(path);
  return (
    <div className="no-print flex flex-wrap items-end justify-between gap-2 border-b bg-card px-4 py-3 sm:gap-3 sm:px-6 sm:py-5">
      <div className="flex min-w-0 items-center gap-2">
        {showBack && <BackButton />}
        <div className="min-w-0">
        <h1 className="truncate text-xl font-bold sm:text-2xl">{title}</h1>
        {subtitle && <p className="line-clamp-2 text-sm text-muted-foreground sm:line-clamp-none">{subtitle}</p>}
        </div>
      </div>
      <div className="flex flex-wrap gap-2"><WriteActions>{actions}</WriteActions></div>
    </div>
  );
}

const statusTone: Record<string, string> = {
  quote: "bg-info/15 text-info",
  work_order: "bg-warning/25 text-foreground",
  in_progress: "bg-primary/15 text-primary",
  completed: "bg-success/15 text-success",
  invoiced: "bg-secondary text-secondary-foreground",
  paid: "bg-success text-success-foreground",
  cancelled: "bg-muted text-muted-foreground line-through",
  draft: "bg-muted text-muted-foreground",
  sent: "bg-info/15 text-info",
  accepted: "bg-success/15 text-success",
  declined: "bg-destructive/15 text-destructive",
  void: "bg-muted text-muted-foreground line-through",
  overdue: "bg-destructive/15 text-destructive",
};

export function StatusPill({ status, label }: { status: string; label?: string }) {
  return (
    <span
      className={cn(
        "inline-flex items-center rounded-full px-2.5 py-0.5 text-xs font-semibold",
        statusTone[status] ?? "bg-muted",
      )}
    >
      {label ?? status.replace("_", " ")}
    </span>
  );
}

const TOP_LEVEL = new Set(["/dashboard", "/my-day", "/calendar", "/jobs", "/quotes", "/invoices", "/clients", "/staff", "/reports", "/manage"]);

/** Go back to the previous screen (falls back to the parent list when opened from a link). */
export function BackButton({ fallback }: { fallback?: string }) {
  const navigate = useNavigate();
  const router = useRouter();
  const path = useRouterState({ select: (r) => r.location.pathname });
  const parent = fallback ?? ("/" + (path.split("/").filter(Boolean)[0] ?? "dashboard"));
  return (
    <button type="button" aria-label="Back" title="Back"
      className="grid h-10 w-10 shrink-0 place-items-center rounded-full border bg-background text-foreground hover:bg-accent"
      onClick={() => { if (router.history.canGoBack()) router.history.back(); else navigate({ to: parent === path ? "/dashboard" : parent }); }}>
      <ArrowLeft className="h-5 w-5" />
    </button>
  );
}
