import { keys } from "@/lib/queryKeys";
import { useState } from "react";
import { useQuery } from "@tanstack/react-query";
import { useServerFn } from "@/compat/server-fn";
import { toast } from "@/lib/toast";
import { CreditCard } from "lucide-react";
import { terminalRepo } from "@/lib/repos/fieldWork";
import { Button } from "@/components/ui/button";
import { checkTerminal, sendToTerminal } from "@/lib/connections.functions";

/** Send an invoice balance to the business's paired card terminal and wait for the tap. Hidden until a terminal provider is connected. */
export function TerminalPay({ invoiceId, balance, onPaid }: { invoiceId: string; balance: number; onPaid: () => void }) {
  const send = useServerFn(sendToTerminal);
  const check = useServerFn(checkTerminal);
  const [waiting, setWaiting] = useState(false);
  const { data: accounts = [] } = useQuery({ queryKey: [keys.paymentAccounts], queryFn: async () => (await terminalRepo.accounts()).data ?? [] });
  const ready = accounts.filter((a) => a.status === "connected" && ((a.settings as Record<string, string>)?.["device_id"] || (a.settings as Record<string, string>)?.["reader_id"]));
  if (!ready.length || balance <= 0) return null;
  const go = async (provider: string) => {
    setWaiting(true);
    try {
      const { id } = await send({ data: { invoiceId, provider, amount: balance } });
      toast("Sent to the terminal — ask the client to tap their card");
      for (let i = 0; i < 60; i++) {
        await new Promise((r) => setTimeout(r, 3000));
        const { status } = await check({ data: { id } });
        if (status === "completed") { toast.success("Card payment received"); onPaid(); return; }
        if (status !== "pending") { toast.error(`Terminal payment ${status}`); return; }
      }
      toast.error("Timed out waiting for the terminal");
    } catch (e) { toast.error((e as Error).message); } finally { setWaiting(false); }
  };
  return <>{ready.map((a) => <Button key={a.provider} variant="outline" disabled={waiting} onClick={() => go(a.provider)}><CreditCard className="mr-1 h-4 w-4" />{waiting ? "Waiting for tap…" : `Card terminal (${a.provider === "square" ? "Square" : "Stripe"})`}</Button>)}</>;
}
