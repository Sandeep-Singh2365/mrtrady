// Tap to Pay on iPhone / Android through the phone app's Stripe Terminal plugin
// (@capacitor-community/stripe-terminal). Only present inside the native app builds.
type Plugin = {
  initialize(o: { isTest?: boolean; tokenProviderEndpoint?: string }): Promise<void>;
  setConnectionToken?(o: { token: string }): Promise<void>;
  discoverReaders(o: { type: string; locationId?: string }): Promise<{ readers: unknown[] }>;
  connectReader(o: { reader: unknown }): Promise<void>;
  collectPaymentMethod(o: { paymentIntent: string }): Promise<void>;
  confirmPaymentIntent(): Promise<void>;
};

export function tapToPayPlugin(): Plugin | null {
  if (typeof window === "undefined") return null;
  const w = window as unknown as { Capacitor?: { Plugins?: Record<string, unknown> } };
  return (w.Capacitor?.Plugins?.["StripeTerminal"] as Plugin | undefined) ?? null;
}

/** Runs the contactless collection on this phone. Resolves once the card has been tapped and confirmed. */
export async function collectOnPhone(p: Plugin, s: { clientSecret: string; connectionToken: string; locationId: string | null }) {
  await p.initialize({});
  await p.setConnectionToken?.({ token: s.connectionToken });
  const { readers } = await p.discoverReaders({ type: "tap-to-pay", ...(s.locationId ? { locationId: s.locationId } : {}) });
  if (!readers?.length) throw new Error("This phone can't use Tap to Pay (needs an iPhone XS or newer, or an Android phone with NFC)");
  await p.connectReader({ reader: readers[0] });
  await p.collectPaymentMethod({ paymentIntent: s.clientSecret });
  await p.confirmPaymentIntent();
}
