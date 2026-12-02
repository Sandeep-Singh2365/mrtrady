import { mkdir, readFile, rm, writeFile } from "node:fs/promises";
import { dirname, join, resolve } from "node:path";
import { DeleteObjectCommand, GetObjectCommand, PutObjectCommand, S3Client } from "@aws-sdk/client-s3";
import { config } from "../config";
import { withClaims, type Claims } from "../common/db";
import { signPayload, verifyPayload } from "../common/jwt";

/**
 * File storage with the SAME access rules as before: every operation first runs against storage.objects
 * as the caller's role, so the original RLS policies (storage_path_allowed, branding office-only, ...) decide.
 * Bytes live on local disk (dev) or any S3-compatible store (Cloudflare R2 / AWS S3) in staging/live.
 */
const s3 = config.storage.driver === "s3"
  ? new S3Client({
      region: config.storage.s3Region,
      endpoint: config.storage.s3Endpoint,
      credentials: config.storage.s3AccessKeyId ? { accessKeyId: config.storage.s3AccessKeyId, secretAccessKey: config.storage.s3SecretAccessKey! } : undefined,
      forcePathStyle: true,
    })
  : null;
const localRoot = resolve(process.cwd(), config.storage.localDir);
const keyOf = (bucket: string, path: string) => `${bucket}/${path.replace(/^\/+/, "")}`;
const safe = (p: string) => { if (p.includes("..")) throw new StorageError("Invalid path", 400); return p; };

export class StorageError extends Error { constructor(msg: string, public status = 400) { super(msg); } }

async function putBytes(key: string, body: Buffer, contentType: string) {
  if (s3) await s3.send(new PutObjectCommand({ Bucket: config.storage.s3Bucket, Key: key, Body: body, ContentType: contentType }));
  else { const f = join(localRoot, key); await mkdir(dirname(f), { recursive: true }); await writeFile(f, body); }
}
async function getBytes(key: string): Promise<Buffer> {
  if (s3) {
    const r = await s3.send(new GetObjectCommand({ Bucket: config.storage.s3Bucket, Key: key }));
    return Buffer.from(await r.Body!.transformToByteArray());
  }
  return readFile(join(localRoot, key));
}
async function delBytes(key: string) {
  if (s3) await s3.send(new DeleteObjectCommand({ Bucket: config.storage.s3Bucket, Key: key }));
  else await rm(join(localRoot, key), { force: true });
}

export const storage = {
  async upload(claims: Claims, bucket: string, path: string, body: Buffer, contentType = "application/octet-stream", upsert = false) {
    safe(path);
    await withClaims(claims, async (c) => {
      const meta = JSON.stringify({ size: body.length, mimetype: contentType });
      try {
        if (upsert) {
          await c.query(
            `insert into storage.objects (bucket_id, name, owner, metadata) values ($1,$2,$3,$4)
             on conflict (bucket_id, name) do update set metadata = excluded.metadata, updated_at = now()`,
            [bucket, path, claims.sub ?? null, meta],
          );
        } else {
          await c.query(`insert into storage.objects (bucket_id, name, owner, metadata) values ($1,$2,$3,$4)`, [bucket, path, claims.sub ?? null, meta]);
        }
      } catch (e: any) {
        if (e.code === "23505") throw new StorageError("The resource already exists", 409);
        if (e.code === "42501") throw new StorageError("new row violates row-level security policy", 403);
        throw e;
      }
      await putBytes(keyOf(bucket, path), body, contentType);   // inside the tx: no row without bytes
    });
    return { path, fullPath: keyOf(bucket, path), id: path };
  },

  async canRead(claims: Claims, bucket: string, path: string) {
    return withClaims(claims, async (c) => (await c.query(`select 1 from storage.objects where bucket_id=$1 and name=$2`, [bucket, path])).rowCount! > 0);
  },

  async download(claims: Claims, bucket: string, path: string) {
    if (!(await this.canRead(claims, bucket, path)) && !(await isPublic(bucket))) throw new StorageError("Object not found", 404);
    return getBytes(keyOf(bucket, safe(path)));
  },

  async remove(claims: Claims, bucket: string, paths: string[]) {
    const removed: string[] = [];
    await withClaims(claims, async (c) => {
      const r = await c.query(`delete from storage.objects where bucket_id=$1 and name = any($2) returning name`, [bucket, paths]);
      for (const row of r.rows) { await delBytes(keyOf(bucket, row.name)); removed.push(row.name); }
    });
    return removed.map((name) => ({ name }));
  },

  async signedUrl(claims: Claims, bucket: string, path: string, expiresIn: number) {
    if (!(await this.canRead(claims, bucket, path))) throw new StorageError("Object not found", 404);
    const t = await signPayload({ b: bucket, p: path }, Math.max(60, Math.min(expiresIn, 7 * 24 * 3600)));
    return `/api/storage/signed/${t}`;
  },

  async readSigned(token: string) {
    const p = await verifyPayload<{ b: string; p: string }>(token);
    if (!p) throw new StorageError("Link expired", 403);
    return { bucket: p.b, path: p.p, bytes: await getBytes(keyOf(p.b, p.p)) };
  },

  async readPublic(bucket: string, path: string) {
    if (!(await isPublic(bucket))) throw new StorageError("Object not found", 404);
    return getBytes(keyOf(bucket, safe(path)));
  },
};

async function isPublic(bucket: string) {
  return withClaims({ role: "service_role" }, async (c) => !!(await c.query(`select public from storage.buckets where id=$1`, [bucket])).rows[0]?.public);
}

export function guessType(path: string) {
  const ext = path.split(".").pop()?.toLowerCase() ?? "";
  return ({ jpg: "image/jpeg", jpeg: "image/jpeg", png: "image/png", webp: "image/webp", gif: "image/gif", svg: "image/svg+xml", pdf: "application/pdf",
    webm: "audio/webm", mp4: "video/mp4", ogg: "audio/ogg", m4a: "audio/mp4", txt: "text/plain", csv: "text/csv", json: "application/json" } as Record<string, string>)[ext] ?? "application/octet-stream";
}
