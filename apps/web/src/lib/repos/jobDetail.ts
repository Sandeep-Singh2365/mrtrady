// jobDetail: runs on the API (apps/api/src/modules/jobDetail/jobDetail.repository.ts); this file is the typed browser side.
import { remote, withLocal } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/jobDetail/jobDetail.repository";
import { files } from "@/lib/api/files";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

export const jobScreenRepo = withLocal(remote<typeof Server.jobScreenRepo>("jobScreen"), {
  // Browser-side: these use the session (auth) or upload files.
  uploadFile: (path: string, blob: Blob, contentType: string) => files.from("job-files").upload(path, blob, { contentType }),
});
