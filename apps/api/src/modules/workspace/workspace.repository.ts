// The signed-in person's workspace: who they are, their business, staff, settings, permissions and plan features,
// plus small writes the browser makes on their behalf (location pings, push subscriptions, map positions, offline
// outbox). Browser hooks: apps/web/src/lib/{auth,data,features,perms,schedule,push,location,geo,offline}.ts
import type { Json, TablesInsert } from "@mrtrady/domain/database.types";
import { unwrap } from "@mrtrady/domain/results";
import { orgFilePath } from "@mrtrady/domain/saas";
import { resolveWorkMode, type Me, type OrgRole, type OrgSummary } from "@mrtrady/domain/workspace";
import { db } from "../../data-access/request-db";

const VERSIONED = new Set(["job_notes", "job_forms", "job_materials"]);
const CONFLICT = "Someone else changed this on another device since you went offline";
const tableName = (t: string) => { if (!/^[a-z][a-z0-9_]{0,62}$/.test(t)) throw new Error("Unknown table"); return t as "job_notes"; };

export type OutboxWrite =
  | { kind: "insert"; table: string; values: Record<string, unknown> }
  | { kind: "update"; table: string; id: string; values: Record<string, unknown>; baseUpdatedAt?: string | null };

export const workspaceRepo = {
  async me(): Promise<Me | null> {
    const { data } = await db.auth.getUser();
    const user = data.user;
    if (!user) return null;
    const [{ data: profile }, { data: members }, { data: pa }, { data: cur }] = await Promise.all([
      db.from("profiles").select("full_name,email,subcontractor").eq("id", user.id).maybeSingle(),
      db.from("organization_members").select("org_id,role,support,custom_role_id,work_mode,organizations(name,slug),custom_roles(base_role)").eq("user_id", user.id).eq("active", true),
      db.from("platform_admins").select("user_id").eq("user_id", user.id).maybeSingle(),
      db.rpc("current_org_id"),
    ]);
    const orgs: OrgSummary[] = (members ?? []).map((m) => ({
      id: m.org_id,
      name: (m.organizations as { name: string } | null)?.name ?? "Business",
      role: m.role as OrgRole,
      support: m.support,
    }));
    const active = orgs.find((o) => o.id === cur) ?? null;
    const mem = (members ?? []).find((m) => m.org_id === cur);
    const customRoleId = (mem?.custom_role_id as string | null) ?? null;
    const customRoleBase = ((mem?.custom_roles as { base_role: string } | null)?.base_role ?? null) as "office" | "staff" | null;
    const role = active?.role ?? null;
    const office = role === "owner" || role === "admin" || role === "office";
    let writable = true;
    if (active) writable = !!(await db.rpc("org_writable", { _org: active.id })).data;
    return {
      id: user.id,
      email: user.email ?? null,
      full_name: profile?.full_name || user.email || "",
      roles: role ? [role] : [],
      role,
      isOwner: role === "owner",
      isAdmin: role === "owner" || role === "admin",
      isOffice: office,
      isSub: !!profile?.subcontractor && !office,
      isPlatformAdmin: !!pa,
      orgId: active?.id ?? null,
      orgName: active?.name ?? null,
      orgSlug: ((members ?? []).find((m) => m.org_id === cur)?.organizations as { slug?: string | null } | null)?.slug ?? null,
      orgs,
      writable,
      customRoleId,
      customRoleBase,
      workMode: resolveWorkMode(role, (mem as { work_mode?: string | null } | undefined)?.work_mode ?? null),
    };
  },

  /** The signed-in user's chosen landing screen (preferences), or null. */
  async landing() {
    const { data: u } = await db.auth.getUser();
    if (!u.user) return null;
    const { data } = await db.from("user_preferences").select("landing").eq("user_id", u.user.id).maybeSingle();
    return data;
  },

  async switchOrg(orgId: string) {
    const { error } = await db.rpc("switch_organization", { _org: orgId });
    if (error) throw new Error(error.message);
  },

  /** Who is signed in and which business is active (the offline outbox checks this before replaying). */
  async identity() {
    const { data: user, error: authError } = await db.auth.getUser();
    const { data: org, error: orgError } = await db.rpc("current_org_id");
    return { userId: authError ? null : user.user?.id ?? null, orgId: orgError ? null : (org as string | null) ?? null, ok: !authError && !orgError };
  },

  async staff() {
    const org = (await db.rpc("current_org_id")).data;
    const members = (await db.from("organization_members").select("user_id, role, support, custom_role_id, work_mode").eq("org_id", org ?? "").eq("active", true)).data ?? [];
    const ids = members.filter((m) => !m.support).map((m) => m.user_id);
    if (!ids.length) return [];
    const profiles = unwrap(await db.from("profiles").select("*").in("id", ids).order("full_name"));
    return profiles.map((p) => ({
      ...p,
      roles: members.filter((r) => r.user_id === p.id).map((r) => r.role as string),
      custom_role_id: (members.find((r) => r.user_id === p.id)?.custom_role_id ?? null) as string | null,
      work_mode: (members.find((r) => r.user_id === p.id)?.work_mode ?? null) as string | null,
    }));
  },

  items: async () => unwrap(await db.from("items").select("*").order("name")),

  /** Settings row for the active business (row-level rules return only that one). */
  settings: async () => unwrap(await db.from("business_settings").select("*").limit(1).single()),

  /** Active business record with its subscription and plan. */
  async org() {
    const id = (await db.rpc("current_org_id")).data;
    if (!id) return null;
    const [{ data: org }, { data: sub }, { data: plans }, { data: seats }] = await Promise.all([
      db.from("organizations").select("*").eq("id", id).single(),
      db.from("subscriptions").select("*").eq("org_id", id).maybeSingle(),
      db.from("plans").select("*").order("sort"),
      db.rpc("seat_count", { _org: id }),
    ]);
    return { org, sub, plans: plans ?? [], seats: seats ?? 0 };
  },

  async logActivity(job_id: string, message: string) {
    await db.from("activity_log").insert({ job_id, message });
  },

  /** Put a file path inside the active business's storage folder. */
  async orgPath(path: string) {
    const org = (await db.rpc("current_org_id")).data;
    if (!org) throw new Error("No active business");
    return orgFilePath(org, path);
  },

  /** Plan catalogue (public): plans, features and which plan has which feature. */
  async catalog() {
    const [p, f, pf] = await Promise.all([
      db.from("plans").select("*").order("sort"),
      db.from("features").select("key,name,description,routes,sort").order("sort"),
      db.from("plan_features").select("plan_id,feature_key"),
    ]);
    return { plans: p.data ?? [], features: f.data ?? [], planFeatures: pf.data ?? [] };
  },

  /** Feature keys the active business can use. */
  async myFeatures(): Promise<string[]> {
    const { data, error } = await db.rpc("my_features");
    if (error) throw error;
    return ((data ?? []) as unknown as (string | { my_features: string })[]).map((x) => (typeof x === "string" ? x : x.my_features));
  },

  async permissions(userId: string) {
    const [r, o] = await Promise.all([
      db.from("role_permissions").select("role,perm,allowed"),
      db.from("member_permission_overrides").select("perm,allowed").eq("user_id", userId),
    ]);
    return { roles: r.data ?? [], overrides: o.data ?? [] };
  },

  /** An editable list for the active business (job types, lead sources, holidays...). */
  orgList: async (kind: string) => (await db.from("org_lists").select("*").eq("kind", kind).eq("active", true).order("sort")).data ?? [],

  /** Reschedule/unschedule through the database (clash check, activity entry and client notice together). */
  reschedule: async (args: { _job: string; _start: string | null; _end: string | null; _assignee: string | null; _notify: boolean; _force: boolean }) =>
    await db.rpc("reschedule_job", args as never),

  savePushSubscription: async (row: TablesInsert<"push_subscriptions">) => await db.from("push_subscriptions").upsert(row, { onConflict: "endpoint" }),
  removePushSubscription: async (endpoint: string) => await db.from("push_subscriptions").delete().eq("endpoint", endpoint),

  recordLocation: async (row: TablesInsert<"staff_locations">) => await db.from("staff_locations").insert(row),

  /** Map position found for a site (geocoded in the browser). */
  saveSiteCoords: async (id: string, p: { lat: number; lng: number }) => await db.from("client_sites").update(p).eq("id", id),

  /** Offline outbox: the photo row after the file itself was uploaded. */
  outboxPhoto: async (row: { id: string; org_id: string; job_id: string; path: string; tag: string | null }) =>
    await db.from("job_photos").upsert(row as never, { onConflict: "id", ignoreDuplicates: true }),

  /** Offline outbox: one saved change. Returns null when applied, or the error (conflict flagged). */
  async outboxWrite(op: OutboxWrite): Promise<{ error: { message: string; conflict?: boolean } | null; updatedAt?: string | null }> {
    const table = tableName(op.table);
    if (op.kind === "insert") {
      const { error } = await db.from(table).upsert(op.values as never, { onConflict: "id", ignoreDuplicates: true });
      return { error: error ? { message: error.message } : null };
    }
    // Optimistic concurrency: only overwrite if nobody changed the record since this phone last saw it.
    if (op.baseUpdatedAt && VERSIONED.has(op.table)) {
      const cur = await db.from(table).select("updated_at").eq("id", op.id).maybeSingle();
      if (cur.error) return { error: { message: cur.error.message } };
      const { isConflict } = await import("@mrtrady/domain/offline-rules");
      if (isConflict((cur.data as { updated_at?: string } | null)?.updated_at, op.baseUpdatedAt)) return { error: { message: CONFLICT, conflict: true } };
    }
    const r = await db.from(table).update(op.values as never).eq("id", op.id).select("*").maybeSingle();
    return { error: r.error ? { message: r.error.message } : null, updatedAt: (r.data as { updated_at?: string } | null)?.updated_at ?? null };
  },
};

export type { Json };
