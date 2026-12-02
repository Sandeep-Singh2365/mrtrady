import { toast } from "@/lib/toast";

/** Run a save and always tell the person what happened. Returns true on success. */
export async function save(p: PromiseLike<{ error: { message: string } | null }>, success?: string) {
  const { error } = await p;
  if (error) { toast.error(`Couldn't save: ${error.message}`); return false; }
  if (success) toast.success(success);
  return true;
}
