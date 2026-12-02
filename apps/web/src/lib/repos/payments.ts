import { supabase } from "@/integrations/supabase/client";
import { unwrap } from "@/lib/data";

export const paymentsRepo = {
  removePayment: async (id: string) => unwrap(await supabase.from("payments").delete().eq("id", id)),
  removeCredit: async (id: string) => unwrap(await supabase.from("credit_notes").delete().eq("id", id)),
  addCredit: async (invoiceId: string, amount: number, reason: string) => unwrap(await supabase.from("credit_notes").insert({ invoice_id: invoiceId, amount, reason: reason || null })),
};
