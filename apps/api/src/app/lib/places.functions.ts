import { createServerFn } from "@tanstack/react-start";
import { z } from "zod";
import { requireSupabaseAuth } from "@/integrations/supabase/auth-middleware";

// Google Places API (New), called directly with a server-side key (was routed through Lovable's connector gateway).
const GATEWAY = "https://places.googleapis.com";
function creds() {
  const maps = process.env["GOOGLE_MAPS_API_KEY"];
  return maps ? { "X-Goog-Api-Key": maps, "Content-Type": "application/json" } : null;
}
async function fail(r: Response): Promise<never> {
  const body = await r.text();
  console.error(`Places request failed [${r.status}]: ${body}`);
  throw new Error(r.status === 403 ? "Google address lookup is not allowed for this key" : `Address lookup failed [${r.status}]`);
}

/** Address suggestions (AU/NZ first) for signed-in users. Returns configured:false until Google Maps is linked. */
export const placeSuggest = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { input: string; session: string; country?: string | undefined }) => z.object({ input: z.string().trim().min(3).max(200), session: z.string().uuid(), country: z.enum(["AU", "NZ"]).optional() }).parse(d))
  .handler(async ({ data }) => {
    const h = creds();
    if (!h) return { configured: false, items: [] as { id: string; text: string }[] };
    const r = await fetch(`${GATEWAY}/v1/places:autocomplete`, {
      method: "POST",
      headers: { ...h, "X-Goog-FieldMask": "suggestions.placePrediction.placeId,suggestions.placePrediction.text.text" },
      body: JSON.stringify({ input: data.input, sessionToken: data.session, includedRegionCodes: data.country ? [data.country.toLowerCase()] : ["au", "nz"] }),
    });
    if (!r.ok) await fail(r);
    const j = (await r.json()) as { suggestions?: { placePrediction?: { placeId: string; text: { text: string } } }[] };
    return { configured: true, items: (j.suggestions ?? []).flatMap((s) => (s.placePrediction ? [{ id: s.placePrediction.placeId, text: s.placePrediction.text.text }] : [])).slice(0, 6) };
  });

/** Full address + map position for the chosen suggestion. */
export const placeDetails = createServerFn({ method: "POST" })
  .middleware([requireSupabaseAuth])
  .inputValidator((d: { id: string; session: string }) => z.object({ id: z.string().min(5).max(300).regex(/^[\w-]+$/), session: z.string().uuid() }).parse(d))
  .handler(async ({ data }) => {
    const h = creds();
    if (!h) return null;
    const r = await fetch(`${GATEWAY}/v1/places/${data.id}?sessionToken=${data.session}`, { headers: { ...h, "X-Goog-FieldMask": "formattedAddress,location" } });
    if (!r.ok) await fail(r);
    const j = (await r.json()) as { formattedAddress?: string; location?: { latitude: number; longitude: number } };
    return { address: j.formattedAddress ?? "", lat: j.location?.latitude ?? null, lng: j.location?.longitude ?? null };
  });
