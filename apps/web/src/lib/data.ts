import { keys } from "@/lib/queryKeys";
import { useQuery } from "@tanstack/react-query";
import { supabase } from "@/integrations/supabase/client";

export function unwrap<R extends { data: unknown; error: { message: string } | null }>(
  r: R,
): NonNullable<R["data"]> {
  if (r.error) throw new Error(r.error.message);
  return r.data as NonNullable<R["data"]>;
}

/** The server returns at most 1000 rows per request; fetch page by page so long lists are complete. */
export async function fetchAll<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>, max = 20000): Promise<T[]> {
  const out: T[] = [];
  for (let from = 0; from < max; from += 1000) {
    const r = await page(from, from + 999);
    if (r.error) throw new Error(r.error.message);
    out.push(...(r.data ?? []));
    if (!r.data || r.data.length < 1000) break;
  }
  return out;
}

// Clients: use clientsRepo / ClientPicker (search one page at a time) — never load the whole list.

export const useStaff = () =>
  useQuery({
    queryKey: [keys.staff],
    queryFn: async () => {
      const org = (await supabase.rpc("current_org_id")).data;
      const members = (await supabase.from("organization_members").select("user_id, role, support, custom_role_id, work_mode").eq("org_id", org ?? "").eq("active", true)).data ?? [];
      const ids = members.filter((m) => !m.support).map((m) => m.user_id);
      if (!ids.length) return [];
      const profiles = unwrap(await supabase.from("profiles").select("*").in("id", ids).order("full_name"));
      return profiles.map((p) => ({
        ...p,
        roles: members.filter((r) => r.user_id === p.id).map((r) => r.role as string),
        custom_role_id: (members.find((r) => r.user_id === p.id)?.custom_role_id ?? null) as string | null,
        work_mode: (members.find((r) => r.user_id === p.id)?.work_mode ?? null) as string | null,
      }));
    },
  });

export const useItems = () =>
  useQuery({
    queryKey: [keys.items],
    queryFn: async () => unwrap(await supabase.from("items").select("*").order("name")),
  });

/** Settings row for the active business (row-level rules return only that one). */
export const useSettings = () =>
  useQuery({
    queryKey: [keys.settings],
    queryFn: async () =>
      unwrap(await supabase.from("business_settings").select("*").limit(1).single()),
  });

export const JOB_SELECT =
  "*, clients(id,name,phone,email), client_sites(id,label,address), profiles!jobs_assigned_to_fkey(id,full_name,color)";

export async function logActivity(job_id: string, message: string) {
  await supabase.from("activity_log").insert({ job_id, message });
}

export async function signedUrl(path: string) {
  const { data } = await supabase.storage.from("job-files").createSignedUrl(path, 3600);
  return data?.signedUrl ?? "";
}

/** Active business record with its subscription and plan. */
export const useOrg = () =>
  useQuery({
    queryKey: [keys.org],
    queryFn: async () => {
      const id = (await supabase.rpc("current_org_id")).data;
      if (!id) return null;
      const [{ data: org }, { data: sub }, { data: plans }, { data: seats }] = await Promise.all([
        supabase.from("organizations").select("*").eq("id", id).single(),
        supabase.from("subscriptions").select("*").eq("org_id", id).maybeSingle(),
        supabase.from("plans").select("*").order("sort"),
        supabase.rpc("seat_count", { _org: id }),
      ]);
      return { org, sub, plans: plans ?? [], seats: seats ?? 0 };
    },
  });

/** Put a file path inside the active business's storage folder. */
export async function orgPath(path: string) {
  const { orgFilePath } = await import("@mrtrady/domain/saas");
  const org = (await supabase.rpc("current_org_id")).data;
  if (!org) throw new Error("No active business");
  return orgFilePath(org, path);
}

/** Same as fetchAll but keeps the { data, error } shape, for use inside existing Promise.all blocks. */
export async function allRows<T>(page: (from: number, to: number) => PromiseLike<{ data: T[] | null; error: { message: string } | null }>) {
  try {
    return { data: await fetchAll(page), error: null };
  } catch (e) {
    return { data: null, error: { message: (e as Error).message } };
  }
}
