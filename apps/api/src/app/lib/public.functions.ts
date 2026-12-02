import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";

const token = z.string().regex(/^[a-f0-9]{32}$/);

async function admin() {
  const { supabaseAdmin } = await import("@/integrations/supabase/client.server");
  return supabaseAdmin;
}

async function settings(db: Awaited<ReturnType<typeof admin>>, orgId: string) {
  const { data } = await db.from("business_settings").select("name,phone,email,address,quote_prefix,invoice_prefix,terms,logo_url,brand_color,letterhead,doc_footer,payment_details,show_payment_slip,doc_show,abn,payid,bpay_biller,legal_name,website,gst_registered,bank_name,bank_account_name,bsb,account_no,country,payment_terms_days").eq("org_id", orgId).single();
  return data;
}

export const getPublicQuote = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: q } = await db
      .from("quotes")
      .select("id,org_id,quote_no,title,status,issue_date,valid_until,tax_rate,notes,discount,revision,accepted_name,responded_at,clients(name,billing_address,email),quote_lines(id,description,qty,unit_price,sort,option_name,optional,selected),deposit_pct,deposit_paid,chosen_option")
      .eq("share_token", data.token)
      .maybeSingle();
    if (!q) return null;
    await db.from("quotes").update({ viewed_at: new Date().toISOString() }).eq("share_token", data.token).is("viewed_at", null);
    const { data: messages } = await db.from("quote_messages").select("id,direction,body,author_name,created_at").eq("quote_id", q.id).neq("channel", "note").order("created_at");
    return { quote: q, business: await settings(db, q.org_id), messages: messages ?? [] };
  });

/** Accepted online: the job gets the chosen services, discount and notes (mirrors SQL accept_quote). */
async function copyQuoteToJob(db: Awaited<ReturnType<typeof admin>>, quoteId: string, jobId: string, option: string | null) {
  const { count } = await db.from("job_materials").select("id", { count: "exact", head: true }).eq("job_id", jobId);
  const { data: q } = await db.from("quotes").select("org_id,notes,discount").eq("id", quoteId).single();
  if (q) await db.from("jobs").update({ customer_notes: q.notes, ...(Number(q.discount) > 0 ? { discount_type: "amount", discount_value: Number(q.discount) } : {}) }).eq("id", jobId).is("customer_notes", null);
  if (count) return;
  const { data: lines } = await db.from("quote_lines").select("description,qty,unit_price,item_id,option_name,optional,selected,sort").eq("quote_id", quoteId).order("sort");
  const keep = (lines ?? []).filter((l) => (!l.option_name || !option || l.option_name === option) && (!l.optional || l.selected));
  if (keep.length && q) await db.from("job_materials").insert(keep.map((l) => ({ org_id: q.org_id, job_id: jobId, description: l.description, qty: l.qty, unit_price: l.unit_price, item_id: l.item_id, cost_price: 0 })));
}

/** Customer asks a question about their quote (shown to the office in the quote's thread). */
export const askQuoteQuestion = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; name: string; body: string }) => z.object({ token, name: z.string().trim().min(1).max(120), body: z.string().trim().min(2).max(2000) }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: q } = await db.from("quotes").select("id,org_id,quote_no,job_id").eq("share_token", data.token).maybeSingle();
    if (!q) throw new Error("Quote not found");
    const since = new Date(Date.now() - 86400000).toISOString();
    const { count } = await db.from("quote_messages").select("id", { count: "exact", head: true }).eq("quote_id", q.id).eq("direction", "in").gte("created_at", since);
    if ((count ?? 0) >= 20) throw new Error("Too many messages today — please call us instead");
    await db.from("quote_messages").insert({ org_id: q.org_id, quote_id: q.id, direction: "in", channel: "portal", body: data.body, author_name: data.name });
    await db.from("notifications").insert({ org_id: q.org_id, user_id: null, title: `Question on quote ${q.quote_no}`, body: `${data.name}: ${data.body.slice(0, 140)}`, link: `/quotes/${q.id}` });
    if (q.job_id) await db.from("activity_log").insert({ org_id: q.org_id, job_id: q.job_id, user_id: null, message: `Customer asked about the quote: ${data.body.slice(0, 120)}` });
    return { ok: true };
  });

