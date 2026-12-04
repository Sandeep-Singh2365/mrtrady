// fieldWork: runs on the API (apps/api/src/modules/fieldWork/fieldWork.repository.ts); this file is the typed browser side.
import { remote } from "@/lib/api/rpc";
import type * as Server from "@/lib/api/contracts/modules/fieldWork/fieldWork.repository";
import { files } from "@/lib/api/files";
import type { TablesInsert, TablesUpdate } from "@mrtrady/domain/database.types";

export const storageRepo = {
  upload: (path: string, body: Blob | File, opts?: { contentType?: string }) => files.from("job-files").upload(path, body, opts),
  signed: (path: string, secs = 600) => files.from("job-files").createSignedUrl(path, secs),
};
export const jobDetailRepo = remote<typeof Server.jobDetailRepo>("jobDetail");
export const materialsRepo = remote<typeof Server.materialsRepo>("materials");
export const attachmentsRepo = remote<typeof Server.attachmentsRepo>("attachments");
export const jobFormsRepo = remote<typeof Server.jobFormsRepo>("jobForms");
export const expensesRepo = remote<typeof Server.expensesRepo>("expenses");
export const recurringRepo = remote<typeof Server.recurringRepo>("recurring");
export const safetyRepo = remote<typeof Server.safetyRepo>("safety");
export const clientDetailRepo = remote<typeof Server.clientDetailRepo>("clientDetail");
export const terminalRepo = remote<typeof Server.terminalRepo>("terminal");
