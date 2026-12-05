# Security and privacy status

Checked against the OWASP Top 10 (2021) and OWASP ASVS level 1, plus Australian Privacy Principles (Privacy Act 1988),
the Notifiable Data Breaches scheme and the NZ Privacy Act 2020. Updated 2026-12-05. Decisions behind each item:
`docs/DECISIONS.md`. Report a vulnerability: security@mrtrady.com (to be created).

## OWASP Top 10

| Risk | Status | How |
|---|---|---|
| A01 Broken access control | Done | Row-level security on every business table (RESTRICTIVE tenant policy), named operations only, storage access by the same policies; smoke test proves business A cannot read/write business B |
| A02 Cryptographic failures | Done | HTTPS only (HSTS from Vercel), bcrypt passwords, httpOnly + Secure cookies, hashed refresh tokens, secrets only in env vars |
| A03 Injection | Done | Parameterised queries (PostgREST / pg parameters), zod input validation on procedures, LIKE wildcards escaped, AI answers schema-checked and never executed |
| A04 Insecure design | Mostly | Multi-step money actions are single SQL transactions; status changes compare-and-set; AI output is draft-only. To do: written threat model |
| A05 Security misconfiguration | Done (2026-12-05) | Security headers on web and API, no framework banner, no-store on per-user responses, SVG no-script policy, internal PostgREST bound to 127.0.0.1 |
| A06 Vulnerable components | Done (2026-12-05) | Dependabot weekly, CI fails on high-severity advisories, `npm audit` = 0 |
| A07 Identification and authentication | Mostly | Rate limits, two-step codes, rotating refresh tokens, CSRF header check. To do: breached-password check, sign-in alert emails, session list with "sign out other devices" |
| A08 Software and data integrity | Mostly | Webhook signatures verified (Stripe, Paddle, Twilio), lockfile + `npm ci`. To do: require PR + green CI before `main` (branch protection) |
| A09 Logging and monitoring | Partial | `audit_log`, `ai_usage`, Vercel logs (1 h on Hobby). To do before launch: error tracking + retained logs + alerts (D-16) |
| A10 Server-side request forgery | Done | Server fetches only fixed provider URLs from env (AI, Google Places, payments); no user-supplied URLs fetched |

## Privacy (Australia / New Zealand)

| Requirement | Status |
|---|---|
| Data stored onshore (Sydney) | Done (D-02) |
| Privacy policy and terms pages | Pages exist (`/privacy`, `/terms`); legal review before launch |
| Access and correction (APP 12/13) | Business export exists (`businessExport`); self-service profile edit |
| Deletion | `account.deleteMyAccount` exists; to do: business-level deletion with retention rules for tax records (ATO: 5 years) |
| Data breach response (NDB scheme) | To do: incident runbook (who decides, notify OAIC/NZ Privacy Commissioner and affected people) |
| Marketing email consent (Spam Act 2003) | `marketing_opt_out` on clients; unsubscribe link in campaign emails to verify |
| Overseas providers (APP 8) | List sub-processors in the privacy policy: Vercel, Neon, Resend, Stripe/Paddle, Twilio, AI providers |

## Before launch (security)
1. Error tracking + log retention + uptime alerts (D-16).
2. Branch protection on `main`: PR required, CI green.
3. Rotate secrets that appeared in chat transcripts: Neon owner password, Resend key, Vercel bypass secret.
4. Neon paid plan for longer point-in-time restore (Free keeps 6 hours) and a tested restore.
5. Breached-password check; sign-in alert emails.
6. OWASP ZAP baseline scan against staging; fix findings.
7. Incident and breach-notification runbook.
8. Remove test data from live (D-15).
