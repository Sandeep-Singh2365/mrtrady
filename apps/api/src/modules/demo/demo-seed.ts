/* eslint-disable @typescript-eslint/no-explicit-any */
// Builds the demo businesses: 18 months of history + 6 months of bookings, every role, every page.
// Runs with the service-role client (from the platform "Reset demo data" button or a one-off script).
// Deterministic: same random seed every time, so the demo looks the same after each reset.
import type { RestClient } from "../../data-access/rest-client";

// Demo accounts get an unguessable random password that is never stored or returned.
// Owners sign in to them via password reset if ever needed.
function randomPassword(): string {
  const b = new Uint8Array(32);
  crypto.getRandomValues(b);
  return Array.from(b, (x) => x.toString(16).padStart(2, "0")).join("") + "Aa1!";
}
export const DEMO_DOMAIN = "demo.mrtrady.com.au";

// Seeding writes many tables generically (table names in loops), so the client is untyped here as in the original.
// eslint-disable-next-line @typescript-eslint/no-explicit-any
type DB = any;
type Row = any;

// ---------- deterministic helpers ----------
let seed = 20261022;
const rnd = () => ((seed = (seed * 1664525 + 1013904223) % 4294967296) / 4294967296);
const int = (a: number, b: number) => Math.floor(rnd() * (b - a + 1)) + a;
const pick = <T,>(a: readonly T[]): T => a[Math.floor(rnd() * a.length)]!;
const chance = (p: number) => rnd() < p;
const uuid = () => "xxxxxxxx-xxxx-4xxx-8xxx-xxxxxxxxxxxx".replace(/x/g, () => int(0, 15).toString(16));
const DAY = 864e5;
const iso = (d: Date) => d.toISOString();
const ymd = (d: Date) => d.toISOString().slice(0, 10);
const addD = (d: Date, n: number) => new Date(d.getTime() + n * DAY);
const at = (d: Date, h: number, m = 0) => { const x = new Date(d); x.setUTCHours(h - 10, m, 0, 0); return x; }; // AEST
const token = () => uuid().replace(/-/g, "");

const FIRST = ["Jack", "Olivia", "Noah", "Charlotte", "William", "Amelia", "Leo", "Isla", "Oliver", "Mia", "Henry", "Ava", "Lucas", "Grace", "Thomas", "Chloe", "James", "Zoe", "Liam", "Ella", "Ethan", "Ruby", "Mason", "Sophie", "Harrison", "Matilda", "Cooper", "Harper", "Archie", "Evie", "Hudson", "Willow", "Riley", "Sienna", "Lachlan", "Ivy", "Angus", "Priya", "Raj", "Mei", "Tane", "Aroha", "Nikolai", "Fatima"];
const LAST = ["Smith", "Jones", "Williams", "Brown", "Wilson", "Taylor", "Nguyen", "Johnson", "Martin", "White", "Anderson", "Walker", "Thompson", "Thomas", "Lee", "Ryan", "Kelly", "King", "Harris", "Robinson", "Clarke", "Mitchell", "Campbell", "Patel", "Singh", "Chen", "O'Brien", "Murphy", "Papadopoulos", "Rossi", "Ngata", "Fraser"];
const STREETS = ["Smith St", "George St", "High St", "Church St", "Station Rd", "Park Ave", "Victoria Rd", "Queen St", "King St", "Bay Rd", "Ocean Pde", "Hill St", "Railway Pde", "Main Rd", "Elizabeth St", "Wattle Ave", "Banksia Cres", "Gum Tree Ln", "Jacaranda Dr", "Bottlebrush Way"];
const COMPANY = ["Property Group", "Strata Management", "Real Estate", "Childcare Centre", "Medical Centre", "Cafe", "Bakery", "Dental", "Motors", "Hardware", "Pub & Bistro", "Gym", "Body Corporate", "Schools Trust", "Aged Care", "Storage", "Logistics", "Café & Roastery"];
const LEAD = ["Google", "Referral", "Repeat client", "Facebook", "hipages", "Website booking", "Signage", "Builder"];

type City = { state: string; post: number; lat: number; lng: number; suburbs: string[]; phone: string };
const CITIES = {
  syd: { state: "NSW", post: 2000, lat: -33.87, lng: 151.21, phone: "02", suburbs: ["Parramatta", "Ryde", "Chatswood", "Marrickville", "Bondi", "Penrith", "Hornsby", "Cronulla", "Blacktown", "Manly", "Castle Hill", "Liverpool"] },
  mel: { state: "VIC", post: 3000, lat: -37.81, lng: 144.96, phone: "03", suburbs: ["Richmond", "Brunswick", "Footscray", "St Kilda", "Box Hill", "Frankston", "Dandenong", "Coburg", "Hawthorn", "Werribee", "Ringwood", "Preston"] },
  bne: { state: "QLD", post: 4000, lat: -27.47, lng: 153.03, phone: "07", suburbs: ["Fortitude Valley", "Chermside", "Indooroopilly", "Carindale", "Logan", "Ipswich", "Redcliffe", "Toowong", "Sunnybank", "North Lakes", "Springfield", "Wynnum"] },
  gc: { state: "QLD", post: 4217, lat: -28.0, lng: 153.43, phone: "07", suburbs: ["Southport", "Burleigh Heads", "Robina", "Coolangatta", "Nerang", "Helensvale"] },
} satisfies Record<string, City>;
const person = () => `${pick(FIRST)} ${pick(LAST)}`;
const mobile = () => `04${int(10, 99)} ${int(100, 999)} ${int(100, 999)}`;
const addr = (c: City) => { const s = pick(c.suburbs); return { text: `${int(1, 240)} ${pick(STREETS)}, ${s} ${c.state} ${c.post + int(1, 199)}`, lat: c.lat + (rnd() - 0.5) * 0.35, lng: c.lng + (rnd() - 0.5) * 0.45 }; };

