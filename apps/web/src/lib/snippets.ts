// Built-in message snippets (used when a business hasn't written its own) + placeholder filling.
export type Snippet = { key: string; name: string; body: string };

export const DEFAULT_SNIPPETS: Snippet[] = [
  { key: "quote_followup", name: "Quote follow-up", body: "Hi {client}, just checking you received our quote for {job}. Happy to answer any questions." },
  { key: "job_complete", name: "Job complete – invoice attached", body: "Hi {client}, we've finished {job} at {address}. Your invoice is on its way — thanks for choosing us!" },
  { key: "no_access", name: "Unable to access site", body: "Hi {client}, {tech} is at {address} but can't get access. Please call us back so we can finish today." },
  { key: "awaiting_materials", name: "Awaiting materials", body: "Hi {client}, we're waiting on parts for {job}. We'll be in touch as soon as they arrive to book you in." },
  { key: "running_late", name: "Running late", body: "Hi {client}, {tech} is running about 20 minutes late. Sorry for the wait!" },
  { key: "on_my_way", name: "On my way", body: "Hi {client}, {tech} is on the way to {address}." },
];

export function fillSnippet(body: string, v: { client?: string | null | undefined; tech?: string | null | undefined; address?: string | null | undefined; job?: string | null | undefined }) {
  return body
    .replaceAll("{client}", (v.client ?? "there").split(" ")[0] || "there")
    .replaceAll("{tech}", v.tech ?? "our technician")
    .replaceAll("{address}", v.address ?? "your property")
    .replaceAll("{job}", v.job ?? "your job");
}
