import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

/** Customer ↔ office conversation on a quote, and saved quote versions. */
export const quoteThreadRepo = {
  list: async (quoteId: string) => unwrap(await supabase.from("quote_messages").select("id,direction,channel,body,author_name,created_at,read_at").eq("quote_id", quoteId).order("created_at")),
  reply: async (quoteId: string, body: string, authorName: string | null) => unwrap(await supabase.from("quote_messages").insert({ quote_id: quoteId, direction: "out", channel: "portal", body, author_name: authorName }).select("id").single()),
  markRead: async (quoteId: string) => { await supabase.from("quote_messages").update({ read_at: new Date().toISOString() }).eq("quote_id", quoteId).eq("direction", "in").is("read_at", null); },
  revisions: async (quoteId: string) => unwrap(await supabase.from("quote_revisions").select("id,revision,created_at").eq("quote_id", quoteId).order("revision", { ascending: false })),
  revise: async (quoteId: string) => unwrap(await supabase.rpc("revise_quote", { _quote: quoteId })),
};
