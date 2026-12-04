// Files (photos, attachments, documents) at /api/storage/*: same access rules as the records they belong to.
import { apiFetch, appOrigin as origin } from "./http";

function storageBucket(bucket: string) {
  const enc = (p: string) => p.split("/").map(encodeURIComponent).join("/");
  return {
    async upload(path: string, file: Blob | ArrayBuffer | File, o?: { contentType?: string; upsert?: boolean; cacheControl?: string }) {
      const headers: Record<string, string> = { "content-type": o?.contentType ?? ((file as Blob).type || "application/octet-stream") };
      if (o?.upsert) headers["x-upsert"] = "true";
      const r = await apiFetch(`/api/storage/object/${bucket}/${enc(path)}`, { method: "POST", headers, body: file as BodyInit });
      const j = await r.json().catch(() => ({}));
      return r.ok ? { data: { path: j.path as string, id: j.Id as string, fullPath: j.Key as string }, error: null } : { data: null, error: { message: j.error ?? "Upload failed", statusCode: String(r.status) } };
    },
    async download(path: string) {
      const r = await apiFetch(`/api/storage/object/authenticated/${bucket}/${enc(path)}`);
      return r.ok ? { data: await r.blob(), error: null } : { data: null, error: { message: "Object not found", statusCode: String(r.status) } };
    },
    async createSignedUrl(path: string, expiresIn: number, o?: { download?: string | boolean }) {
      const r = await apiFetch(`/api/storage/object/sign/${bucket}/${enc(path)}`, { method: "POST", headers: { "content-type": "application/json" }, body: JSON.stringify({ expiresIn }) });
      const j = await r.json().catch(() => ({}));
      if (!r.ok) return { data: null, error: { message: j.error ?? "Object not found" } };
      const dl = o?.download ? `?download=${typeof o.download === "string" ? encodeURIComponent(o.download) : ""}` : "";
      return { data: { signedUrl: origin() + j.signedURL + dl }, error: null };
    },
    async createSignedUrls(paths: string[], expiresIn: number) {
      const out = await Promise.all(paths.map(async (p) => ({ path: p, ...(await this.createSignedUrl(p, expiresIn)) })));
      return { data: out.map((o) => ({ path: o.path, signedUrl: o.data?.signedUrl ?? "", error: o.error?.message ?? null })), error: null };
    },
    async remove(paths: string[]) {
      const r = await apiFetch(`/api/storage/object/${bucket}`, { method: "DELETE", headers: { "content-type": "application/json" }, body: JSON.stringify({ prefixes: paths }) });
      return r.ok ? { data: await r.json(), error: null } : { data: null, error: { message: "Delete failed" } };
    },
    getPublicUrl(path: string) {
      return { data: { publicUrl: `${origin()}/api/storage/object/public/${bucket}/${enc(path)}` } };
    },
  };
}


/** files.from("job-files").upload(path, blob) / .createSignedUrl(path, secs) / .remove([...]) */
export const files = { from: storageBucket };
