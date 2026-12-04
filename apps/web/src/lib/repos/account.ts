// account: runs on the API (apps/api/src/modules/account/account.repository.ts); this file is the typed browser side.
import { remote, withLocal } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/account/account.repository";
import { auth } from "@/lib/api/auth";
import { geocodeSiteLater } from "@/lib/geo";

const server = remote<typeof Server.accountRepo>("account");

export const accountRepo = withLocal(remote<typeof Server.accountRepo>("account"), {
  // Browser-side: these use the session (auth) or upload files.
  signOut: () => auth.signOut(),
  changePassword: (password: string) => auth.updateUser({ password }),
  mfaFactors: () => auth.mfa.listFactors(),
  mfaUnenroll: (factorId: string) => auth.mfa.unenroll({ factorId }),
  mfaEnroll: () => auth.mfa.enroll({ factorType: "totp", friendlyName: `Phone ${Date.now()}` }),
  mfaVerify: (factorId: string, code: string) => auth.mfa.challengeAndVerify({ factorId, code }),
  // Saved on the API, then put on the map from the browser (OpenStreetMap lookup).
  addSite: async (client_id: string, label: string, address: string) => {
    const r = await server.addSite(client_id, label, address);
    if (r.data) geocodeSiteLater(r.data.id, address);
    return r;
  },
});
