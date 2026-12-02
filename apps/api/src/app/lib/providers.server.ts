// Provider registry: each outside service is a plug-in behind one shared interface.
// Add a provider by registering an adapter here — callers never switch on provider names.
import { sendEmail, sendSms } from "./integrations.server";

export type SendResult = { ok: true; id?: string } | { ok: false; reason: string };
export interface MessageChannel { id: "email" | "sms"; send(to: string, subject: string, body: string): Promise<SendResult> }

const CHANNELS: Record<string, MessageChannel> = {
  email: { id: "email", send: (to, subject, body) => sendEmail(to, subject, body) },
  sms: { id: "sms", send: (to, _subject, body) => sendSms(to, body) },
};

export function channelFor(id: string): MessageChannel | null {
  return CHANNELS[id] ?? null;
}
export const channelIds = () => Object.keys(CHANNELS);

// ---------- Voice calling (two-way, recorded) ----------
export type CallResult = { ok: true; sid: string } | { ok: false; reason: string };
export interface VoiceProvider { id: string; configured(): boolean; bridge(o: { techPhone: string; clientPhone: string; record: boolean; statusUrl: string }): Promise<CallResult> }

const env = (k: string) => process.env[k] ?? "";
const xml = (s: string) => s.replace(/[<>&"']/g, (c) => ({ "<": "&lt;", ">": "&gt;", "&": "&amp;", '"': "&quot;", "'": "&apos;" })[c]!);

/** Twilio "click to call": rings the tech first, then connects the client (caller ID = business number) and records both sides. */
const twilioVoice: VoiceProvider = {
  id: "twilio",
  configured: () => !!(env("TWILIO_ACCOUNT_SID") && env("TWILIO_AUTH_TOKEN") && (env("TWILIO_VOICE_FROM") || env("TWILIO_FROM"))),
  async bridge({ techPhone, clientPhone, record, statusUrl }) {
    const sid = env("TWILIO_ACCOUNT_SID");
    const from = env("TWILIO_VOICE_FROM") || env("TWILIO_FROM");
    const twiml = `<Response><Say voice="alice">Connecting your call.</Say><Dial callerId="${xml(from)}"${record ? ` record="record-from-answer-dual" recordingStatusCallback="${xml(statusUrl)}"` : ""}><Number>${xml(clientPhone)}</Number></Dial></Response>`;
    const r = await fetch(`https://api.twilio.com/2010-04-01/Accounts/${sid}/Calls.json`, {
      method: "POST",
      headers: { Authorization: `Basic ${btoa(`${sid}:${env("TWILIO_AUTH_TOKEN")}`)}`, "Content-Type": "application/x-www-form-urlencoded" },
      body: new URLSearchParams({ To: techPhone, From: from, Twiml: twiml }),
    });
    const body = await r.text();
    if (!r.ok) return { ok: false, reason: `Call failed [${r.status}]` };
    return { ok: true, sid: JSON.parse(body).sid };
  },
};

const VOICE: Record<string, VoiceProvider> = { twilio: twilioVoice };
export const voiceProvider = (): VoiceProvider | null => Object.values(VOICE).find((v) => v.configured()) ?? null;
