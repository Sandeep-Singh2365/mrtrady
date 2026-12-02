// Minimal transactional email for auth messages. Uses Resend when RESEND_API_KEY is set, otherwise logs (dev).
export async function sendEmail(to: string, subject: string, text: string) {
  const key = process.env["RESEND_API_KEY"];
  const from = process.env["EMAIL_FROM"] ?? "Mr Trady <no-reply@mrtrady.com>";
  if (!key) {
    console.log(`[email:dev] to=${to} subject="${subject}"\n${text}`);
    return;
  }
  const r = await fetch("https://api.resend.com/emails", {
    method: "POST",
    headers: { Authorization: `Bearer ${key}`, "Content-Type": "application/json" },
    body: JSON.stringify({ from, to, subject, text }),
  });
  if (!r.ok) console.error(`[email] Resend failed ${r.status}: ${await r.text()}`);
}
