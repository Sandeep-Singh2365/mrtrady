import { Link } from "@/lib/navigation";
import { Lock } from "lucide-react";
import type { ReactNode } from "react";
import { useFeatures } from "@/lib/features";
import { useMe } from "@/lib/auth";
import { Button } from "@/components/ui/button";

export function UpgradePage({ feature }: { feature: string }) {
  const { nameOf, upgradeTo } = useFeatures();
  const { data: me } = useMe();
  const plan = upgradeTo(feature);
  return (
    <div className="mx-auto max-w-lg p-10 text-center">
      <div className="mx-auto mb-4 grid h-14 w-14 place-items-center rounded-full bg-muted"><Lock className="h-6 w-6 text-primary" /></div>
      <h1 className="text-2xl font-bold">{nameOf(feature)} isn't on your plan</h1>
      <p className="mt-2 text-muted-foreground">
        {plan ? `It's included on the ${plan.name} plan and above.` : "Contact us to add it to your account."}
        {!me?.isOwner && " Ask the business owner to upgrade."}
      </p>
      {me?.isOwner && <Button asChild className="mt-6"><Link to="/billing">See plans and upgrade</Link></Button>}
    </div>
  );
}

/** Hides part of a page when the business's plan doesn't include the feature. */
export function FeatureGate({ feature, children, fallback = null }: { feature: string; children: ReactNode; fallback?: ReactNode }) {
  const { has } = useFeatures();
  return <>{has(feature) ? children : fallback}</>;
}