export const respondToQuote = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; accept: boolean; name: string; signature?: string | undefined; reason?: string | undefined; option?: string | undefined; addons?: string[] | undefined }) =>
    z.object({ token, accept: z.boolean(), name: z.string().trim().min(1).max(120), signature: z.string().max(400000).optional(), reason: z.string().max(1000).optional(), option: z.string().max(120).optional(), addons: z.array(z.string().uuid()).max(100).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: q } = await db.from("quotes").select("id,status,client_id,job_id,title,quote_no").eq("share_token", data.token).maybeSingle();
    if (!q) throw new Error("Quote not found");
    if (q.status === "accepted" || q.status === "declined") return { ok: true, status: q.status };
    if (!data.accept) {
      await db.from("quotes").update({ status: "declined", accepted_name: data.name, decline_reason: data.reason ?? null, responded_at: new Date().toISOString() }).eq("id", q.id);
      if (q.job_id) await db.from("activity_log").insert({ job_id: q.job_id, user_id: null, message: `Quote declined online by ${data.name}` });
      return { ok: true, status: "declined" };
    }
    const { data: ql } = await db.from("quote_lines").select("id,optional").eq("quote_id", q.id);
    for (const l of ql ?? []) if (l.optional) await db.from("quote_lines").update({ selected: (data.addons ?? []).includes(l.id) }).eq("id", l.id);
    if (data.option) await db.from("quotes").update({ chosen_option: data.option }).eq("id", q.id);
    let jobId = q.job_id;
    if (!jobId) {
      const site = q.client_id ? (await db.from("client_sites").select("id").eq("client_id", q.client_id).limit(1)).data?.[0] : null;
      const r = await db.from("jobs").insert({ client_id: q.client_id, site_id: site?.id ?? null, title: q.title, status: "work_order", created_by: null }).select("id").single();
      if (r.error) throw new Error("Could not create job");
      jobId = r.data.id;
    } else {
      await db.from("jobs").update({ status: "work_order" }).eq("id", jobId);
    }
    await copyQuoteToJob(db, q.id, jobId!, data.option ?? null);
    await db.from("quotes").update({ status: "accepted", job_id: jobId, accepted_name: data.name, accepted_signature: data.signature ?? null, responded_at: new Date().toISOString() }).eq("id", q.id);
    await db.from("activity_log").insert({ job_id: jobId, user_id: null, message: `Quote accepted and signed online by ${data.name}` });
    return { ok: true, status: "accepted" };
  });

export const getPortal = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: c } = await db.from("clients").select("id,name,org_id,phone,email,contact_name,billing_address,preferred_contact,marketing_opt_out").eq("portal_token", data.token).maybeSingle();
    if (!c) return null;
    const [quotes, invoices, jobs] = await Promise.all([
      db.from("quotes").select("id,org_id,quote_no,title,status,issue_date,tax_rate,share_token,quote_lines(qty,unit_price)").eq("client_id", c.id).neq("status", "draft").order("issue_date", { ascending: false }),
      db.from("invoices").select("id,invoice_no,status,issue_date,due_date,tax_rate,discount,notes,invoice_lines(description,qty,unit_price,sort),payments(amount),credit_notes(amount)").eq("client_id", c.id).neq("status", "draft").neq("status", "void").order("issue_date", { ascending: false }),
      db.from("jobs").select("id,job_no,title,status,created_at,scheduled_start,completed_at,on_my_way_at,track_token,feedback_token").eq("client_id", c.id).neq("status", "cancelled").order("scheduled_start", { ascending: false }),
    ]);
    return { client: { name: c.name, phone: c.phone ?? "", email: c.email ?? "", preferred_contact: c.preferred_contact ?? "", marketing_opt_out: !!c.marketing_opt_out }, quotes: quotes.data ?? [], invoices: invoices.data ?? [], jobs: jobs.data ?? [], business: await settings(db, c.org_id) };
  });

