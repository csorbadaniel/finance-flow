import { useMutation, useQuery, useQueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { getAuthSnapshot } from "@/lib/auth/sessionStore";

import { financeStore } from "@/lib/finance/store";
import type { BackupData } from "@/lib/finance/backup";
import { deleteBackup, getBackup, listBackups, uploadBackup } from "./backups.functions";

export const cloudBackupsKey = ["cloud-backups"] as const;

/** The member's parcel list, newest first. Disabled for walk-in guests. */
export function useCloudBackups(isAuthenticated: boolean, accountId: string | null = isAuthenticated ? "current-session" : null) {
  const list = useServerFn(listBackups);
  const client = useQueryClient();
  const scope = isAuthenticated ? accountId : null;
  useEffect(() => {
    const stale = { predicate: (query: { queryKey: readonly unknown[] }) => query.queryKey[0] === cloudBackupsKey[0] && query.queryKey[1] !== scope };
    void client.cancelQueries(stale);
    client.removeQueries(stale);
  }, [client, scope]);
  const query = useQuery({ queryKey: [...cloudBackupsKey, scope], queryFn: ({ signal }) => list({ signal }), enabled: isAuthenticated && scope !== null });
  return { ...query, data: isAuthenticated ? query.data : undefined };
}

function assertSameAccount(revision: number): void {
  if (getAuthSnapshot().revision !== revision) throw new Error("Your account changed while this request was running. Device data is unchanged. Check your current account's backups before trying again.");
}

/** Packs the current device data into a parcel and drops it off. */
export function useUploadBackup() {
  const upload = useServerFn(uploadBackup);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (deviceLabel?: string) => {
      const revision = getAuthSnapshot().revision;
      const { categories, purses, transactions, currency } = financeStore.getState();
      const payload: BackupData = { categories, purses, transactions, currency };
      const result = await upload({ data: { payload, ...(deviceLabel ? { deviceLabel } : {}) } });
      assertSameAccount(revision);
      return result;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cloudBackupsKey }),
  });
}

/** Fetches a server-validated parcel and replaces device data with it. */
export function useRestoreBackup() {
  const fetchBackup = useServerFn(getBackup);
  return useMutation({
    mutationFn: async (id: string) => {
      const revision = getAuthSnapshot().revision;
      const deviceBefore = JSON.stringify(financeStore.getState());
      const { backup, payload } = await fetchBackup({ data: { id } });
      assertSameAccount(revision);
      if (JSON.stringify(financeStore.getState()) !== deviceBefore) throw new Error("Device data changed while the backup was loading. It wasn't replaced. Review your records and try restoring again.");
      financeStore.replaceData(payload);
      return backup;
    },
  });
}

/** Removes one parcel from the member's mailbox. */
export function useDeleteBackup() {
  const remove = useServerFn(deleteBackup);
  const queryClient = useQueryClient();
  return useMutation({
    mutationFn: async (id: string) => {
      const revision = getAuthSnapshot().revision;
      const result = await remove({ data: { id } });
      assertSameAccount(revision);
      return result;
    },
    onSuccess: () => queryClient.invalidateQueries({ queryKey: cloudBackupsKey }),
  });
}
