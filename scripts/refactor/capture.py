"""
Characterization capture: loads every screen of a running app with a frozen browser clock and saves, per screen,
the visible text, a screenshot, page errors and failed API calls. Run it before and after a refactor on the same
data (scripts/refactor/reset-run-db.sh), then compare with compare.py.

  python3 -I scripts/refactor/capture.py http://localhost:3000 /tmp/capture-before [ids.json]

Signs in as the demo owner, office and technician accounts (local password from CAPTURE_PASSWORD).
Record ids for detail screens are looked up once and written to ids.json so the "after" run uses the same ones.
"""
import json, os, re, sys, time
from pathlib import Path
from playwright.sync_api import sync_playwright

BASE, OUT = sys.argv[1], Path(sys.argv[2])
IDS_FILE = Path(sys.argv[3]) if len(sys.argv) > 3 else OUT / "ids.json"
PASSWORD = os.environ.get("CAPTURE_PASSWORD", "local-test-pass-1")
FROZEN = "2026-12-04T09:30:00+10:00"     # Brisbane morning, same for every run
OUT.mkdir(parents=True, exist_ok=True)

APP = ["/dashboard", "/accounting", "/activity", "/billing", "/calendar", "/campaigns", "/catalog", "/certificates",
       "/clients", "/clients/{client}", "/contracts", "/customise", "/dispatch", "/divisions", "/forms", "/group", "/help",
       "/hub", "/inbox", "/integrations", "/inventory", "/invoices", "/invoices/{invoice}", "/items", "/jobs", "/jobs/{job}",
       "/jobs/{job}/report", "/manage", "/map", "/memberships", "/messages", "/my-day", "/onboarding", "/payroll", "/platform",
       "/preferences", "/price-files", "/projects", "/purchase-orders", "/quality", "/quotes", "/quotes/{quote}", "/reports",
       "/requests", "/routes", "/scan", "/search?q=smith", "/security", "/service-plans", "/settings", "/setup", "/staff",
       "/subcontractor-bills", "/tax-reports", "/timesheets", "/tools"]
PUBLIC = ["/", "/about", "/auth", "/blog", "/book", "/compare", "/contact", "/features", "/industries", "/pricing", "/privacy",
          "/terms", "/portal/{portal_token}", "/q/{share_token}", "/track/{track_token}", "/feedback/{feedback_token}",
          "/sign/{contract_token}", "/hub/{hub_token}"]
ROLES = {"owner": "owner@demo.mrtrady.com.au", "office": "pro-office@demo.mrtrady.com.au", "tech": "pro-tech1@demo.mrtrady.com.au"}
ROLE_PAGES = {"owner": APP, "office": ["/dashboard", "/jobs", "/jobs/{job}", "/quotes", "/invoices", "/clients", "/calendar", "/staff"],
              "tech": ["/my-day", "/jobs", "/jobs/{job}", "/timesheets", "/calendar", "/tools"]}

def settle(page):
    try: page.wait_for_load_state("networkidle", timeout=15000)
    except Exception: pass
    page.wait_for_timeout(int(os.environ.get("CAPTURE_SETTLE_MS", "1200")))
    try: page.wait_for_load_state("networkidle", timeout=8000)
    except Exception: pass

def visible_text(page):
    txt = page.evaluate("() => document.body ? document.body.innerText : ''")
    return re.sub(r"[ \t]+", " ", txt).strip()

ONLY = [x for x in os.environ.get("CAPTURE_ONLY", "").split(",") if x]

def capture(ctx, role, path, results):
    if ONLY and f"{role} {path}" not in ONLY and path not in ONLY: return
    page = ctx.new_page()
    errors, failed = [], []
    page.on("pageerror", lambda e: errors.append(str(e)[:300]))
    page.on("response", lambda r: failed.append(f"{r.status} {r.request.method} {r.url.split('?')[0].replace(BASE, '')}")
            if "/api/" in r.url and r.status >= 500 else None)
    page.clock.install(time=FROZEN)
    t0 = time.time()
    try:
        page.goto(BASE + path, wait_until="domcontentloaded", timeout=45000)
        settle(page)
    except Exception as e:
        errors.append("NAVIGATION " + str(e)[:200])
    key = f"{role}{path}".replace("/", "__").replace("?", "_q_").replace("=", "-")
    page.screenshot(path=str(OUT / f"{key}.png"), full_page=True)
    results[f"{role} {path}"] = {"url": page.url.replace(BASE, ""), "text": visible_text(page), "errors": errors,
                                 "server_errors": failed, "ms": int((time.time() - t0) * 1000)}
    page.close()

def login(ctx, email):
    r = ctx.request.post(BASE + "/api/auth/token", data={"email": email, "password": PASSWORD}, headers={"x-mt-client": "capture"})
    if not r.ok: raise SystemExit(f"login failed for {email}: {r.status} {r.text()[:200]}")

def lookup_ids(ctx):
    if IDS_FILE.exists(): return json.loads(IDS_FILE.read_text())
    ids = json.loads(os.environ["CAPTURE_IDS"])   # tokens + ids from the database (see run script)
    IDS_FILE.write_text(json.dumps(ids, indent=1))
    return ids

with sync_playwright() as p:
    browser = p.chromium.launch(executable_path=os.environ.get("CHROME", "/usr/bin/google-chrome"))
    results = {}
    anon = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-AU", timezone_id="Australia/Brisbane")
    ids = lookup_ids(anon)
    for path in PUBLIC: capture(anon, "public", path.format(**ids), results)
    anon.close()
    for role, email in ROLES.items():
        ctx = browser.new_context(viewport={"width": 1366, "height": 900}, locale="en-AU", timezone_id="Australia/Brisbane")
        login(ctx, email)
        for path in ROLE_PAGES[role]: capture(ctx, role, path.format(**ids), results)
        ctx.close()
    browser.close()
(OUT / "results.json").write_text(json.dumps(results, indent=1, ensure_ascii=False))
bad = {k: v for k, v in results.items() if v["errors"] or v["server_errors"]}
print(f"captured {len(results)} screens -> {OUT}; with errors: {len(bad)}")
for k, v in bad.items(): print("  ", k, (v["errors"] + v["server_errors"])[:2])
