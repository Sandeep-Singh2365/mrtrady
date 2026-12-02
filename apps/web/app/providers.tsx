"use client";
// Same behaviour as the original RootComponent: query cache, auth-change refresh, toasts, "Powered by" on customer pages.
import { QueryClientProvider } from "@tanstack/react-query";
import { useEffect, type ReactNode } from "react";
import { queryClient } from "@/compat/query-client";
import { usePathname } from "next/navigation";
import { useRouter } from "@/compat/router";
import { supabase } from "@/integrations/supabase/client";
import { Toaster } from "@/components/ui/sonner";
import { PoweredBy } from "@/components/PoweredBy";

export function Providers({ children }: { children: ReactNode }) {
  const router = useRouter();
  const path = usePathname() ?? "/";
  const customerPage = /^\/(q|portal|track|feedback|sign|hub)\/|^\/book(\/|$)/.test(path);

  useEffect(() => {
    const { data } = supabase.auth.onAuthStateChange((event) => {
      if (event !== "SIGNED_IN" && event !== "SIGNED_OUT" && event !== "USER_UPDATED") return;
      void router.invalidate();
      if (event !== "SIGNED_OUT") void queryClient.invalidateQueries();
      else queryClient.clear();
    });
    return () => { data.subscription.unsubscribe(); };
  }, []); // eslint-disable-line react-hooks/exhaustive-deps

  return (
    <QueryClientProvider client={queryClient}>
      {children}
      {customerPage && <PoweredBy />}
      <Toaster richColors position="top-right" />
    </QueryClientProvider>
  );
}
