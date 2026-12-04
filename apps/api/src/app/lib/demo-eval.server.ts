// Private demo per evaluator: a small, fresh business each visitor can change freely. Expires after 7 days.
import type { SupabaseClient } from "@supabase/supabase-js";
import type { Database } from "@mrtrady/domain/database.types";

type DB = SupabaseClient<Database>;
const DAY = 86400000;
const iso = (ms: number) => new Date(ms).toISOString();
const ymd = (ms: number) => new Date(ms).toISOString().slice(0, 10);
const at = (days: number, hour: number) => { const d = new Date(Date.now() + days * DAY); d.setUTCHours(hour - 10, 0, 0, 0); return d.getTime(); }; // hour in AEST

function must(r: { data: unknown; error: { message: string } | null }, what: string): { id: string } {
  if (r.error || r.data == null) throw new Error(`${what}: ${r.error?.message ?? "no data"}`);
  return r.data as { id: string };
}

export async function createEvaluatorDemo(db: DB): Promise<{ email: string; orgId: string }> {
  const tag = crypto.randomUUID().slice(0, 8);
  const email = `eval-${tag}@demo.mrtrady.com.au`;
  const pw = crypto.randomUUID() + crypto.randomUUID();
  const created = await db.auth.admin.createUser({ email, password: pw, email_confirm: true, user_metadata: { full_name: "Demo Owner" } });
  const user = created.data.user;
  if (created.error || !user) throw new Error(`user: ${created.error?.message ?? "no user"}`);
  await db.from("profiles").update({ full_name: "Demo Owner", phone: "0400 000 000" }).eq("id", user.id);

  const orgId = crypto.randomUUID();
  must(await db.from("organizations").insert({ id: orgId, name: "Your Demo Trades Co", slug: `eval-${tag}`, trade: "Plumbing", country: "AU", status: "active", comped: true, onboarded: true, created_by: user.id, is_demo: true, demo_expires_at: iso(Date.now() + 7 * DAY) }).select("id").single(), "org");
  must(await db.from("organization_members").insert({ org_id: orgId, user_id: user.id, role: "owner", active: true, support: false }).select("org_id").single(), "member");
  await db.from("subscriptions").insert({ org_id: orgId, plan_id: "business", status: "trialing", trial_ends_at: iso(Date.now() + 7 * DAY) });
  await db.from("business_settings").insert({ org_id: orgId, name: "Your Demo Trades Co", phone: "02 9000 1234", email: `hello-${tag}@demo.mrtrady.com.au`, address: "1 George St, Sydney NSW 2000", abn: "12 345 678 901", tax_rate: 10, bank_name: "Commonwealth Bank", bank_account_name: "Your Demo Trades Co Pty Ltd", bsb: "062-000", account_no: "12345678", legal_name: "Your Demo Trades Co Pty Ltd", website: "https://demo.mrtrady.com.au", payid: `accounts-${tag}@demo.mrtrady.com.au`, show_payment_slip: true, booking_enabled: true, country: "AU" });
  await db.from("profiles").update({ active_org_id: orgId }).eq("id", user.id);

  // Staff (techs without logins: profiles need auth users, so demo uses one owner who is also the tech)
  const clients = [
    { name: "Sarah Mitchell", phone: "0412 345 678", email: "sarah@example.com", address: "14 Ocean St, Bondi NSW 2026", lat: -33.8915, lng: 151.2767 },
    { name: "Ray White Bondi (Agent)", phone: "02 9130 1111", email: "pm@example.com", address: "Shop 2, 1 Hall St, Bondi Beach NSW 2026", lat: -33.8908, lng: 151.2743 },
    { name: "Tom Nguyen (tenant)", phone: "0433 222 111", email: "tom@example.com", address: "3/22 Curlewis St, Bondi Beach NSW 2026", lat: -33.8894, lng: 151.2717 },
    { name: "Harbour Cafe Pty Ltd", phone: "02 9555 2222", email: "accounts@example.com", address: "88 Darling Dr, Sydney NSW 2000", lat: -33.8745, lng: 151.1998 },
    { name: "Priya Sharma", phone: "0400 111 333", email: "priya@example.com", address: "7 Victoria Rd, Parramatta NSW 2150", lat: -33.8136, lng: 151.0034 },
  ];
  const cIds: string[] = [];
  const sIds: string[] = [];
  for (const c of clients) {
    const cl = must(await db.from("clients").insert({ org_id: orgId, name: c.name, phone: c.phone, email: c.email, billing_address: c.address }).select("id").single(), "client");
    const s = must(await db.from("client_sites").insert({ org_id: orgId, client_id: cl.id, label: "Main", address: c.address, lat: c.lat, lng: c.lng }).select("id").single(), "site");
    cIds.push(cl.id); sIds.push(s.id);
  }
  await db.from("clients").update({ billing_client_id: cIds[1]! }).eq("id", cIds[2]!); // tenant billed to agent

  const jobs: { t: string; ci: number; status: Database["public"]["Enums"]["job_status"]; d: number; h: number }[] = [
    { t: "Hot water system not heating", ci: 0, status: "work_order", d: 0, h: 9 },
    { t: "Blocked kitchen drain", ci: 2, status: "work_order", d: 0, h: 11 },
    { t: "Termite inspection (AS 4349.3)", ci: 4, status: "work_order", d: 0, h: 14 },
    { t: "Install new mixer tap", ci: 3, status: "quote", d: 2, h: 10 },
    { t: "Leaking toilet cistern", ci: 0, status: "completed", d: -2, h: 13 },
    { t: "Annual backflow test", ci: 3, status: "invoiced", d: -10, h: 8 },
  ];
  const jIds: string[] = [];
  for (const j of jobs) {
    const start = at(j.d, j.h);
    const r = must(await db.from("jobs").insert({ org_id: orgId, client_id: cIds[j.ci]!, site_id: sIds[j.ci]!, title: j.t, status: j.status, assigned_to: user.id, scheduled_start: iso(start), scheduled_end: iso(start + 2 * 3600000), description: `${j.t}. Demo job — change anything.` }).select("id").single(), "job");
    jIds.push(r.id);
  }
  await db.from("job_notes").insert([
    { org_id: orgId, job_id: jIds[0]!, author_id: user.id, body: "Tempering valve sticking. Recommend replace the valve — quote to follow.", mentions: [] },
    { org_id: orgId, job_id: jIds[4]!, author_id: user.id, body: "Replaced inlet valve and washer. Tested, no leaks.", mentions: [] },
  ]);
  await db.from("chemical_applications").insert({ org_id: orgId, job_id: jIds[2]!, product: "Termidor HE", active_ingredient: "Fipronil 100 g/L", apvma_no: "64619", batch_no: "B2391", dilution: "6 mL/L", rate: "5 L per lineal m", amount_used: "120 L mix", area: "Perimeter 24 lm", target_pest: "Subterranean termites", method: "Trench & rod", created_by: user.id });
  await db.from("weather_snapshots").insert({ org_id: orgId, job_id: jIds[2]!, temp_c: 24, wind_kmh: 9, wind_dir: 120, humidity: 55, rain_mm: 0, captured_by: user.id });
  await db.from("staff_licences").insert([
    { org_id: orgId, user_id: user.id, kind: "Plumbing licence", licence_no: "L123456", state: "NSW", expires_on: ymd(Date.now() + 20 * DAY) },
    { org_id: orgId, user_id: user.id, kind: "Pest management licence", licence_no: "PMT-8890", state: "NSW", expires_on: ymd(Date.now() + 300 * DAY) },
  ]);
  await db.from("medical_cards").insert({ org_id: orgId, user_id: user.id, emergency_name: "Alex Owner", emergency_phone: "0400 999 888", blood_group: "O+", allergies: "None known" });
  await db.from("message_templates").insert({ org_id: orgId, key: "snippet_gate", name: "Gate code needed", body: "Hi {client}, could you text us the gate code for {address} before we arrive? Thanks!", channel: "sms" });
  await db.from("requests").insert({ org_id: orgId, name: "Jess Walker", phone: "0455 666 777", address: "5 Bay St, Coogee NSW 2034", description: "Dripping shower head", preferred_date: ymd(Date.now() + 3 * DAY), preferred_window: "8am – 10am", source: "booking" });
  await seedHistory(db, orgId, user.id, cIds, sIds);
  return { email, orgId };
}

