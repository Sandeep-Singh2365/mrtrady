import { createFileRoute } from "@tanstack/react-router";

// Runs every few minutes from the scheduler: sends phone/desktop alerts for new notifications,
// then runs automatic accounting sync for connected businesses.
export const Route = createFileRoute("/api/public/cron/dispatch")({
  server: {
    handlers: {
      POST: async ({ request }) => {
        const { authenticateCronRequest } = await import("@/integrations/supabase/cron-auth");
        const denied = await authenticateCronRequest(request);
        if (denied) return denied;
        const { supabaseAdmin: db } = await import("@/integrations/supabase/client.server");
        const { sendPush, pushConfigured, notifyKind } = await import("@/lib/webpush.server");
        let pushed = 0;
        const since = new Date(Date.now() - 30 * 60e3).toISOString();
        const { data: notes } = await db.from("notifications").select("id,org_id,user_id,title,body,link").is("pushed_at", null).gte("created_at", since).limit(200);
        if (notes?.length) {
          if (pushConfigured()) {
            for (const n of notes) {
              let users: string[] = [];
              if (n.user_id) users = [n.user_id];
              else if (n.org_id) users = ((await db.from("organization_members").select("user_id").eq("org_id", n.org_id).eq("active", true).in("role", ["owner", "admin", "office"])).data ?? []).map((m) => m.user_id);
              if (!users.length) continue;
              const kind = notifyKind(n.title);
              const { data: prefs } = await db.from("user_preferences").select("user_id,notify").in("user_id", users);
              const allowed = users.filter((u) => { const p = prefs?.find((x) => x.user_id === u)?.notify as Record<string, { push?: boolean }> | undefined; return p?.[kind]?.push !== false; });
              const { data: subs } = await db.from("push_subscriptions").select("*").in("user_id", allowed);
              for (const s of subs ?? []) {
                const st = await sendPush(s, { title: n.title, body: n.body, link: n.link }).catch(() => 0);
                if (st === 404 || st === 410) await db.from("push_subscriptions").delete().eq("id", s.id);
                else if (st && st < 300) pushed++;
              }
            }
          }
          // Marked only after sending, so a crash part-way retries instead of losing alerts.
          await db.from("notifications").update({ pushed_at: new Date().toISOString() }).in("id", notes.map((n) => n.id));
        }
        // Automatic accounting sync, a few businesses per run.
        let synced = 0;
        const { data: conns } = await db.from("integration_connections").select("org_id,provider,last_sync_at").eq("status", "connected").eq("auto_sync", true).not("token_enc", "is", null).order("last_sync_at", { ascending: true, nullsFirst: true }).limit(3);
        if (conns?.length) {
          const { syncOrg } = await import("@/lib/accounting-sync.server");
          for (const c of conns) {
            if (c.last_sync_at && Date.now() - new Date(c.last_sync_at).getTime() < 55 * 60e3) continue;
            try { synced += (await syncOrg(db, c.org_id, c.provider as "xero" | "myob" | "quickbooks")).synced; } catch (e) { await db.from("integration_connections").update({ last_error: (e as Error).message.slice(0, 300), last_sync_at: new Date().toISOString() }).eq("org_id", c.org_id).eq("provider", c.provider); }
          }
        }
        return Response.json({ pushed, synced });
      },
    },
  },
});