export const getFeedbackJob = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: j } = await db.from("jobs").select("id,org_id,job_no,title,feedback(rating)").eq("feedback_token", data.token).maybeSingle();
    if (!j) return null;
    const fb = j.feedback as unknown as { rating: number } | { rating: number }[] | null;
    const done = Array.isArray(fb) ? fb.length > 0 : !!fb;
    return { job_no: j.job_no, title: j.title, done, business: await settings(db, j.org_id) };
  });

export const submitFeedback = createServerFn({ method: "POST" })
  .inputValidator((d: { token: string; rating: number; comment?: string }) =>
    z.object({ token, rating: z.number().int().min(1).max(5), comment: z.string().max(2000).optional() }).parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: j } = await db.from("jobs").select("id").eq("feedback_token", data.token).maybeSingle();
    if (!j) throw new Error("Not found");
    await db.from("feedback").upsert({ job_id: j.id, rating: data.rating, comment: data.comment ?? null }, { onConflict: "job_id" });
    return { ok: true };
  });

// ---------- Online booking ----------
const slug = z.string().trim().min(1).max(80).regex(/^[a-z0-9-]+$/);

/** Find the business a public booking page belongs to (slug from ?b=, else the original business). */
async function orgBySlug(db: Awaited<ReturnType<typeof admin>>, b?: string) {
  const { data } = await db.from("organizations").select("id,status").eq("slug", b || "default").maybeSingle();
  return data && data.status === "active" ? data.id : null;
}

export const getBookingPage = createServerFn({ method: "GET" })
  .inputValidator((d: { b?: string | undefined }) => z.object({ b: slug.optional() }).parse(d ?? {}))
  .handler(async ({ data: input }) => {
    const db = await admin();
    const org = await orgBySlug(db, input.b);
    if (!org) return null;
    const { data } = await db.from("business_settings").select("name,phone,email,address,booking_enabled,booking_windows,booking_capacity,default_deposit_pct,tax_rate").eq("org_id", org).single();
    if (!data) return null;
    const { data: services } = await db.from("items").select("id,name,description,unit_price,duration_minutes,category").eq("org_id", org).eq("active", true).eq("bookable", true).order("category").order("name").limit(60);
    const from = new Date().toISOString().slice(0, 10);
    const to = new Date(Date.now() + 21 * 86400000).toISOString().slice(0, 10);
    const { data: counts } = await db.rpc("booking_window_counts", { _org: org, _from: from, _to: to });
    return { ...data, services: services ?? [], counts: (counts ?? []).map((c) => ({ day: c.day, win: c.win, n: c.n })) };
  });

