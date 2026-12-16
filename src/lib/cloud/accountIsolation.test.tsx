import { describe, expect, it, vi } from "vitest";
import { act, renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({ listBackups: vi.fn(), uploadBackup: vi.fn(), getBackup: vi.fn(), deleteBackup: vi.fn() }));
vi.mock("./backups.functions", () => mocks);
vi.mock("@tanstack/react-start", () => ({ useServerFn: <T,>(fn: T) => fn }));
import { useCloudBackups } from "./useCloudBackups";
import { useRestoreBackup } from "./useCloudBackups";
import { financeStore } from "@/lib/finance/store";
import { exampleBackup } from "@/lib/finance/backup";

describe("account-scoped cloud lists", () => {
  it("does not replace newer device edits when a restore finishes late", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    let resolve: ((value: { backup: { id: string }; payload: typeof exampleBackup }) => void) | undefined;
    mocks.getBackup.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const { result } = renderHook(() => useRestoreBackup(), { wrapper });
    let pending: Promise<unknown> | undefined;
    act(() => { pending = result.current.mutateAsync("test-backup"); });
    await waitFor(() => expect(resolve).toBeDefined());
    financeStore.setCurrency("EUR");
    const before = financeStore.getState();
    resolve?.({ backup: { id: "test-backup" }, payload: exampleBackup });
    await expect(pending).rejects.toThrow(/Device data changed/);
    expect(financeStore.getState()).toBe(before);
    client.clear();
  });

  it("rejects a late restore after edits revert to identical contents", async () => {
    const client = new QueryClient({ defaultOptions: { mutations: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    let resolve: ((value: { backup: { id: string }; payload: typeof exampleBackup }) => void) | undefined;
    mocks.getBackup.mockImplementationOnce(() => new Promise((done) => { resolve = done; }));
    const { result } = renderHook(() => useRestoreBackup(), { wrapper });
    const before = financeStore.getState();
    let pending: Promise<unknown> | undefined;
    act(() => { pending = result.current.mutateAsync("test-backup"); });
    await waitFor(() => expect(resolve).toBeDefined());
    financeStore.setCurrency(before.currency === "EUR" ? "USD" : "EUR");
    financeStore.setCurrency(before.currency);
    resolve?.({ backup: { id: "test-backup" }, payload: exampleBackup });
    await expect(pending).rejects.toThrow(/Device data changed/);
    expect(financeStore.getState()).toEqual(before);
    client.clear();
  });

  it("does not reuse the previous account's list after switching identity", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    mocks.listBackups.mockResolvedValueOnce([{ id: "account-a-backup" }]).mockImplementationOnce(() => new Promise(() => {}));
    const { result, rerender } = renderHook(({ accountId }) => useCloudBackups(true, accountId), { initialProps: { accountId: "account-a" }, wrapper });
    await waitFor(() => expect(result.current.data).toEqual([{ id: "account-a-backup" }]));
    rerender({ accountId: "account-b" });
    expect(result.current.data).toBeUndefined();
    await waitFor(() => expect(client.getQueryData(["cloud-backups", "account-a"])).toBeUndefined());
    client.clear();
  });

  it("hides cached labels immediately on sign-out", async () => {
    const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
    const wrapper = ({ children }: { children: ReactNode }) => <QueryClientProvider client={client}>{children}</QueryClientProvider>;
    mocks.listBackups.mockResolvedValue([{ id: "first-account-backup" }]);
    const { result, rerender } = renderHook(({ signedIn }) => useCloudBackups(signedIn), { initialProps: { signedIn: true }, wrapper });
    await waitFor(() => expect(result.current.isSuccess).toBe(true));
    rerender({ signedIn: false });
    expect(result.current.data).toBeUndefined();
    client.clear();
  });
});