// ---------- trade catalogues ----------
type Work = { title: string; desc: string; hours: [number, number]; mats: [string, number, number][]; season?: "summer" | "winter"; cat: string };
const PLUMB: Work[] = [
  { title: "Blocked drain", desc: "Kitchen sink draining slowly, gurgling noises.", hours: [1, 2], mats: [["Drain cleaning (jetter)", 1, 180]], cat: "Drainage" },
  { title: "Hot water system replacement", desc: "Electric HWS leaking from base, 15+ years old.", hours: [3, 5], mats: [["Rheem 250L electric HWS", 1, 1450], ["Tempering valve", 1, 145]], season: "winter", cat: "Hot water" },
  { title: "Leaking tap repair", desc: "Bathroom basin mixer dripping.", hours: [1, 1], mats: [["Tap cartridge", 1, 68]], cat: "Maintenance" },
  { title: "Toilet cistern repair", desc: "Cistern constantly running.", hours: [1, 1], mats: [["Cistern inlet valve", 1, 55], ["Flush valve", 1, 62]], cat: "Maintenance" },
  { title: "Gas heater service", desc: "Annual gas heater service and CO test.", hours: [1, 2], mats: [["Thermocouple", 1, 45]], season: "winter", cat: "Gas" },
  { title: "Burst pipe", desc: "Water pipe burst in wall cavity — urgent.", hours: [2, 4], mats: [["Copper pipe 15mm (3m)", 2, 38], ["Fittings", 1, 65]], cat: "Emergency" },
  { title: "Backflow test", desc: "Annual backflow prevention device test and certify.", hours: [1, 1], mats: [], cat: "Compliance" },
  { title: "Bathroom rough-in", desc: "Renovation rough-in for new bathroom layout.", hours: [6, 10], mats: [["PEX pipe & fittings", 1, 380], ["Floor waste", 2, 42]], cat: "Renovation" },
];
const ELEC: Work[] = [
  { title: "Split system install", desc: "Supply & install 7kW split system in living room.", hours: [4, 6], mats: [["Daikin 7.1kW split system", 1, 2150], ["Isolator & cabling", 1, 160]], season: "summer", cat: "Air conditioning" },
  { title: "Switchboard upgrade", desc: "Old ceramic fuses — upgrade to RCBO board.", hours: [5, 8], mats: [["Switchboard enclosure", 1, 420], ["RCBO", 6, 68]], cat: "Switchboards" },
  { title: "Smoke alarm compliance", desc: "Rental smoke alarm check and replace expired units.", hours: [1, 2], mats: [["240V photoelectric smoke alarm", 3, 89]], cat: "Compliance" },
  { title: "Power point install", desc: "Add double GPOs in kitchen and garage.", hours: [2, 3], mats: [["Double GPO", 3, 28]], cat: "General" },
  { title: "LED downlight upgrade", desc: "Replace halogens with LED downlights.", hours: [2, 4], mats: [["LED downlight 10W", 12, 32]], cat: "Lighting" },
  { title: "Solar inverter fault", desc: "Inverter showing earth fault error.", hours: [1, 3], mats: [["DC isolator", 1, 140]], season: "summer", cat: "Solar" },
  { title: "Test and tag", desc: "Quarterly test & tag of site tools and leads.", hours: [2, 4], mats: [["Test tags (pack)", 1, 25]], cat: "Compliance" },
  { title: "EV charger install", desc: "Install 7kW wall charger in garage.", hours: [3, 5], mats: [["7kW EV charger", 1, 1290], ["6mm cable (20m)", 1, 210]], cat: "EV" },
  { title: "No power to circuit", desc: "Half the house has no power, RCD tripping.", hours: [1, 2], mats: [], cat: "Fault finding" },
];
const HVAC: Work[] = [
  { title: "Ducted A/C service", desc: "Clean filters, check gas, test zones.", hours: [2, 3], mats: [["Filter media", 1, 85]], season: "summer", cat: "Air conditioning" },
  { title: "Commercial A/C breakdown", desc: "Rooftop package unit not cooling.", hours: [3, 5], mats: [["Capacitor", 1, 95], ["R32 refrigerant (kg)", 2, 120]], season: "summer", cat: "Air conditioning" },
  { title: "Gas ducted heating service", desc: "Annual heater service and CO test.", hours: [2, 2], mats: [], season: "winter", cat: "Heating" },
];
const TILE: Work[] = [{ title: "Bathroom floor retile", desc: "Lift and retile bathroom floor.", hours: [8, 14], mats: [["Porcelain tiles (m²)", 8, 65], ["Adhesive & grout", 1, 140]], cat: "Tiling" }];

// ---------- business definitions ----------
type Member = { key: string; name: string; role: "owner" | "admin" | "office" | "staff"; sub?: boolean; apprentice?: boolean; rate: number; color: string };
type OrgDef = { key: string; name: string; trade: string; plan: string; interval: "month" | "year"; sub: "active" | "trialing" | "past_due" | "canceled"; city: City; work: Work[]; clients: number; jobsPerWeek: number; members: Member[]; divisions: string[]; projects: number; abn: string };
const COLORS = ["#E8590C", "#1971C2", "#2F9E44", "#AE3EC9", "#F08C00", "#0C8599", "#C2255C", "#5C940D", "#364FC7", "#D9480F", "#087F5B", "#862E9C", "#E67700", "#1864AB", "#A61E4D"];
const OWNER: Member = { key: "owner", name: "Sam Walker", role: "owner", rate: 0, color: "#E8590C" };

const ORGS: OrgDef[] = [
  { key: "starter", name: "Splash Plumbing Co (Demo)", trade: "Plumbing", plan: "starter", interval: "month", sub: "past_due", city: CITIES.syd, work: PLUMB, clients: 70, jobsPerWeek: 5, divisions: [], projects: 0, abn: "51 824 753 556",
    members: [OWNER] },
  { key: "pro", name: "Brightwire Electrical (Demo)", trade: "Electrical", plan: "pro", interval: "month", sub: "trialing", city: CITIES.mel, work: ELEC, clients: 170, jobsPerWeek: 14, divisions: ["Brightwire Electrical", "Brightwire Solar & EV"], projects: 1, abn: "33 102 417 032",
    members: [OWNER, { key: "pro.office", name: "Emma Nguyen", role: "office", rate: 38, color: COLORS[1]! }, { key: "pro.tech1", name: "Josh Kelly", role: "staff", rate: 46, color: COLORS[2]! }, { key: "pro.tech2", name: "Aroha Ngata", role: "staff", rate: 44, color: COLORS[3]! }, { key: "pro.apprentice", name: "Liam Fraser", role: "staff", apprentice: true, rate: 24, color: COLORS[4]! }, { key: "pro.sub", name: "Raj Patel (Sparky Sub)", role: "staff", sub: true, rate: 70, color: COLORS[5]! }] },
  { key: "business", name: "Summit Trade Group (Demo)", trade: "Multi-trade", plan: "business", interval: "year", sub: "active", city: CITIES.bne, work: [...PLUMB, ...ELEC, ...HVAC], clients: 240, jobsPerWeek: 24, divisions: ["Summit Plumbing", "Summit Air", "Summit Electrical"], projects: 4, abn: "88 611 940 215",
    members: [OWNER,
      { key: "biz.admin", name: "Grace Mitchell", role: "admin", rate: 52, color: COLORS[6]! },
      { key: "biz.office1", name: "Chloe Harris", role: "office", rate: 36, color: COLORS[7]! },
      { key: "biz.office2", name: "Mei Chen", role: "office", rate: 36, color: COLORS[8]! },
      ...["Tom Ryan", "Cooper King", "Hudson Lee", "Priya Singh", "Angus Campbell", "Nikolai Rossi", "Ethan Clarke", "Zoe Thompson", "Lachlan Murphy"].map((n, i) => ({ key: `biz.tech${i + 1}`, name: n, role: "staff" as const, apprentice: i === 8, rate: i === 8 ? 25 : 42 + i, color: COLORS[(i + 9) % 15]! })),
      { key: "biz.sub1", name: "Fatima Robinson (Tiling Sub)", role: "staff", sub: true, rate: 75, color: COLORS[12]! },
      { key: "biz.sub2", name: "Harrison White (Roofing Sub)", role: "staff", sub: true, rate: 80, color: COLORS[13]! }] },
  { key: "lapsed", name: "Coastal Tiling (Demo, lapsed)", trade: "Tiling", plan: "starter", interval: "month", sub: "canceled", city: CITIES.gc, work: TILE, clients: 18, jobsPerWeek: 1, divisions: [], projects: 0, abn: "12 345 678 901",
    members: [OWNER] },
];

const emailFor = (key: string) => `${key.replace(/\./g, "-")}@${DEMO_DOMAIN}`;

// ---------- writer ----------
class Writer {
  rows = 0;
  constructor(private db: DB) {}
  async put(table: string, rows: Row[], chunk = 400) {
    for (let i = 0; i < rows.length; i += chunk) {
      const { error } = await this.db.from(table).insert(rows.slice(i, i + chunk), { defaultToNull: false });
      if (error) throw new Error(`${table}: ${error.message}`);
    }
    this.rows += rows.length;
  }
}

async function ensureUsers(db: DB) {
  const ids: any = {};
  const all = new Map<string, Member>();
  for (const o of ORGS) for (const m of o.members) all.set(m.key, m);
  const existing = new Map<string, string>();
  for (let page = 1; page < 20; page++) {
    const { data, error } = await db.auth.admin.listUsers({ page, perPage: 200 });
    if (error) throw new Error(error.message);
    data.users.forEach((u) => u.email && existing.set(u.email, u.id));
    if (data.users.length < 200) break;
  }
  for (const m of all.values()) {
    const email = emailFor(m.key);
    let id = existing.get(email);
    if (!id) {
      const { data, error } = await db.auth.admin.createUser({ email, password: randomPassword(), email_confirm: true, user_metadata: { full_name: m.name } });
      if (error) throw new Error(`user ${email}: ${error.message}`);
      id = data.user.id;
    } else {
      await db.auth.admin.updateUserById(id, { password: randomPassword() });
    }
    ids[m.key] = id;
    await db.from("profiles").update({ full_name: m.name, email, phone: mobile(), color: m.color, hourly_rate: m.rate || null, apprentice: !!m.apprentice, subcontractor: !!m.sub, active: true, bsb: "062-000", account_no: String(10000000 + int(0, 8999999)) }).eq("id", id);
  }
  return ids;
}

