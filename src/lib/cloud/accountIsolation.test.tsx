import { describe, expect, it, vi } from "vitest";
import { renderHook, waitFor } from "@testing-library/react";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import type { ReactNode } from "react";

const mocks = vi.hoisted(() => ({ listBackups: vi.fn(), uploadBackup: vi.fn(), getBackup: vi.fn(), deleteBackup: vi.fn() }));
vi.mock("./backups.functions", () => mocks);
vi.mock("@tanstack/react-start", () => ({ useServerFn: <T,>(fn: T) => fn }));
import { useCloudBackups } from "./useCloudBackups";

describe("account-scoped cloud lists", () => {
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