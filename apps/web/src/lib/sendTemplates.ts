// Default wording for "Send" (email / SMS / share) of every customer-facing document. Pure + tested.
export type SendKind = "quote" | "invoice" | "job" | "booking" | "invite" | "portal" | "receipt" | "statement" | "payment";

export const BRAND_FOOTER = "Sent with Mr Trady — job management for trades · mrtrady.com";

export type SendContext = { kind: SendKind; clientName?: string | null | undefined; businessName?: string | null | undefined; number?: string | null | undefined; total?: string | null | undefined; link: string; due?: string | null | undefined };

const LABEL: Record<SendKind, string> = {
  quote: "quote", invoice: "invoice", job: "job sheet", booking: "booking confirmation", invite: "invitation",
  portal: "customer portal", receipt: "receipt", statement: "statement", payment: "payment link",
};

export function sendSubject(c: SendContext) {
  const biz = c.businessName || "Your tradie";
  const n = c.number ? ` ${c.number}` : "";
  if (c.kind === "invite") return `${biz} invited you to Mr Trady`;
  return `${biz} — ${LABEL[c.kind].replace(/^./, (m) => m.toUpperCase())}${n}`;
}

export function sendBody(c: SendContext, channel: "email" | "sms") {
  const hi = `Hi${c.clientName ? ` ${c.clientName.split(" ")[0]}` : ""},`;
  const biz = c.businessName || "us";
  const n = c.number ? ` ${c.number}` : "";
  const amt = c.total ? ` for ${c.total}` : "";
  const lines: Record<SendKind, string> = {
    quote: `here is your quote${n}${amt} from ${biz}. View, ask a question, or accept and sign online:`,
    invoice: `here is your invoice${n}${amt} from ${biz}${c.due ? `, due ${c.due}` : ""}. View and pay online:`,
    job: `here are the details for job${n} with ${biz}:`,
    booking: `thanks for booking with ${biz}. Your booking${n} is confirmed — details here:`,
    invite: `you've been invited to join ${biz} on Mr Trady. Accept your invitation here:`,
    portal: `you can see your quotes, jobs and invoices with ${biz} any time here:`,
    receipt: `thanks for your payment${amt} to ${biz}. Your receipt:`,
    statement: `here is your account statement from ${biz}:`,
    payment: `you can pay${amt} to ${biz} securely online here:`,
  };
  const main = `${hi} ${lines[c.kind]} ${c.link}`;
  return channel === "sms" ? `${main}\n— ${biz} via Mr Trady` : `${main}\n\nThanks,\n${c.businessName || ""}\n\n${BRAND_FOOTER}`;
}

/** Fallback when no email/SMS provider is set up: open the phone's own mail / messages app. */
export function deviceLink(channel: "email" | "sms", to: string, subject: string, body: string) {
  if (channel === "email") return `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`;
  return `sms:${to.replace(/[^\d+]/g, "")}?&body=${encodeURIComponent(body)}`;
}