export const submitBooking = createServerFn({ method: "POST" })
  .inputValidator((d: { b?: string; name: string; email?: string; phone?: string; address?: string; description: string; preferred_time?: string; preferred_date?: string; preferred_window?: string; service_ids?: string[] }) =>
    z.object({
      service_ids: z.array(z.string().regex(/^[0-9a-f-]{36}$/i)).max(20).optional(),
      b: slug.optional(),
      name: z.string().trim().min(1).max(120),
      email: z.string().trim().email().max(200).optional().or(z.literal("")),
      phone: z.string().trim().max(40).optional(),
      address: z.string().trim().max(300).optional(),
      description: z.string().trim().min(3).max(3000),
      preferred_time: z.string().max(40).optional(),
      preferred_date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
      preferred_window: z.string().max(60).optional(),
    }).refine((x) => !!(x.email || x.phone), "Email or phone required").parse(d),
  )
  .handler(async ({ data }) => {
    const db = await admin();
    const org = await orgBySlug(db, data.b);
    if (!org) throw new Error("Business not found");
    const { data: s } = await db.from("business_settings").select("booking_enabled,booking_windows").eq("org_id", org).single();
    if (!s?.booking_enabled) throw new Error("Online booking is closed");
    const pt = data.preferred_time ? new Date(data.preferred_time) : null;
    const wins = (Array.isArray(s.booking_windows) ? s.booking_windows : []) as { label?: string }[];
    if (data.preferred_window && !wins.some((w) => w.label === data.preferred_window)) throw new Error("Please pick one of the listed arrival windows");
    if (data.preferred_date) {
      const d = new Date(`${data.preferred_date}T12:00:00Z`).getTime();
      if (d < Date.now() - 86400000 || d > Date.now() + 31 * 86400000) throw new Error("Please pick a date in the next few weeks");
    }
    let description = data.description;
    let serviceIds: string[] = [];
    if (data.service_ids?.length) {
      const { data: svc } = await db.from("items").select("id,name,unit_price").eq("org_id", org).eq("bookable", true).eq("active", true).in("id", data.service_ids);
      if (svc?.length) {
        serviceIds = svc.map((x) => x.id);
        const sub = svc.reduce((t, x) => t + Number(x.unit_price || 0), 0);
        description = `Services requested: ${svc.map((x) => `${x.name} ($${Number(x.unit_price).toFixed(2)})`).join(", ")} — est. $${sub.toFixed(2)} ex GST\n\n${description}`.slice(0, 3000);
      }
    }
    const { data: rid, error } = await db.rpc("book_request", {
      _org: org, _name: data.name, _email: data.email ?? "", _phone: data.phone ?? "", _address: data.address ?? "",
      _description: description, _date: (data.preferred_date ?? null) as string, _window: (data.preferred_window ?? null) as string,
      _start: (pt && !isNaN(pt.getTime()) ? pt.toISOString() : null) as string,
    });
    if (error) throw new Error(error.message.includes("just been taken") ? "That arrival window has just been taken — please pick another" : "Could not save request");
    // Keep the chosen services as real items so "Convert to job/quote" creates priced lines.
    if (rid && serviceIds.length) await db.from("requests").update({ services: serviceIds }).eq("id", rid);
    return { ok: true };
  });

// ---------- Live tracking ----------
export const getTracking = createServerFn({ method: "GET" })
  .inputValidator((d: { token: string }) => z.object({ token }).parse(d))
  .handler(async ({ data }) => {
    const db = await admin();
    const { data: j } = await db.from("jobs").select("id,org_id,job_no,title,status,on_my_way_at,eta_minutes,scheduled_start,assigned_to,profiles!jobs_assigned_to_fkey(full_name),client_sites(lat,lng)").eq("track_token", data.token).maybeSingle();
    if (!j) return null;
    let loc: { lat: number; lng: number; recorded_at: string } | null = null;
    if (j.assigned_to && j.on_my_way_at && j.status !== "completed") {
      const { data: l } = await db.from("staff_locations").select("lat,lng,recorded_at").eq("user_id", j.assigned_to).gte("recorded_at", j.on_my_way_at).order("recorded_at", { ascending: false }).limit(1);
      loc = l?.[0] ?? null;
      // Tracking ends once the technician checks in on site.
      const { data: arrived } = await db.from("job_time_entries").select("id").eq("job_id", j.id).gte("started_at", j.on_my_way_at).limit(1);
      if (arrived?.length) loc = null;
    }
    return { job_no: j.job_no, title: j.title, status: j.status, on_my_way_at: j.on_my_way_at, eta_minutes: j.eta_minutes, scheduled_start: j.scheduled_start, tech: j.profiles?.full_name ?? null, loc, site: j.client_sites && j.client_sites.lat != null && j.client_sites.lng != null ? { lat: j.client_sites.lat, lng: j.client_sites.lng } : null, business: await settings(db, j.org_id) };
  });
