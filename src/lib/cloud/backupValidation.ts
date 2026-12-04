import { z } from "zod";
import { BACKUP_VERSION, type BackupData, type BackupFile } from "@/lib/finance/backup";
import { validateBackupData } from "@/lib/finance/validation";

export const MAX_BACKUP_BYTES = 5 * 1024 * 1024;
export const MAX_CLOUD_BACKUPS = 10;
export const backupIdSchema = z.object({ id: z.string().uuid() }).strict();
export const uploadBackupSchema = z.object({
  payload: z.unknown(),
  deviceLabel: z.string().trim().max(60).optional(),
}).strict();

export function validateCloudPayload(input: unknown): BackupData {
  let serialized: string | undefined;
  try { serialized = JSON.stringify(input); } catch { throw new Error("This parcel is not a valid backup."); }
  if (!serialized) throw new Error("This parcel is not a valid backup.");
  if (new TextEncoder().encode(serialized).byteLength >= MAX_BACKUP_BYTES) {
    throw new Error("Backup parcels must be smaller than 5 MB.");
  }
  try { return validateBackupData(input); }
  catch { throw new Error("This parcel contains invalid backup data or an unsupported format."); }
}

export function prepareCloudPayload(input: unknown): { payload: BackupFile; sizeBytes: number } {
  const data = validateCloudPayload(input);
  const payload: BackupFile = { ...data, version: BACKUP_VERSION, exportedAt: new Date().toISOString() };
  const sizeBytes = new TextEncoder().encode(JSON.stringify(payload)).byteLength;
  if (sizeBytes >= MAX_BACKUP_BYTES) throw new Error("Backup parcels must be smaller than 5 MB.");
  return { payload, sizeBytes };
}