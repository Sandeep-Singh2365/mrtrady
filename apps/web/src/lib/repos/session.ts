// session: runs on the API (apps/api/src/modules/session/session.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/session/session.repository";
import { auth } from "@/lib/api/auth";

export const sessionRepo = {
  mfaState: () => Promise.all([auth.mfa.getAuthenticatorAssuranceLevel(), auth.mfa.listFactors()]),
  signOut: () => auth.signOut(),
};
export const platformPublicRepo = remote<typeof Server.platformPublicRepo>("platformPublic");
