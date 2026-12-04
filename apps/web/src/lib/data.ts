import { keys } from "@/lib/queryKeys";
import { useQuery } from "@/lib/query";
import { files } from "@/lib/api/files";
import { workspaceRepo } from "@/lib/repos/workspace";
export { unwrap, fetchAll, allRows, JOB_SELECT } from "@mrtrady/domain/results";

// Clients: use clientsRepo / ClientPicker (search one page at a time) — never load the whole list.

export const useStaff = () =>
  useQuery({
    queryKey: [keys.staff],
    queryFn: () => workspaceRepo.staff(),
  });

export const useItems = () =>
  useQuery({
    queryKey: [keys.items],
    queryFn: () => workspaceRepo.items(),
  });

/** Settings row for the active business (row-level rules return only that one). */
export const useSettings = () =>
  useQuery({
    queryKey: [keys.settings],
    queryFn: () => workspaceRepo.settings(),
  });

export async function logActivity(job_id: string, message: string) {
  await workspaceRepo.logActivity(job_id, message);
}

export async function signedUrl(path: string) {
  const { data } = await files.from("job-files").createSignedUrl(path, 3600);
  return data?.signedUrl ?? "";
}

/** Active business record with its subscription and plan. */
export const useOrg = () =>
  useQuery({
    queryKey: [keys.org],
    queryFn: () => workspaceRepo.org(),
  });

/** Put a file path inside the active business's storage folder. */
export async function orgPath(path: string) {
  return workspaceRepo.orgPath(path);
}