export async function seedDemo(db: DB) {
  seed = 20261022;
  const w = new Writer(db);
  // Remove old demo businesses (their rows cascade away).
  await db.from("organizations").delete().eq("is_demo", true);
  const users = await ensureUsers(db);
  const now = new Date();
  const start = addD(now, -548);
  const end = addD(now, 183);

  for (const o of ORGS) {
    const orgId = uuid();
    const memberIds = o.members.map((m) => users[m.key]!);
    const ownerId = users.owner!;
    const techs = o.members.filter((m) => m.role === "staff" || o.members.length === 1).map((m) => ({ ...m, id: users[m.key]! }));
    await w.put("organizations", [{ id: orgId, name: o.name, slug: `demo-${o.key}`, trade: o.trade, country: "AU", abn: o.abn, status: "active", comped: o.key !== "lapsed", onboarded: true, created_by: ownerId, is_demo: true, join_code: `DEMO${o.key.toUpperCase().slice(0, 4)}`, created_at: iso(addD(start, -30)) }]);
    await w.put("organization_members", o.members.map((m) => ({ org_id: orgId, user_id: users[m.key], role: m.role, active: true, support: false })));
    const extra = Math.max(0, o.members.length - (o.plan === "starter" ? 1 : o.plan === "pro" ? 5 : 15));
    await w.put("subscriptions", [{ org_id: orgId, plan_id: o.plan, billing_interval: o.interval, status: o.sub, extra_seats: extra, provider: "paddle", environment: "sandbox",
      trial_ends_at: o.sub === "trialing" ? iso(addD(now, 9)) : iso(addD(start, -16)),
      current_period_end: o.sub === "past_due" ? iso(addD(now, -2)) : o.sub === "canceled" ? iso(addD(now, -40)) : iso(addD(now, o.interval === "year" ? 200 : 18)) }]);
    const c = o.city;
    await w.put("business_settings", [{ org_id: orgId, name: o.name.replace(/ \(Demo.*\)/, ""), phone: `${c.phone} ${int(9000, 9999)} ${int(1000, 9999)}`, email: `hello@${o.key}.${DEMO_DOMAIN}`, address: addr(c).text, abn: o.abn, tax_rate: 10, quote_prefix: "Q-", invoice_prefix: "INV-", job_prefix: "J-", payment_terms_days: o.key === "business" ? 30 : 14, country: "AU",
      terms: "Quotes valid for 30 days. Payment due within the terms shown. Title of goods passes on full payment.", brand_color: COLORS[ORGS.indexOf(o)]!, doc_footer: "Licensed & insured · Thank you for your business", payment_details: null, bank_name: "Commonwealth Bank", bank_account_name: o.name.replace(/ \(Demo.*\)/, "") + " Pty Ltd", bsb: "062-000", account_no: String(10000000 + int(0, 8999999)), legal_name: o.name.replace(/ \(Demo.*\)/, "") + " Pty Ltd", website: `https://${o.key}.${DEMO_DOMAIN}`, gst_registered: true, bpay_biller: String(int(100000, 999999)), payid: `accounts@${o.key}.${DEMO_DOMAIN}`, booking_enabled: true, review_url: "https://g.page/r/demo-review", remind_booking: true, remind_overdue: true, remind_quote: true, followup_days: [3, 7], default_deposit_pct: o.key === "business" ? 20 : 0, show_payment_slip: true,
      booking_questions: [{ label: "Is anyone home on the day?", type: "yesno" }, { label: "Any pets on site?", type: "text" }] }]);

    // Divisions, lists, fields, permissions, templates
    const divisions = o.divisions.map((n, i) => ({ id: uuid(), org_id: orgId, name: n, abn: o.abn, brand_color: COLORS[(i + 3) % 15], email: `${n.split(" ").pop()!.toLowerCase()}@${o.key}.${DEMO_DOMAIN}`, phone: `${c.phone} ${int(9000, 9999)} ${int(1000, 9999)}`, quote_prefix: `${n.split(" ").pop()!.slice(0, 2).toUpperCase()}Q-`, invoice_prefix: `${n.split(" ").pop()!.slice(0, 2).toUpperCase()}-`, active: true }));
    if (divisions.length) await w.put("divisions", divisions);
    const lists: Row[] = [];
    const L = (kind: string, items: (string | [string, string?, string?])[]) => items.forEach((x, i) => { const [label, value, color] = Array.isArray(x) ? x : [x]; lists.push({ org_id: orgId, kind, label, value: value ?? null, color: color ?? null, sort: i }); });
    L("job_type", [...new Set(o.work.map((x) => x.cat))]);
    L("lead_source", LEAD);
    L("leave_type", ["Annual leave", "Personal/carer's leave", "RDO", "Unpaid leave", "Public holiday"]);
    L("service_area", c.suburbs.slice(0, 8));
    L("payment_term", [["Due on receipt", "0"], ["7 days", "7"], ["14 days", "14"], ["30 days EOM", "30"]]);
    L("holiday", [["Christmas Day", "2025-12-25"], ["Boxing Day", "2025-12-26"], ["New Year's Day", "2026-01-01"], ["Australia Day", "2026-01-26"], ["Good Friday", "2026-04-03"], ["Easter Monday", "2026-04-06"], ["Anzac Day", "2026-04-25"], ["King's Birthday", "2026-06-08"], ["Christmas Day", "2026-12-25"], ["Boxing Day", "2026-12-28"], ["New Year's Day", "2027-01-01"], ["Australia Day", "2027-01-26"]]);
    L("job_status", [["Quote", "quote", "#868E96"], ["Work order", "work_order", "#1971C2"], ["In progress", "in_progress", "#F08C00"], ["Completed", "completed", "#2F9E44"], ["Invoiced", "invoiced", "#AE3EC9"], ["Paid", "paid", "#087F5B"], ["Cancelled", "cancelled", "#C92A2A"]]);
    L("checklist", ["Isolate supply", "Check for asbestos", "Photos before", "Photos after", "Clean up site", "Explain work to client"]);
    L("expense_category", ["Fuel", "Vehicle", "Tools", "Phone & internet", "Insurance", "Advertising", "Office", "Training & licences"]);
    await w.put("org_lists", lists);
    await w.put("custom_field_defs", [
      { org_id: orgId, entity: "job", key: "gate_code", label: "Gate / alarm code", field_type: "text", sort: 0 },
      { org_id: orgId, entity: "job", key: "po_number", label: "Client PO number", field_type: "text", sort: 1 },
      { org_id: orgId, entity: "job", key: "property_type", label: "Property type", field_type: "select", options: ["House", "Unit", "Commercial", "Strata"], sort: 2 },
      { org_id: orgId, entity: "client", key: "strata_plan", label: "Strata plan no.", field_type: "text", sort: 0 },
      { org_id: orgId, entity: "client", key: "pets", label: "Pets on site", field_type: "checkbox", sort: 1 },
      { org_id: orgId, entity: "asset", key: "refrigerant", label: "Refrigerant type", field_type: "select", options: ["R32", "R410A", "R22"], sort: 0 },
    ]);
    await w.put("role_permissions", [{ org_id: orgId, role: "staff", perm: "see_prices", allowed: o.key !== "business" }, { org_id: orgId, role: "office", perm: "delete_records", allowed: o.key !== "business" }]);
    await w.put("doc_templates", [
      { org_id: orgId, kind: "quote_terms", name: "Standard quote terms", body: "This quote is valid for 30 days. A 20% deposit confirms your booking. Variations are charged at our standard hourly rate.", is_default: true },
      { org_id: orgId, kind: "invoice_note", name: "Thank-you note", body: "Thanks for choosing us! Payment by bank transfer or card link above.", is_default: true },
      { org_id: orgId, kind: "job_report", name: "Completion report intro", body: "Work has been completed as described below. Photos and signatures are attached.", is_default: true },
    ]);
    await w.put("message_templates", [
      { org_id: orgId, key: "booking_confirmation", name: "Booking confirmation", channel: "sms", body: "Hi {client}, you're booked with {business} on {date}. Reply to this text if you need to change it." },
      { org_id: orgId, key: "on_my_way", name: "On my way", channel: "sms", body: "Hi {client}, {tech} is on the way — about {eta} mins. Track here: {link}" },
      { org_id: orgId, key: "invoice", name: "Invoice email", channel: "email", subject: "Invoice {number} from {business}", body: "Hi {client},\n\nPlease find invoice {number} for {amount}. Pay online: {link}\n\nThanks, {business}" },
      { org_id: orgId, key: "quote", name: "Quote email", channel: "email", subject: "Your quote from {business}", body: "Hi {client},\n\nYour quote is ready. View and accept online: {link}" },
      { org_id: orgId, key: "overdue", name: "Overdue reminder", channel: "email", subject: "Friendly reminder: invoice {number}", body: "Hi {client}, invoice {number} is now overdue. Pay online: {link}" },
    ]);
    const queues = ["Urgent", "Waiting on parts", "Quotes to follow up", "Warranty"].map((n, i) => ({ id: uuid(), org_id: orgId, name: n, color: COLORS[i], sort: i }));
    await w.put("job_queues", queues);
    await w.put("tags", [["VIP", "#F08C00"], ["Strata", "#1971C2"], ["Commercial", "#364FC7"], ["Real estate", "#2F9E44"], ["Slow payer", "#C92A2A"], ["Dog on site", "#868E96"]].map(([n, col]) => ({ org_id: orgId, name: n, color: col })));
    if (o.key !== "lapsed") await w.put("staff_permissions", techs.filter((t) => o.members.length > 1).map((t) => ({ org_id: orgId, user_id: t.id, see_pricing: !t.sub && !t.apprentice, finance: false, scheduling: false })));

    // Price list & suppliers
    const suppliers = ["Reece", "Tradelink", "Middy's", "L&H", "Rexel", "Bunnings Trade"].map((n) => ({ id: uuid(), org_id: orgId, name: n, email: `orders@${n.toLowerCase().replace(/[^a-z]/g, "")}.example.com.au`, phone: `1300 ${int(100, 999)} ${int(100, 999)}`, abn: `${int(10, 99)} ${int(100, 999)} ${int(100, 999)} ${int(100, 999)}`, bsb: "033-000", account_no: String(int(10000000, 99999999)), account_name: n }));
    const subSupplier = o.members.filter((m) => m.sub).map((m) => ({ id: uuid(), org_id: orgId, name: m.name.replace(/ \(.*\)/, ""), email: emailFor(m.key), abn: `${int(10, 99)} ${int(100, 999)} ${int(100, 999)} ${int(100, 999)}`, bsb: "062-000", account_no: String(int(10000000, 99999999)), account_name: m.name }));
    await w.put("suppliers", [...suppliers, ...subSupplier]);
    const items: Row[] = [
      { id: uuid(), org_id: orgId, name: "Labour — standard hour", kind: "labour", unit_price: o.key === "business" ? 125 : 110, cost_price: 48, category: "Labour", sku: "LAB-STD", is_favourite: true },
      { id: uuid(), org_id: orgId, name: "Labour — after hours", kind: "labour", unit_price: 185, cost_price: 70, category: "Labour", sku: "LAB-AH" },
      { id: uuid(), org_id: orgId, name: "Call-out fee", kind: "service", unit_price: 89, cost_price: 0, category: "Fees", sku: "CALL", is_favourite: true, bookable: true, duration_minutes: 30 },
      { id: uuid(), org_id: orgId, name: "Apprentice hour", kind: "labour", unit_price: 70, cost_price: 26, category: "Labour", sku: "LAB-APP" },
    ];
    const matMap = new Map<string, Row>();
    for (const wk of o.work) for (const [n, , price] of wk.mats) if (!matMap.has(n)) {
      const it = { id: uuid(), org_id: orgId, name: n, kind: "material", unit_price: price, cost_price: Math.round(price * 0.62), markup_pct: 60, category: wk.cat, sku: `${wk.cat.slice(0, 3).toUpperCase()}-${int(1000, 9999)}`, supplier: pick(suppliers).name, track_stock: price < 500, stock_qty: price < 500 ? int(2, 40) : 0, reorder_level: price < 500 ? 5 : 0 };
      matMap.set(n, it); items.push(it);
    }
    await w.put("items", items);
    const labour = items[0]!, ahLabour = items[1]!, callout = items[2]!;
    await w.put("catalog_packages", o.work.slice(0, 6).flatMap((wk) => (["Good", "Better", "Best"] as const).map((tier, i) => ({ org_id: orgId, category: wk.cat, name: `${wk.title} — ${tier}`, description: `${wk.desc} ${["Standard parts.", "Premium parts + 2yr warranty.", "Top-of-range + 5yr warranty + priority service."][i]}`, price: Math.round((wk.hours[1] * labour.unit_price + wk.mats.reduce((s, m) => s + m[1] * m[2], 0)) * [1, 1.25, 1.6][i]!), tier }))));
    await w.put("job_templates", o.work.slice(0, 6).map((wk) => ({ org_id: orgId, name: wk.title, title: wk.title, description: wk.desc, badges: [], lines: [{ description: labour.name, qty: wk.hours[0], unit_price: labour.unit_price }, ...wk.mats.map(([d, q, p]) => ({ description: d, qty: q, unit_price: p }))] })));

    // Clients, sites, contacts, assets
    const clients: Row[] = [], sites: Row[] = [], contacts: Row[] = [], assets: Row[] = [];
    for (let i = 0; i < o.clients; i++) {
      const commercial = chance(o.key === "business" ? 0.45 : 0.2);
      const contact = person();
      const name = commercial ? `${pick(LAST)} ${pick(COMPANY)}` : contact;
      const a = addr(c);
      const tags = [commercial ? "Commercial" : null, chance(0.08) ? "VIP" : null, chance(0.1) ? "Strata" : null, chance(0.05) ? "Slow payer" : null, chance(0.08) ? "Dog on site" : null].filter(Boolean);
      const id = uuid();
      clients.push({ id, org_id: orgId, name, contact_name: contact, email: `${contact.toLowerCase().replace(/[^a-z]+/g, ".")}${i}@example.com`, phone: mobile(), billing_address: a.text, tags, lead_source: pick(LEAD), notes: chance(0.2) ? "Prefers text messages. Side gate access." : null, private_notes: tags.includes("Slow payer") ? "Ask for deposit up front." : null, preferred_contact: pick(["sms", "email", "phone"]), marketing_opt_out: chance(0.1), portal_token: token(), created_at: iso(addD(start, -int(0, 400))), custom_values: commercial ? { strata_plan: tags.includes("Strata") ? `SP${int(10000, 99999)}` : undefined } : { pets: tags.includes("Dog on site") } });
      const nSites = commercial ? int(1, 3) : 1;
      for (let s = 0; s < nSites; s++) { const sa = s === 0 ? a : addr(c); sites.push({ id: uuid(), org_id: orgId, client_id: id, label: s === 0 ? "Main" : `Site ${s + 1}`, address: sa.text, lat: sa.lat, lng: sa.lng, access_notes: chance(0.2) ? `Gate code ${int(1000, 9999)}` : null }); }
      if (commercial) contacts.push({ org_id: orgId, client_id: id, name: person(), role: pick(["Accounts", "Facilities manager", "Property manager", "Site supervisor"]), email: `accounts${i}@example.com`, phone: mobile() });
      if (chance(0.4)) assets.push({ id: uuid(), org_id: orgId, client_id: id, site_id: sites[sites.length - 1]!.id, name: pick(["Hot water unit", "Split system — living", "Switchboard", "Ducted A/C", "Backflow valve", "Solar inverter", "Gas heater"]), make: pick(["Rheem", "Daikin", "Mitsubishi", "Clipsal", "Fronius", "Rinnai", "Bosch"]), model: `M${int(100, 999)}`, serial: `SN${int(100000, 999999)}`, installed_on: ymd(addD(now, -int(100, 3000))), service_due: ymd(addD(now, int(-30, 300))), barcode: `MT-${int(100000, 999999)}`, custom_values: {} });
    }
    await w.put("clients", clients);
    await w.put("client_sites", sites);
    if (contacts.length) await w.put("client_contacts", contacts);
    if (assets.length) await w.put("client_assets", assets);
    const siteOf = (cid: string) => sites.find((s) => s.client_id === cid)!;

    // Projects (commercial)
    const projects: Row[] = [], stages: Row[] = [], tasks: Row[] = [], variations: Row[] = [], claims: Row[] = [];
    const projectNames = ["Riverside Apartments fit-out", "Northside Medical Centre", "Harbour View Childcare refurb", "Westfield Tavern kitchen upgrade"];
    for (let p = 0; p < o.projects; p++) {
      const id = uuid();
      const pStart = addD(now, -200 + p * 90);
      const len = int(120, 220);
      const value = int(18, 90) * 10000;
      const client = clients.find((x) => x.tags.includes("Commercial"))!;
      const pEnd = addD(pStart, len);
      projects.push({ id, org_id: orgId, client_id: clients.filter((x) => x.tags.includes("Commercial"))[p]?.id ?? client.id, name: projectNames[p], contract_value: value, retention_pct: 5, start_date: ymd(pStart), end_date: ymd(pEnd), status: pEnd < now ? "completed" : pStart > now ? "planning" : "active", notes: "Head contract AS4000. Progress claims monthly." });
      const stageNames = ["Site establishment", "Demolition & strip-out", "Rough-in", "Fit-off", "Testing & commissioning", "Handover"];
      let cursor = pStart; let prevTask: string | null = null;
      stageNames.forEach((sn, si) => {
        const sid = uuid(); const sl = Math.round(len / stageNames.length);
        const sEnd = addD(cursor, sl - 1);
        const pct = sEnd < now ? 100 : cursor > now ? 0 : Math.round(((now.getTime() - cursor.getTime()) / (sl * DAY)) * 100);
        const budget = Math.round(value * [0.05, 0.12, 0.35, 0.3, 0.12, 0.06][si]! * 0.72);
        stages.push({ id: sid, org_id: orgId, project_id: id, name: sn, cost_centre: `CC-${si + 1}0`, budget, actual: Math.round((budget * pct) / 100 * (0.9 + rnd() * 0.25)), value: Math.round(value * [0.05, 0.12, 0.35, 0.3, 0.12, 0.06][si]!), pct_complete: pct, start_date: ymd(cursor), end_date: ymd(sEnd), sort: si });
        const subTasks = si === 0 || si === 5 ? [sn] : [`${sn} — level 1`, `${sn} — level 2`];
        let tStart = cursor;
        subTasks.forEach((tn) => {
          const tid = uuid(); const tl = Math.max(2, Math.round(sl / subTasks.length));
          const tEnd = addD(tStart, tl - 1);
          const slipDays = si >= 2 && chance(0.4) ? int(1, 6) : 0;
          tasks.push({ id: tid, org_id: orgId, project_id: id, stage_id: sid, name: tn, start_date: ymd(addD(tStart, slipDays)), end_date: ymd(addD(tEnd, slipDays)), baseline_start: ymd(tStart), baseline_end: ymd(tEnd), depends_on: prevTask ? [prevTask] : [], assignee: pick(techs).id, progress: tEnd < now ? 100 : tStart > now ? 0 : 50, milestone: false, sort: tasks.length });
          prevTask = tid; tStart = addD(tEnd, 1);
        });
        cursor = addD(sEnd, 1);
      });
      tasks.push({ id: uuid(), org_id: orgId, project_id: id, name: "Practical completion", start_date: ymd(pEnd), end_date: ymd(pEnd), baseline_start: ymd(pEnd), baseline_end: ymd(pEnd), depends_on: prevTask ? [prevTask] : [], progress: pEnd < now ? 100 : 0, milestone: true, sort: tasks.length });
      for (let v = 0; v < int(2, 4); v++) variations.push({ org_id: orgId, project_id: id, title: pick(["Extra GPOs in reception", "Upgrade to LED panels", "Additional floor waste", "Relocate switchboard", "Client-requested data points"]), description: "Requested by client on site.", amount: int(8, 60) * 100, cost: int(5, 40) * 100, status: pick(["approved", "approved", "pending", "rejected"]), approved_by: "Site manager", approved_at: iso(addD(pStart, int(10, 90))) });
      let prev = 0;
      for (let m = 1; m <= 6; m++) {
        const d = addD(pStart, m * 30); if (d > now) break;
        const gross = Math.round(value * Math.min(1, m / (len / 30)));
        const ret = Math.round(gross * 0.05);
        claims.push({ org_id: orgId, project_id: id, claim_no: m, claim_date: ymd(d), gross_to_date: gross, retention: ret, previously_claimed: prev, this_claim: gross - ret - prev, status: m < 3 ? "paid" : "submitted", retention_released: false });
        prev = gross - ret;
      }
    }
    if (projects.length) { await w.put("projects", projects); await w.put("project_stages", stages); await w.put("project_tasks", tasks); await w.put("variations", variations); if (claims.length) await w.put("progress_claims", claims); }

    // Service plans & memberships
    const plans: Row[] = [];
    if (o.key !== "lapsed") for (let i = 0; i < Math.round(o.clients / 9); i++) {
      const cl = clients[int(0, clients.length - 1)]!;
      plans.push({ id: uuid(), org_id: orgId, client_id: cl.id, site_id: siteOf(cl.id).id, name: pick(["Annual service", "Quarterly maintenance", "6-monthly check"]), job_title: pick(o.work).title + " (service plan)", price: int(15, 45) * 10, unit: "month", every: pick([3, 6, 12]), next_visit: ymd(addD(now, int(3, 120))), active: chance(0.9) });
    }
    if (plans.length) await w.put("service_plans", plans);
    if (o.key !== "lapsed") await w.put("memberships", Array.from({ length: Math.round(o.clients / 8) }, () => { const cl = pick(clients); return { org_id: orgId, client_id: cl.id, name: pick(["Gold Care Club", "Silver Care Club", "Priority Service"]), price: pick([19, 29, 49]), interval: "month", discount_pct: pick([10, 15]), visits_included: pick([1, 2]), visits_used: int(0, 2), starts_on: ymd(addD(now, -int(10, 400))), active: chance(0.88), last_billed: ymd(addD(now, -int(1, 28))) }; }));

    // Jobs across 24 months
    const jobs: Row[] = [], quotes: Row[] = [], qlines: Row[] = [], invoices: Row[] = [], ilines: Row[] = [], payments: Row[] = [];
    const times: Row[] = [], notes: Row[] = [], mats: Row[] = [], safety: Row[] = [], feedback: Row[] = [], activity: Row[] = [], creditNotes: Row[] = [], signoffs: Row[] = [], certs: Row[] = [];
    const weeks = Math.ceil((end.getTime() - start.getTime()) / (7 * DAY));
    const lapsedCut = addD(now, -45);
    for (let wkI = 0; wkI < weeks; wkI++) {
      const weekStart = addD(start, wkI * 7);
      const month = weekStart.getUTCMonth();
      const summer = month === 11 || month <= 1, winter = month >= 5 && month <= 7;
      const future = weekStart > now;
      let n = Math.round(o.jobsPerWeek * (0.85 + rnd() * 0.3) * (future ? Math.max(0.15, 1 - (weekStart.getTime() - now.getTime()) / (60 * DAY)) : 1));
      if (o.key === "lapsed" && weekStart > lapsedCut) n = 0;
      if (weekStart.getUTCMonth() === 0 && weekStart.getUTCDate() < 8) n = Math.round(n * 0.3);
      for (let j = 0; j < n; j++) {
        const pool = o.work.filter((x) => !x.season || (x.season === "summer" ? summer || chance(0.25) : winter || chance(0.25)));
        const wk = pick(pool);
        const day = addD(weekStart, int(0, 4));
        const startH = int(7, 14);
        const hours = int(wk.hours[0], wk.hours[1]);
        const sStart = at(day, startH, pick([0, 30])), sEnd = new Date(sStart.getTime() + hours * 3600e3);
        const cl = pick(clients); const site = siteOf(cl.id);
        const tech = pick(techs);
        const id = uuid();
        const ageDays = (now.getTime() - sEnd.getTime()) / DAY;
        let status: string;
        if (ageDays < -1) status = chance(0.15) ? "quote" : "work_order";
        else if (ageDays < 0.3) status = chance(0.5) ? "in_progress" : "work_order";
        else if (chance(0.03)) status = "cancelled";
        else if (ageDays < 3) status = pick(["completed", "completed", "invoiced"]);
        else if (ageDays < 45) status = chance(0.55) ? "paid" : "invoiced";
        else status = chance(0.96) ? "paid" : "invoiced";
        const created = addD(sStart, -int(1, 14));
        const div = divisions.length ? (o.key === "pro" ? (wk.cat === "Solar" || wk.cat === "EV" || wk.cat === "Air conditioning" ? divisions[1] : divisions[0]) : divisions[PLUMB.includes(wk) ? 0 : HVAC.includes(wk) || wk.cat === "Air conditioning" ? 1 : 2]) : null;
        const after = sStart.getUTCHours() + 10 >= 17 || wk.cat === "Emergency";
        const lines: Row[] = [
          ...(chance(0.4) ? [{ description: callout.name, qty: 1, unit_price: callout.unit_price, item_id: callout.id }] : []),
          { description: after ? ahLabour.name : labour.name, qty: hours, unit_price: after ? ahLabour.unit_price : labour.unit_price, item_id: after ? ahLabour.id : labour.id },
          ...wk.mats.map(([d, q, p]) => ({ description: d, qty: q, unit_price: p, item_id: matMap.get(d)?.id ?? null })),
        ];
        const projectId = projects.length && chance(0.04) ? pick(projects).id : null;
        jobs.push({ id, org_id: orgId, client_id: cl.id, site_id: site.id, title: wk.title, description: wk.desc, status, scheduled_start: status === "quote" ? null : iso(sStart), scheduled_end: status === "quote" ? null : iso(sEnd), assigned_to: tech.id, created_by: ownerId, created_at: iso(created), completed_at: ["completed", "invoiced", "paid"].includes(status) ? iso(sEnd) : null, category: wk.cat, lead_source: cl.lead_source, tags: cl.tags.includes("VIP") ? ["VIP"] : [], badges: [], queue_id: status === "work_order" && chance(0.1) ? pick(queues).id : null, track_token: token(), feedback_token: token(), division_id: div?.id ?? null, project_id: projectId, warranty_until: ["paid", "invoiced"].includes(status) && wk.mats.length ? ymd(addD(sEnd, 365)) : null, signed_by: ["completed", "invoiced", "paid"].includes(status) && chance(0.6) ? cl.contact_name : null, archived: false, custom_values: chance(0.3) ? { gate_code: String(int(1000, 9999)), property_type: pick(["House", "Unit", "Commercial", "Strata"]) } : {} });
        // quote
        if (chance(0.35) || status === "quote") {
          const qid = uuid();
          const qStatus = status === "quote" ? pick(["draft", "sent", "sent"]) : status === "cancelled" ? "declined" : "accepted";
          const qDate = addD(created, -int(1, 7));
          const tiered = chance(0.25);
          quotes.push({ id: qid, org_id: orgId, client_id: cl.id, job_id: id, title: wk.title, status: qStatus, issue_date: ymd(qDate), valid_until: ymd(addD(qDate, 30)), tax_rate: 10, share_token: token(), accepted_name: qStatus === "accepted" ? cl.contact_name : null, responded_at: qStatus === "accepted" || qStatus === "declined" ? iso(addD(qDate, int(1, 5))) : null, decline_reason: qStatus === "declined" ? pick(["Went with another quote", "Too expensive", "Postponed"]) : null, viewed_at: qStatus !== "draft" && chance(0.8) ? iso(addD(qDate, 1)) : null, deposit_pct: o.key === "business" ? 20 : 0, chosen_option: tiered && qStatus === "accepted" ? "Better" : null, division_id: div?.id ?? null, created_at: iso(qDate), tags: [] });
          if (tiered) (["Good", "Better", "Best"] as const).forEach((opt, oi) => lines.forEach((l, li) => qlines.push({ org_id: orgId, quote_id: qid, description: l.description, qty: l.qty, unit_price: Math.round(l.unit_price * [1, 1.2, 1.5][oi]!), sort: li, item_id: l.item_id, option_name: opt, optional: false, selected: opt === "Better" })));
          else lines.forEach((l, li) => qlines.push({ org_id: orgId, quote_id: qid, ...l, sort: li, optional: false, selected: true }));
        }
        if (["completed", "invoiced", "paid", "in_progress"].includes(status)) {
          times.push({ org_id: orgId, job_id: id, user_id: tech.id, started_at: iso(sStart), ended_at: status === "in_progress" ? null : iso(sEnd), lat: site.lat, lng: site.lng });
          safety.push({ org_id: orgId, job_id: id, kind: "take5", answers: { stop: true, look: true, assess: true, control: true, hazards: chance(0.06), ppe: true }, controls: chance(0.06) ? "Barricaded work area, spotter used." : null, user_id: tech.id, created_at: iso(addD(sStart, -0.01)) });
          notes.push({ org_id: orgId, job_id: id, author_id: tech.id, body: pick(["Arrived on site, spoke with client.", "Found the cause — replaced faulty part.", "All tested and working. Client happy.", "Needs follow-up quote for additional work.", "Photos uploaded before and after."]), created_at: iso(sEnd) });
          activity.push({ org_id: orgId, job_id: id, user_id: tech.id, message: "Checked in", created_at: iso(sStart) }, { org_id: orgId, job_id: id, user_id: tech.id, message: status === "in_progress" ? "Working on site" : "Job completed", created_at: iso(sEnd) });
          wk.mats.forEach(([d, q, p]) => mats.push({ org_id: orgId, job_id: id, item_id: matMap.get(d)?.id ?? null, description: d, qty: q, unit_price: p, cost_price: Math.round(p * 0.62), invoiced: status !== "completed" && status !== "in_progress", added_by: tech.id, created_at: iso(sEnd) }));
          if (status !== "in_progress" && chance(0.25)) signoffs.push({ org_id: orgId, job_id: id, kind: "completion", terms: "I confirm the work has been completed to my satisfaction.", signer_name: cl.contact_name, user_id: tech.id, created_at: iso(sEnd) });
          if (["Compliance", "Gas", "Hot water", "Switchboards", "Solar", "EV"].includes(wk.cat) && status !== "in_progress") certs.push({ org_id: orgId, job_id: id, kind: wk.cat === "Gas" ? "gas" : PLUMB.includes(wk) ? "plumbing" : "electrical", cert_no: `${c.state}-${int(100000, 999999)}`, licence_no: `L${int(10000, 99999)}`, practitioner: tech.name, issued_on: ymd(sEnd), data: { work: wk.title, tested: true, address: site.address }, created_by: tech.id });
        }
        if (["invoiced", "paid"].includes(status)) {
          const inv = uuid();
          const issue = addD(sEnd, int(0, 2));
          const due = addD(issue, o.key === "business" ? 30 : 14);
          const total = lines.reduce((s, l) => s + l.qty * l.unit_price, 0) * 1.1;
          const payDay = addD(issue, int(0, cl.tags.includes("Slow payer") ? 50 : 20));
          const paid = status === "paid" && payDay <= now;
          invoices.push({ id: inv, org_id: orgId, client_id: cl.id, job_id: id, status: paid ? "paid" : "sent", issue_date: ymd(issue), due_date: ymd(due), paid_at: paid ? iso(payDay) : null, tax_rate: 10, discount: chance(0.05) ? 10 : 0, division_id: div?.id ?? null, created_at: iso(issue), tags: [], archived: false });
          lines.forEach((l, li) => ilines.push({ org_id: orgId, invoice_id: inv, ...l, sort: li }));
          if (paid) payments.push({ org_id: orgId, invoice_id: inv, amount: Math.round(total * 100) / 100, method: pick(["card", "card", "bank transfer", "bank transfer", "cash", "PayID"]), reference: `REF${int(10000, 99999)}`, paid_at: ymd(payDay), tip: chance(0.05) ? 20 : 0, created_at: iso(payDay) });
          else if (chance(0.3)) payments.push({ org_id: orgId, invoice_id: inv, amount: Math.round(total * 0.3), method: "bank transfer", reference: "Part payment", paid_at: ymd(addD(issue, 5)), tip: 0, created_at: iso(addD(issue, 5)) });
          if (paid && chance(0.02)) creditNotes.push({ org_id: orgId, invoice_id: inv, amount: 50, reason: "Goodwill discount — delayed arrival", issued_at: ymd(addD(issue, 3)) });
          if (paid && chance(0.3)) feedback.push({ org_id: orgId, job_id: id, rating: pick([5, 5, 5, 4, 4, 3, 2]), comment: pick(["Fantastic, on time and tidy.", "Great communication.", "Fixed it fast, thanks!", "A bit pricey but good work.", "Took two visits.", null]), created_at: iso(addD(sEnd, 2)) });
        }
      }
    }
    jobs.sort((a, b) => a.created_at.localeCompare(b.created_at));
    quotes.sort((a, b) => a.created_at.localeCompare(b.created_at));
    invoices.sort((a, b) => a.created_at.localeCompare(b.created_at));
    // Numbering triggers see earlier rows of the same insert, so date-sorted batches keep numbers in order.
    await w.put("jobs", jobs);
    await w.put("quotes", quotes);
    await w.put("quote_lines", qlines);
    await w.put("invoices", invoices);
    await w.put("invoice_lines", ilines);
    if (payments.length) await w.put("payments", payments);
    if (creditNotes.length) await w.put("credit_notes", creditNotes);
    await w.put("safety_checks", safety);
    await w.put("job_time_entries", times);
    await w.put("job_notes", notes);
    await w.put("activity_log", activity);
    if (mats.length) await w.put("job_materials", mats);
    if (feedback.length) await w.put("feedback", feedback);
    if (signoffs.length) await w.put("signoffs", signoffs);
    if (certs.length) await w.put("certificates", certs);

    // Requests (online bookings)
    const reqs: Row[] = [];
    for (let i = 0; i < Math.round(o.jobsPerWeek * 4); i++) {
      const d = addD(now, -int(0, 540)); const wk = pick(o.work); const a = addr(c);
      reqs.push({ org_id: orgId, name: person(), email: `lead${i}@example.com`, phone: mobile(), address: a.text, description: `${wk.title}: ${wk.desc}`, preferred_time: iso(addD(d, int(1, 5))), source: pick(["booking page", "website", "phone", "Google"]), status: d > addD(now, -7) ? pick(["new", "new", "converted"]) : pick(["converted", "converted", "archived"]), created_at: iso(d) });
    }
    await w.put("requests", reqs);

    // Messages, calls, inbox
    const msgs: Row[] = [], calls: Row[] = [];
    for (const inv of invoices.slice(-150)) { const cl = clients.find((x) => x.id === inv.client_id)!; msgs.push({ org_id: orgId, channel: "email", template_key: "invoice", to_addr: cl.email, subject: `Invoice from ${o.name}`, body: `Hi ${cl.contact_name}, your invoice is ready.`, status: "sent", invoice_id: inv.id, client_id: cl.id, created_at: inv.created_at, sent_at: inv.created_at, attempts: 1 }); }
    for (const j of jobs.filter((x) => x.status === "work_order").slice(0, 60)) { const cl = clients.find((x) => x.id === j.client_id)!; msgs.push({ org_id: orgId, channel: "sms", template_key: "booking_confirmation", to_addr: cl.phone, body: `Hi ${cl.contact_name}, you're booked for ${j.title}.`, status: pick(["sent", "sent", "queued", "failed"]), error: null, job_id: j.id, client_id: cl.id, created_at: j.created_at, attempts: 1 }); }
    for (let i = 0; i < 40; i++) { const cl = pick(clients); const d = addD(now, -int(0, 60)); msgs.push({ org_id: orgId, channel: "sms_in", to_addr: cl.phone, body: pick(["Hi, can you come a bit later tomorrow?", "Thanks, all working now!", "Got the quote — looks good, go ahead.", "Is the invoice paid by card ok?", "Running late? No worries."]), status: "received", client_id: cl.id, created_at: iso(d) }); calls.push({ org_id: orgId, client_id: cl.id, direction: pick(["inbound", "outbound"]), phone: cl.phone, notes: pick(["Booked in for Thursday", "Left voicemail", "Asked about quote", "Chasing payment"]), duration_s: int(30, 600), user_id: memberIds[Math.min(1, memberIds.length - 1)], created_at: iso(d) }); }
    await w.put("message_log", msgs);
    await w.put("call_logs", calls);

    // Purchasing, bills, expenses
    const pos: Row[] = [], poLines: Row[] = [], bills: Row[] = [], expenses: Row[] = [];
    for (let m = 0; m < 18 && o.key !== "lapsed"; m++) {
      const d = addD(start, m * 30 + 5);
      for (let k = 0; k < (o.key === "business" ? 4 : o.key === "pro" ? 2 : 1); k++) {
        const s = pick(suppliers); const poId = uuid(); const billId = uuid();
        const ls = Array.from({ length: int(2, 5) }, () => { const it = pick(items.filter((x) => x.kind === "material")); return { org_id: orgId, po_id: poId, item_id: it.id, description: it.name, qty: int(1, 10), unit_cost: it.cost_price, received: m < 17 }; });
        const amt = ls.reduce((a, l) => a + l.qty * l.unit_cost, 0);
        bills.push({ id: billId, org_id: orgId, supplier_id: s.id, bill_no: `${s.name.slice(0, 3).toUpperCase()}${int(10000, 99999)}`, issue_date: ymd(d), due_date: ymd(addD(d, 30)), amount: Math.round(amt * 1.1), tax: Math.round(amt * 0.1), paid_at: addD(d, 25) < now ? ymd(addD(d, 25)) : null, notes: "Materials" });
        pos.push({ id: poId, org_id: orgId, supplier_id: s.id, status: m < 17 ? "billed" : pick(["sent", "draft"]), issue_date: ymd(d), expected_date: ymd(addD(d, 5)), bill_id: m < 17 ? billId : null, notes: "Deliver to depot" });
        poLines.push(...ls);
      }
      for (const [desc, cat, amt] of [["Fuel — fleet cards", "Fuel", 420 * Math.max(1, techs.length / 2)], ["Mobile phones", "Phone & internet", 65 * memberIds.length], ["Public liability insurance", "Insurance", 210], ["Google Ads", "Advertising", 300], ["Vehicle lease", "Vehicle", 690 * Math.max(1, Math.round(techs.length / 2))]] as const)
        expenses.push({ org_id: orgId, description: desc, category: cat, amount: Math.round(Number(amt) * (0.9 + rnd() * 0.2)), tax: Math.round(Number(amt) / 11), spent_on: ymd(d) });
    }
    if (pos.length) { await w.put("bills", bills); await w.put("purchase_orders", pos); await w.put("po_lines", poLines); }
    if (expenses.length) await w.put("expenses", expenses);

    // Staff: timesheets (last 6 months + next week rostered), locations, sub bills
    const ts: Row[] = [], locs: Row[] = [], subBills: Row[] = [];
    for (const t of techs) {
      for (let d = 0; d < 182; d++) {
        const day = addD(now, -d); const dow = day.getUTCDay(); if (dow === 0 || dow === 6) continue;
        if (chance(0.05)) { ts.push({ org_id: orgId, user_id: t.id, kind: "leave", clock_in: iso(at(day, 7)), clock_out: iso(at(day, 15, 36)), break_minutes: 0, notes: pick(["Annual leave", "Personal leave"]), approved: true }); continue; }
        const inT = at(day, 7, int(0, 20)); const out = d === 0 ? null : at(day, 15, int(15, 59));
        ts.push({ org_id: orgId, user_id: t.id, kind: "work", clock_in: iso(inT), clock_out: out ? iso(out) : null, break_minutes: 30, approved: d > 7, notes: null });
      }
      const p = addr(c);
      for (let k = 0; k < 6; k++) locs.push({ org_id: orgId, user_id: t.id, lat: p.lat + k * 0.004, lng: p.lng + k * 0.003, recorded_at: iso(new Date(now.getTime() - (6 - k) * 15 * 60e3)) });
      if (t.sub) for (const j of jobs.filter((x) => x.assigned_to === t.id && x.status === "paid").slice(-12)) subBills.push({ org_id: orgId, user_id: t.id, job_id: j.id, description: `Labour — ${j.title}`, hours: int(2, 8), amount: int(2, 8) * t.rate, status: pick(["approved", "approved", "pending", "paid"]) });
    }
    if (ts.length) await w.put("timesheets", ts);
    if (locs.length && o.key !== "lapsed") await w.put("staff_locations", locs);
    if (subBills.length) await w.put("subcontractor_bills", subBills);

    // Tools & plant
    const tools: Row[] = [], toolLogs: Row[] = [];
    if (o.key !== "lapsed") for (let i = 0; i < Math.max(6, techs.length * 3); i++) {
      const id = uuid(); const kind = pick(["power tool", "test equipment", "vehicle", "ladder", "lead"]);
      tools.push({ id, org_id: orgId, name: kind === "vehicle" ? `Toyota HiLux #${i + 1}` : pick(["Makita drill kit", "Fluke multimeter", "Megger insulation tester", "Ridgid drain camera", "10m extension lead", "Gorilla 2.4m ladder", "Hilti rotary hammer", "Pipe press tool"]), kind, serial: `T${int(10000, 99999)}`, assigned_to: pick(techs).id, test_tag_due: ymd(addD(now, int(-20, 90))), calibration_due: kind === "test equipment" ? ymd(addD(now, int(-10, 200))) : null, rego: kind === "vehicle" ? `${int(100, 999)}${String.fromCharCode(65 + int(0, 25))}${String.fromCharCode(65 + int(0, 25))}${int(1, 9)}` : null, rego_due: kind === "vehicle" ? ymd(addD(now, int(5, 300))) : null, service_due: ymd(addD(now, int(-15, 180))) });
      toolLogs.push({ org_id: orgId, tool_id: id, kind: "test_tag", result: chance(0.95) ? "pass" : "fail", done_on: ymd(addD(now, -int(10, 90))), next_due: ymd(addD(now, int(-20, 90))), by_user: pick(techs).id });
    }
    if (tools.length) { await w.put("tools", tools); await w.put("tool_logs", toolLogs); }

    // Contracts, campaigns, notifications, saved filters, recurring, integrations
    const commercial = clients.filter((x) => x.tags.includes("Commercial"));
    if (commercial.length) await w.put("contracts", commercial.slice(0, 6).map((cl, i) => ({ org_id: orgId, client_id: cl.id, title: pick(["Annual maintenance agreement", "Preventative maintenance contract", "Subcontract agreement"]), body: "Scope: scheduled servicing of listed assets. Term: 12 months. Response time: 4 hours for emergencies.", token: token(), status: i < 3 ? "signed" : "sent", signer_name: i < 3 ? cl.contact_name : null, signed_at: i < 3 ? iso(addD(now, -int(10, 300))) : null })));
    await w.put("campaigns", [
      { org_id: orgId, name: "Winter heater service reminder", channel: "email", audience: "all", months_since: 12, subject: "Time for your heater service?", body: "Hi {client}, winter's coming — book your service before the rush.", sent_count: int(40, 200), last_run: iso(addD(now, -150)) },
      { org_id: orgId, name: "Summer A/C tune-up", channel: "sms", audience: "all", months_since: 9, body: "Beat the heat: A/C service from $149. Reply YES to book.", sent_count: int(40, 200), last_run: iso(addD(now, -20)) },
      { org_id: orgId, name: "VIP thank-you", channel: "email", audience: "tag", tag: "VIP", subject: "Thanks for being a VIP", body: "Enjoy 10% off your next job.", sent_count: int(5, 20), last_run: iso(addD(now, -60)) },
    ]);
    await w.put("notifications", [
      { org_id: orgId, user_id: null, title: "New job request", body: "Booking from the website", link: "/requests", created_at: iso(addD(now, -0.1)) },
      { org_id: orgId, user_id: null, title: "Quote accepted", body: "Client accepted online", link: "/quotes", created_at: iso(addD(now, -0.5)) },
      { org_id: orgId, user_id: null, title: "Invoice overdue", body: "3 invoices are now 30+ days overdue", link: "/invoices", created_at: iso(addD(now, -1)) },
      ...techs.slice(0, 5).map((t) => ({ org_id: orgId, user_id: t.id, title: "New job assigned", body: "Check My Day for details", link: "/my-day", created_at: iso(addD(now, -0.2)) })),
    ]);
    await w.put("saved_filters", [{ org_id: orgId, user_id: ownerId, list: "jobs", name: "Unpaid this month", params: { status: "invoiced" } }, { org_id: orgId, user_id: ownerId, list: "invoices", name: "Overdue", params: { status: "sent" } }]);
    const recurringJobs = jobs.filter((j) => j.status === "paid").slice(0, 5);
    if (recurringJobs.length) await w.put("recurring_rules", recurringJobs.map((j) => ({ org_id: orgId, job_id: j.id, unit: "month", every: pick([3, 6, 12]), next_date: ymd(addD(now, int(5, 90))), active: true })));
    await w.put("integration_connections", [{ org_id: orgId, provider: "xero", status: o.key === "business" ? "connected" : "disconnected", tenant_name: o.key === "business" ? "Summit Trade Group Pty Ltd (demo)" : null, last_sync_at: o.key === "business" ? iso(addD(now, -0.05)) : null, auto_sync: true }]);
    if (o.key === "business") await w.put("sync_jobs", invoices.slice(-25).map((inv, i) => ({ org_id: orgId, provider: "xero", entity: "invoice", record_id: inv.id, status: i === 3 ? "failed" : "done", external_id: i === 3 ? null : `XERO-${int(100000, 999999)}`, error: i === 3 ? "Contact name is required (demo example)" : null, attempts: 1, created_at: inv.created_at, done_at: inv.created_at })));
    await w.put("payment_accounts", [{ org_id: orgId, provider: "stripe", status: o.key === "business" ? "connected" : "not_connected", display_name: o.key === "business" ? "Summit Trade Group (demo Stripe)" : null, account_ref: o.key === "business" ? "acct_demo123" : null }]);
    // Payment/feedback triggers raised one alert per historic record; keep only the last week.
    await db.from("notifications").delete().eq("org_id", orgId).lt("created_at", iso(addD(now, -7)));
    if (o.key === "pro") await w.put("invitations", [{ org_id: orgId, email: `new.tech@${DEMO_DOMAIN}`, role: "staff", token: token(), invited_by: ownerId, expires_at: iso(addD(now, 6)) }]);
  }
  return { rows: w.rows };
}

/** Logins for the demo document. */
export function demoLogins() {
  const out: { business: string; plan: string; name: string; role: string; email: string }[] = [];
  for (const o of ORGS) for (const m of o.members) out.push({ business: o.name, plan: o.plan, name: m.name, role: m.sub ? "subcontractor" : m.apprentice ? "staff (apprentice)" : m.role, email: emailFor(m.key) });
  return out;
}