/** 12 months of past work so Reports, dashboards and statements show real numbers (bulk inserts: a few round trips). */
async function seedHistory(db: SupabaseClient<Database>, orgId: string, userId: string, cIds: string[], sIds: string[]) {
  const work = [["Hot water service", 880], ["Blocked drain clear", 320], ["Tap replacement", 240], ["Leak detection", 410], ["Gas fitting", 650], ["Backflow test", 190], ["Toilet repair", 280], ["Bathroom rough-in", 2400]] as const;
  const sources = ["Google", "Referral", "Website", "Repeat customer", "Facebook"];
  const plan: { day: Date; w: (typeof work)[number]; ci: number; k: number; m: number; paid: boolean }[] = [];
  for (let m = 11; m >= 0; m--) {
    const perMonth = 3 + ((m * 7) % 4);
    for (let k = 0; k < perMonth; k++) {
      const day = new Date(); day.setMonth(day.getMonth() - m, 3 + k * 6); day.setHours(9, 0, 0, 0);
      if (day.getTime() > Date.now()) continue;
      plan.push({ day, w: work[(m * 3 + k) % work.length]!, ci: (m + k) % cIds.length, k, m, paid: m > 0 || k < perMonth - 1 });
    }
  }
  const ymdOf = (d: Date) => d.toISOString().slice(0, 10);
  const jobs = (await db.from("jobs").insert(plan.map((x) => ({ org_id: orgId, client_id: cIds[x.ci]!, site_id: sIds[x.ci]!, title: x.w[0], status: "paid" as const, assigned_to: userId, scheduled_start: x.day.toISOString(), scheduled_end: new Date(x.day.getTime() + 2 * 3600000).toISOString(), completed_at: x.day.toISOString(), lead_source: sources[(x.m + x.k) % sources.length]! }))).select("id")).data ?? [];
  if (jobs.length !== plan.length) return;
  await db.from("job_time_entries").insert(plan.map((x, i) => ({ org_id: orgId, job_id: jobs[i]!.id, user_id: userId, started_at: x.day.toISOString(), ended_at: new Date(x.day.getTime() + (1.5 + (x.k % 3)) * 3600000).toISOString(), billed: true })));
  await db.from("expenses").insert(plan.map((x, i) => ({ org_id: orgId, job_id: jobs[i]!.id, description: "Parts", amount: Math.round(x.w[1] * 0.3), spent_on: ymdOf(x.day) })));
  const invs = (await db.from("invoices").insert(plan.map((x, i) => ({ org_id: orgId, client_id: cIds[x.ci]!, job_id: jobs[i]!.id, status: "draft" as const, issue_date: ymdOf(x.day), due_date: ymdOf(new Date(x.day.getTime() + 14 * 86400000)), tax_rate: 10, paid_at: x.paid ? new Date(x.day.getTime() + 5 * 86400000).toISOString() : null }))).select("id")).data ?? [];
  if (invs.length === plan.length) {
    // Lines go on while invoices are drafts (paid invoices are locked), then they're issued.
    await db.from("invoice_lines").insert(plan.map((x, i) => ({ org_id: orgId, invoice_id: invs[i]!.id, description: x.w[0], qty: 1, unit_price: x.w[1], sort: 1 })));
    await db.from("invoices").update({ status: "sent" }).in("id", invs.map((v) => v.id));
    await db.from("invoices").update({ status: "paid" }).in("id", invs.filter((_, i) => plan[i]!.paid).map((v) => v.id));
  }
  await db.from("feedback").insert(plan.flatMap((x, i) => ((x.m + x.k) % 3 === 0 ? [{ org_id: orgId, job_id: jobs[i]!.id, rating: 4 + ((x.m + x.k) % 2), comment: (x.m + x.k) % 2 ? "Great work, on time and tidy." : "Friendly and fixed it fast." }] : [])));
  await db.from("quotes").insert(Array.from({ length: 12 }, (_, m) => ({ org_id: orgId, client_id: cIds[m % cIds.length]!, title: `Quote — ${work[m % work.length]![0]}`, status: m % 4 === 0 ? ("declined" as const) : ("accepted" as const), issue_date: ymdOf(new Date(Date.now() - m * 30 * 86400000)), tax_rate: 10 })));
}
