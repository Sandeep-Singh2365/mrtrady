// Runs on the API as the signed-in user (row-level security applies). Browser stub: apps/web/src/lib/repos/quoteThread.ts
import { unwrap } from "@mrtrady/domain/results";
import { db } from "../../data-access/request-db";

/** Customer ↔ office conversation on a quote, and saved quote versions. */
export const quoteThreadRepo = {
  list: async (quoteId: string) => unwrap(await db.from("quote_messages").select("id,direction,channel,body,author_name,created_at,read_at").eq("quote_id", quoteId).order("created_at")),
  reply: async (quoteId: string, body: string, authorName: string | null) => unwrap(await db.from("quote_messages").insert({ quote_id: quoteId, direction: "out", channel: "portal", body, author_name: authorName }).select("id").single()),
  markRead: async (quoteId: string) => { await db.from("quote_messages").update({ read_at: new Date().toISOString() }).eq("quote_id", quoteId).eq("direction", "in").is("read_at", null); },
  revisions: async (quoteId: string) => unwrap(await db.from("quote_revisions").select("id,revision,created_at").eq("quote_id", quoteId).order("revision", { ascending: false })),
  revise: async (quoteId: string) => unwrap(await db.rpc("revise_quote", { _quote: quoteId })),
};
