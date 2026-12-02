"use client";
// Signed-in area (was routes/_authenticated/route.tsx): requires a session, then renders the AppShell
// with the active page in its <Outlet />.
import { useEffect, useState, type ReactNode } from "react";
import { useRouter } from "next/navigation";
import { AppShell } from "@/components/AppShell";
import { OutletProvider } from "@/compat/router";
import { supabase } from "@/integrations/supabase/client";

export default function AuthenticatedLayout({ children }: { children: ReactNode }) {
  const router = useRouter();
  const [ok, setOk] = useState(false);
  useEffect(() => {
    let alive = true;
    void supabase.auth.getUser().then(({ data }) => {
      if (!alive) return;
      if (!data.user) router.replace(`/auth?next=${encodeURIComponent(window.location.pathname + window.location.search)}`);
      else setOk(true);
    });
    const { data } = supabase.auth.onAuthStateChange((e) => { if (e === "SIGNED_OUT") router.replace("/auth"); });
    return () => { alive = false; data.subscription.unsubscribe(); };
  }, [router]);
  if (!ok) return null;
  return (
    <OutletProvider outlet={children}>
      <AppShell />
    </OutletProvider>
  );
}
