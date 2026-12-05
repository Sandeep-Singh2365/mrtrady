import { Controller, Delete, Get, HttpCode, Param, Post, Query, Req, Res } from "@nestjs/common";
import type { Request, Response } from "express";
import { claimsFrom } from "../common/request-context";
import type { Claims } from "../common/db";
import { StorageError, guessType, storage } from "./storage.service";

const anon: Claims = { role: "anon" };
const pathOf = (p: string | string[]) => (Array.isArray(p) ? p.join("/") : p);

async function caller(req: Request): Promise<Claims> {
  const { claims, mfaPending } = await claimsFrom(req);
  if (mfaPending) throw new StorageError("Enter your two-step code to continue", 403);
  return claims ?? anon;
}
function fail(res: Response, e: unknown) {
  if (e instanceof StorageError) return res.status(e.status).json({ error: e.message, statusCode: String(e.status) });
  console.error(e);
  return res.status(500).json({ error: "Storage error" });
}

/**
 * Files are served from the app's own origin, so a file that a browser would run as a page must not get scripts:
 * SVG can carry <script>. Everything else is served as data (unknown types download as octet-stream; nosniff is set
 * for every API response in main.ts). Images still display in <img> tags: this policy only applies when the file is
 * opened as a page.
 */
export function setFileType(res: Response, path: string) {
  const type = guessType(path);
  res.setHeader("content-type", type);
  if (type === "image/svg+xml") res.setHeader("content-security-policy", "default-src 'none'; style-src 'unsafe-inline'; img-src data:; sandbox");
}

/** Files: upload / download / signed URL / remove / public URL, with the same access rules as their records. */
@Controller("api/storage")
export class StorageController {
  // Declared before the generic upload route so /object/sign/... is not treated as an upload.
  @Post("object/sign/:bucket/*path")
  @HttpCode(200)
  async sign(@Req() req: Request, @Res() res: Response, @Param("bucket") bucket: string, @Param("path") path: string | string[]) {
    try {
      const body = req.body && Buffer.isBuffer(req.body) && req.body.length ? JSON.parse(req.body.toString()) : {};
      const url = await storage.signedUrl(await caller(req), bucket, pathOf(path), Number(body.expiresIn ?? 3600));
      return res.json({ signedURL: url });
    } catch (e) { return fail(res, e); }
  }

  @Post("object/:bucket/*path")
  @HttpCode(200)
  async upload(@Req() req: Request, @Res() res: Response, @Param("bucket") bucket: string, @Param("path") path: string | string[]) {
    try {
      const p = pathOf(path);
      const body = Buffer.isBuffer(req.body) ? req.body : Buffer.alloc(0);
      const type = (req.headers["content-type"] as string) || guessType(p);
      const r = await storage.upload(await caller(req), bucket, p, body, type, req.headers["x-upsert"] === "true");
      return res.json({ Key: r.fullPath, Id: r.id, path: r.path });
    } catch (e) { return fail(res, e); }
  }

  @Get("object/authenticated/:bucket/*path")
  async download(@Req() req: Request, @Res() res: Response, @Param("bucket") bucket: string, @Param("path") path: string | string[]) {
    try {
      const p = pathOf(path);
      const bytes = await storage.download(await caller(req), bucket, p);
      setFileType(res, p);
      res.setHeader("cache-control", "private, max-age=60");
      return res.send(bytes);
    } catch (e) { return fail(res, e); }
  }

  @Get("object/public/:bucket/*path")
  async publicFile(@Res() res: Response, @Param("bucket") bucket: string, @Param("path") path: string | string[]) {
    try {
      const p = pathOf(path);
      setFileType(res, p);
      res.setHeader("cache-control", "public, max-age=3600");
      return res.send(await storage.readPublic(bucket, p));
    } catch (e) { return fail(res, e); }
  }

  @Delete("object/:bucket")
  async remove(@Req() req: Request, @Res() res: Response, @Param("bucket") bucket: string) {
    try {
      const body = Buffer.isBuffer(req.body) && req.body.length ? JSON.parse(req.body.toString()) : {};
      return res.json(await storage.remove(await caller(req), bucket, body.prefixes ?? []));
    } catch (e) { return fail(res, e); }
  }

  @Get("signed/:token")
  async signed(@Res() res: Response, @Param("token") token: string, @Query("download") download?: string) {
    try {
      const r = await storage.readSigned(token);
      setFileType(res, r.path);
      res.setHeader("cache-control", "private, max-age=300");
      if (download != null) res.setHeader("content-disposition", `attachment; filename="${(download || r.path.split("/").pop() || "file").replace(/"/g, "")}"`);
      return res.send(r.bytes);
    } catch (e) { return fail(res, e); }
  }
}
