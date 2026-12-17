/** Synchronous local-first facade; rules and durable device writes are separate. */
import { logDeviceMutation } from "./deviceLogger";
import { getCategorySubtreeIds } from "./selectors";
import { initialFinanceState } from "./initialState";
import { nextRecordNumber, type FinanceCommand } from "./rules";
import { DeviceRecoveryError, DeviceSaveError, exportDeviceRecovery, isFinanceStorageKey, persistCommand, readDeviceState, resetDeviceData, type DeviceStatus } from "./devicePersistence";
import type { CurrencyCode } from "./currency";
import type { Category, FinanceState, Purse, Transaction, TransactionType } from "./types";
export { DeviceSaveError, DeviceRecoveryError } from "./devicePersistence";

type Listener = () => void;
export interface TransactionInput {
  type: TransactionType; amount: number; categoryId: string; purseId: string; date: string; note?: string;
}
export type TransactionPatch = Partial<Omit<Transaction, "id" | "recordNumber" | "createdAt">>;
export interface FinanceReplacement {
  categories: Category[]; purses: Purse[]; transactions: Transaction[]; currency?: CurrencyCode;
}

class FinanceStore {
  private state: FinanceState = initialFinanceState;
  private status: DeviceStatus = "ready";
  private serialized = JSON.stringify(initialFinanceState);
  private revision = 0;
  private listeners = new Set<Listener>();
  private listening = false;

  private refresh(): void {
    if (typeof window === "undefined") return;
    const loaded = readDeviceState();
    this.status = loaded.status;
    if (loaded.status !== "ready") return;
    const serialized = JSON.stringify(loaded.state);
    if (serialized !== this.serialized) {
      this.state = loaded.state;
      this.serialized = serialized;
      this.revision += 1;
    }
  }
  getState(): FinanceState { this.refresh(); return this.state; }
  /** Increments for every committed edit, including edits that later revert the contents. */
  getRevision(): number { this.refresh(); return this.revision; }
  getDeviceStatus(): DeviceStatus { this.refresh(); return this.status; }
  subscribe(listener: Listener): () => void {
    this.listeners.add(listener);
    if (!this.listening && typeof window !== "undefined") {
      window.addEventListener("storage", this.handleStorage);
      this.listening = true;
    }
    return () => {
      this.listeners.delete(listener);
      if (this.listeners.size === 0 && this.listening && typeof window !== "undefined") {
        window.removeEventListener("storage", this.handleStorage);
        this.listening = false;
      }
    };
  }
  private handleStorage = (event: StorageEvent): void => {
    if (!isFinanceStorageKey(event.key)) return;
    this.refresh();
    this.listeners.forEach((listener) => listener());
  };
  private commit(command: FinanceCommand): FinanceState {
    try {
      this.refresh();
      if (this.status === "damaged") throw new DeviceRecoveryError();
      if (this.status === "unavailable") throw new DeviceSaveError();
      const next = persistCommand(command);
      this.state = next;
      this.serialized = JSON.stringify(next);
      this.revision += 1;
      logDeviceMutation(command.action, "success");
      this.listeners.forEach((listener) => listener());
      return next;
    } catch (error) {
      logDeviceMutation(command.action, "failure");
      throw error;
    }
  }
  addTransaction(input: TransactionInput): Transaction {
    const state = this.getState();
    const record: Transaction = {
      ...input, id: `txn-${crypto.randomUUID()}`, recordNumber: nextRecordNumber(state.transactions),
      note: input.note?.trim() || undefined, createdAt: new Date().toISOString(),
    };
    const saved = this.commit({ action: "add_record", record }).transactions.find((transaction) => transaction.id === record.id);
    if (!saved) throw new Error("Saved record could not be found. Refresh and check your records.");
    return saved;
  }
  updateTransaction(id: string, patch: TransactionPatch): Transaction {
    const normalized = patch.note === undefined ? patch : { ...patch, note: patch.note.trim() };
    const saved = this.commit({ action: "update_record", id, patch: normalized }).transactions.find((transaction) => transaction.id === id);
    if (!saved) throw new Error("Transaction not found");
    return saved;
  }
  deleteTransaction(id: string): void { this.commit({ action: "delete_record", id }); }
  addCategory(input: { name: string; parentId: string | null }): Category {
    const id = `cat-${crypto.randomUUID()}`;
    const saved = this.commit({ action: "add_category", id, ...input }).categories.find((category) => category.id === id);
    if (!saved) throw new Error("Category not found");
    return saved;
  }
  renameCategory(id: string, name: string): Category {
    const saved = this.commit({ action: "rename_category", id, name }).categories.find((category) => category.id === id);
    if (!saved) throw new Error("Category not found");
    return saved;
  }
  deleteCategory(id: string): void { this.commit({ action: "delete_category", id, fallbackId: `cat-${crypto.randomUUID()}` }); }
  getCategoryDescendants(id: string): string[] { return [...getCategorySubtreeIds(this.getState(), id)]; }
  addPurse(name: string): Purse {
    const id = `purse-${crypto.randomUUID()}`;
    const saved = this.commit({ action: "add_purse", id, name }).purses.find((purse) => purse.id === id);
    if (!saved) throw new Error("Purse not found");
    return saved;
  }
  renamePurse(id: string, name: string): Purse {
    const saved = this.commit({ action: "rename_purse", id, name }).purses.find((purse) => purse.id === id);
    if (!saved) throw new Error("Purse not found");
    return saved;
  }
  setDefaultPurse(id: string): void { this.commit({ action: "set_default_purse", id }); }
  deletePurse(id: string): void { this.commit({ action: "delete_purse", id }); }
  setOnboardingSeen(seen: boolean): void { this.commit({ action: "set_onboarding", seen }); }
  setCurrency(currency: CurrencyCode): void { this.commit({ action: "set_currency", currency }); }
  replaceData(data: FinanceReplacement): void { this.commit({ action: "replace_data", data }); }
  exportRecoveryCopy(): string { return exportDeviceRecovery(); }
  retryStorage(): void { this.refresh(); this.listeners.forEach((listener) => listener()); }
  resetDevice(): void {
    this.state = resetDeviceData();
    this.serialized = JSON.stringify(this.state);
    this.revision += 1;
    this.status = "ready";
    this.listeners.forEach((listener) => listener());
  }
}
export const financeStore = new FinanceStore();
