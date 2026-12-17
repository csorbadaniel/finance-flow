import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query";
import { useServerFn } from "@tanstack/react-start";
import { useEffect } from "react";
import { getAuthSnapshot } from "@/lib/auth/sessionStore";
import { withRequestDeadline } from "@/lib/requests";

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
  const query = useQuery({
    queryKey: [...cloudBackupsKey, scope],
    queryFn: ({ signal }) => withRequestDeadline(list({ signal }), {
      signal,
      message: "The backup list took too long to load. Check your connection and try again.",
    }),
    enabled: isAuthenticated && scope !== null,
    retry: false,
  });
  return { ...query, data: isAuthenticated ? query.data : undefined };
}

function assertSameAccount(revision: number): void {
  if (getAuthSnapshot().revision !== revision) throw new Error("Your account changed while this request was running. Device data is unchanged. Check your current account's backups before trying again.");
}

/** Reconcile only the originating session after a mutation actually settles, including lost responses. */
function refreshAfterSettlement(request: PromiseLike<unknown>, revision: number, client: QueryClient): void {
  const refresh = () => {
    if (getAuthSnapshot().revision === revision) void client.invalidateQueries({ queryKey: cloudBackupsKey });
  };
  void Promise.resolve(request).then(refresh, refresh);
}

/** Packs the current device data into a parcel and drops it off. */
export function useUploadBackup() {
  const upload = useServerFn(uploadBackup);
  const queryClient = useQueryClient();
  return useMutation({
    retry: false,
    mutationFn: async (deviceLabel?: string) => {
      const revision = getAuthSnapshot().revision;
      const { categories, purses, transactions, currency } = financeStore.getState();
      const payload: BackupData = { categories, purses, transactions, currency };
      const request = upload({ data: { payload, ...(deviceLabel ? { deviceLabel } : {}) } });
      refreshAfterSettlement(request, revision, queryClient);
      const result = await withRequestDeadline(request, {
        message: "We couldn't confirm whether the backup was saved. Check the backup list before trying again; device data is unchanged.",
      });
      assertSameAccount(revision);
      return result;
    },
  });
}

/** Fetches a server-validated parcel and replaces device data with it. */
export function useRestoreBackup() {
  const fetchBackup = useServerFn(getBackup);
  return useMutation({
    retry: false,
    mutationFn: async (id: string) => {
      const revision = getAuthSnapshot().revision;
      const deviceRevision = financeStore.getRevision();
      const { backup, payload } = await withRequestDeadline(fetchBackup({ data: { id } }), {
        message: "The backup took too long to load. Device data is unchanged. Check your connection and try again.",
      });
      assertSameAccount(revision);
      if (financeStore.getRevision() !== deviceRevision) throw new Error("Device data changed while the backup was loading. It wasn't replaced. Review your records and try restoring again.");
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
    retry: false,
    mutationFn: async (id: string) => {
      const revision = getAuthSnapshot().revision;
      const request = remove({ data: { id } });
      refreshAfterSettlement(request, revision, queryClient);
      const result = await withRequestDeadline(request, {
        message: "We couldn't confirm whether the backup was deleted. Check the backup list before trying again; device data is unchanged.",
      });
      assertSameAccount(revision);
      return result;
    },
  });
}
