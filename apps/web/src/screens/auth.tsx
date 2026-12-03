import { createFileRoute, useNavigate } from "@/compat/router";
import { useEffect, useRef, useState } from "react";
import { toast } from "@/lib/toast";
import { supabase } from "@/integrations/supabase/client";
import { startDemoSession } from "@/lib/demo.functions";
import { useQueryClient } from "@tanstack/react-query";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";

export const Route = createFileRoute("/auth")({
  validateSearch: (s: Record<string, unknown>): { invite?: string; signup?: boolean } => {
    const o: { invite?: string; signup?: boolean } = {};
    if (typeof s["invite"] === "string" && /^[a-f0-9]{32}$/.test(s["invite"])) o.invite = s["invite"];
    if (s["signup"] === true || s["signup"] === "1" || s["signup"] === 1 || s["signup"] === "true") o.signup = true;
    return o;
  },
  head: () => ({
    meta: [
      { title: "Sign in — Mr Trady" },
      { name: "description", content: "Sign in to your Mr Trady workspace." },
      { property: "og:title", content: "Sign in — Mr Trady" },
      { property: "og:description", content: "Sign in to your Mr Trady workspace." },
    ],
  }),
  component: AuthPage,
});

function AuthPage() {
  const queryClient = useQueryClient();
  const navigate = useNavigate();
  const search = Route.useSearch();
  const [mode, setMode] = useState<"in" | "up">(search.invite || search.signup ? "up" : "in");
  useEffect(() => { if (search.invite) localStorage.setItem("mt_invite", search.invite); }, [search.invite]);
  // After sign-in: invite → onboarding, otherwise the page the person chose in My preferences.
  const home = async () => {
    if (localStorage.getItem("mt_invite")) return "/onboarding" as "/dashboard";
    const { data: u } = await supabase.auth.getUser();
    if (!u.user) return "/dashboard" as const;
    const { data } = await supabase.from("user_preferences").select("landing").eq("user_id", u.user.id).maybeSingle();
    const l = data?.landing;
    return (l && /^\/[a-z0-9\-/]*$/.test(l) ? l : "/dashboard") as "/dashboard";
  };
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [name, setName] = useState("");
  const [busy, setBusy] = useState(false);
  const [demoAsk, setDemoAsk] = useState(false);
  const [demoLoading, setDemoLoading] = useState(false);
  const [mfa, setMfa] = useState<string | null>(null);
  const [forgot, setForgot] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [code, setCode] = useState("");

  async function needsCode() {
    const { data } = await supabase.auth.mfa.getAuthenticatorAssuranceLevel();
    if (data?.nextLevel === "aal2" && data.currentLevel !== "aal2") {
      const f = (await supabase.auth.mfa.listFactors()).data?.totp.find((x) => x.status === "verified");
      if (f) { setMfa(f.id); return true; }
    }
    return false;
  }
  useEffect(() => { supabase.auth.getSession().then(({ data }) => { if (data.session) needsCode(); }); }, []);
  // Links from the new API: Google sign-in return, email confirmation and password recovery.
  useEffect(() => {
    const q = new URLSearchParams(window.location.search);
    const confirm = q.get("confirm"), recovery = q.get("recovery"), magic = q.get("magiclink");
    if (q.get("oauth") === "done") { void home().then((to) => navigate({ to })); return; }
    if (q.get("oauth_error")) { toast.error(q.get("oauth_error")!); return; }
    const token = confirm ?? magic ?? recovery;
    if (!token) return;
    void supabase.auth.verifyOtp({ token_hash: token, type: recovery ? "recovery" : "magiclink" }).then(async ({ error }) => {
      if (error) { toast.error(error.message); return; }
      if (recovery) { toast.success("Signed in — set a new password below"); navigate({ to: "/security", hash: "password" }); return; }
      navigate({ to: await home() });
    });
  }, []); // eslint-disable-line react-hooks/exhaustive-deps
  async function verify(e: React.FormEvent) {
    e.preventDefault();
    const { error } = await supabase.auth.mfa.challengeAndVerify({ factorId: mfa!, code: code.trim() });
    if (error) { toast.error("That code didn't match"); return; }
    navigate({ to: await home() });
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      if (mode === "in") {
        const { error } = await supabase.auth.signInWithPassword({ email, password });
        if (error) throw error;
        if (await needsCode()) return;
        navigate({ to: await home() });
      } else {
        const { error } = await supabase.auth.signUp({
          email,
          password,
          options: { emailRedirectTo: window.location.origin, data: { full_name: name } },
        });
        if (error) throw error;
        toast.success("Check your email to confirm your account.");
        setMode("in");
      }
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }

  async function sendReset(e: React.FormEvent) {
    e.preventDefault();
    setBusy(true);
    try {
      const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), { redirectTo: `${window.location.origin}/auth` });
      if (error) throw error;
      setResetSent(true);
    } catch (err) {
      toast.error(err);
    } finally {
      setBusy(false);
    }
  }

  async function google() {
    // Google sign-in is handled by the API (redirects to Google and back to /auth?oauth=done).
    window.location.href = `/api/auth/oauth/google?redirect=${encodeURIComponent(window.location.origin + "/auth?oauth=done")}`;
  }

  const demoCancelled = useRef(false);
  async function demo() {
    setDemoAsk(false);
    demoCancelled.current = false;
    setBusy(true); setDemoLoading(true);
    try {
      const r = await startDemoSession();
      if (demoCancelled.current) return;
      if (!r.ok) throw new Error(r.error);
      const { error } = await supabase.auth.verifyOtp({ token_hash: r.tokenHash, type: "magiclink" });
      if (error) throw error;
      if (demoCancelled.current) { await supabase.auth.signOut(); return; }
      if (r.orgId) await supabase.rpc("switch_organization", { _org: r.orgId });
      await queryClient.invalidateQueries();
      navigate({ to: "/dashboard" });
    } catch (err) {
      if (!demoCancelled.current) toast.error(err);
    } finally {
      setBusy(false); setDemoLoading(false);
    }
  }
  function cancelDemo() { demoCancelled.current = true; setDemoLoading(false); setBusy(false); setDemoAsk(false); }

  return (
    <div className="grid min-h-screen md:grid-cols-2">
      <div className="hidden flex-col justify-between bg-sidebar p-10 text-sidebar-foreground md:flex">
        <div className="font-display text-2xl font-bold text-sidebar-accent-foreground">Mr Trady</div>
        <div>
          <h2 className="text-4xl font-bold text-sidebar-accent-foreground">
            Less paperwork.
            <br />
            <span className="text-sidebar-primary">More jobs done.</span>
          </h2>
          <p className="mt-4 max-w-sm opacity-80">
            Schedule your crew, send quotes, get paid — from the office or the van.
          </p>
        </div>
        <div className="hazard-stripe h-2 rounded" />
      </div>
      <div className="flex items-center justify-center p-6">
        {mfa ? (
          <form onSubmit={verify} className="w-full max-w-sm space-y-4">
            <h1 className="text-3xl font-bold">Enter your code</h1>
            <p className="text-sm text-muted-foreground">Open your authenticator app and type the 6-digit code for Mr Trady.</p>
            <Input inputMode="numeric" autoFocus maxLength={6} value={code} onChange={(e) => setCode(e.target.value)} aria-label="6-digit code" />
            <Button className="w-full" disabled={code.trim().length !== 6}>Verify</Button>
            <button type="button" className="w-full text-sm text-muted-foreground" onClick={async () => { await supabase.auth.signOut(); setMfa(null); }}>Use a different account</button>
          </form>
        ) : forgot ? (
          <form onSubmit={sendReset} className="w-full max-w-sm space-y-4">
            <h1 className="text-3xl font-bold">Reset your password</h1>
            {resetSent ? (
              <p className="text-sm text-muted-foreground">If <span className="font-medium text-foreground">{email.trim()}</span> has a Mr Trady account, we've sent it a link to set a new password. The link works for 1 hour.</p>
            ) : (
              <>
                <p className="text-sm text-muted-foreground">Enter your email and we'll send you a link to set a new password.</p>
                <div className="space-y-1.5">
                  <Label>Email</Label>
                  <Input type="email" autoFocus value={email} onChange={(e) => setEmail(e.target.value)} required />
                </div>
                <Button className="w-full" disabled={busy}>Send reset link</Button>
              </>
            )}
            <button type="button" className="w-full text-sm text-muted-foreground hover:text-primary" onClick={() => { setForgot(false); setResetSent(false); }}>
              Back to sign in
            </button>
          </form>
        ) : (
        <form onSubmit={submit} className="w-full max-w-sm space-y-4">
          <h1 className="text-3xl font-bold">{mode === "in" ? "Welcome back" : "Create account"}</h1>
          <Button type="button" variant="outline" className="w-full" onClick={google}>
            Continue with Google
          </Button>
          {mode === "in" && !search.invite && (
            demoLoading ? (
              <div className="flex items-center gap-2 rounded-md border bg-muted/40 p-2 text-sm">
                <span className="flex-1">Opening the demo business…</span>
                <Button type="button" size="sm" variant="ghost" onClick={cancelDemo}>Cancel</Button>
              </div>
            ) : demoAsk ? (
              <div className="space-y-2 rounded-md border bg-muted/40 p-3 text-sm" role="group" aria-label="Open demo">
                <p>Open a sample business with demo jobs, quotes and invoices? You can leave it any time.</p>
                <div className="flex gap-2">
                  <Button type="button" className="flex-1" onClick={demo}>Open demo</Button>
                  <Button type="button" variant="outline" className="flex-1" onClick={() => setDemoAsk(false)}>Not now</Button>
                </div>
              </div>
            ) : (
              <Button type="button" variant="secondary" className="w-full" disabled={busy} onClick={() => setDemoAsk(true)}>
                Explore the demo business
              </Button>
            )
          )}
          <div className="text-center text-xs text-muted-foreground">or</div>
          {mode === "up" && (
            <div className="space-y-1.5">
              <Label>Full name</Label>
              <Input value={name} onChange={(e) => setName(e.target.value)} required />
            </div>
          )}
          <div className="space-y-1.5">
            <Label>Email</Label>
            <Input type="email" value={email} onChange={(e) => setEmail(e.target.value)} required />
          </div>
          <div className="space-y-1.5">
            <div className="flex items-center justify-between">
              <Label>Password</Label>
              {mode === "in" && (
                <button type="button" className="text-xs text-muted-foreground hover:text-primary" onClick={() => setForgot(true)}>
                  Forgot password?
                </button>
              )}
            </div>
            <Input
              type="password"
              minLength={mode === "up" ? 8 : 6}
              value={password}
              onChange={(e) => setPassword(e.target.value)}
              required
            />
          </div>
          <Button className="w-full" disabled={busy}>
            {mode === "in" ? "Sign in" : "Sign up"}
          </Button>
          <button
            type="button"
            className="w-full text-sm text-muted-foreground hover:text-primary"
            onClick={() => setMode(mode === "in" ? "up" : "in")}
          >
            {mode === "in" ? "New here? Create an account" : "Have an account? Sign in"}
          </button>
          {mode === "up" && (
            <p className="text-xs text-muted-foreground">
              {search.invite ? "Sign up with the email address your invite was sent to." : "After signing up you'll set up your business (14 days free) or join your employer's."}
            </p>
          )}
        </form>
        )}
      </div>
    </div>
  );
}
