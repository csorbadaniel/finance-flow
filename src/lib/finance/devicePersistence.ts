import { z } from "zod";
import { initialFinanceState } from "./initialState";
import { applyFinanceCommand, financeCommandSchema, type FinanceCommand } from "./rules";
import { validateFinanceState } from "./validation";
import type { FinanceState } from "./types";

export const STORAGE_KEY = "financeflow.state.v1";
const BASE_KEY = "financeflow.journal.base.v1";
const ENTRY_PREFIX = "financeflow.journal.entry.v1.";
const baseSchema = z.object({ epoch: z.string().min(1), state: z.unknown() });
const entrySchema = z.object({ id: z.string().uuid(), order: z.number().int().nonnegative(), command: financeCommandSchema });
type JournalEntry = z.infer<typeof entrySchema>;
let snapshotCache: { raw: string | null; state: FinanceState } | null = null;
let journalCache: { baseRaw: string | null; entries: string[]; state: FinanceState } | null = null;
let entryCache = new Map<string, { raw: string; entry: JournalEntry }>();
export type DeviceStatus = "ready" | "damaged" | "unavailable";

export class DeviceSaveError extends Error {
  constructor(cause?: unknown) {
    super("Couldn't save on this device, so your change wasn't kept. Free up browser storage or export a backup in Settings, then try again.");
    this.name = "DeviceSaveError";
    this.cause = cause;
  }
}
export class DeviceRecoveryError extends Error {
  constructor() {
    super("Saved data on this device is damaged. It has been preserved. Go to Settings to download a recovery copy before resetting or restoring data.");
    this.name = "DeviceRecoveryError";
  }
}

function deviceStorage(): Storage | null {
  if (typeof window === "undefined") return null;
  try { return window.localStorage; } catch (cause) { throw new DeviceSaveError(cause); }
}

function readJournal(storage: Storage) {
  let raw: string | null;
  let baseRaw: string | null;
  const storedEntries: { key: string; raw: string }[] = [];
  try {
    raw = storage.getItem(STORAGE_KEY);
    baseRaw = storage.getItem(BASE_KEY);
    for (let index = 0; index < storage.length; index += 1) {
      const key = storage.key(index);
      if (!key?.startsWith(ENTRY_PREFIX)) continue;
      const value = storage.getItem(key);
      if (value !== null) storedEntries.push({ key, raw: value });
    }
  } catch (cause) { throw new DeviceSaveError(cause); }
  // Validate even the compatibility snapshot: damaged content is never silently overwritten.
  const snapshot = snapshotCache?.raw === raw ? snapshotCache.state : raw === null ? initialFinanceState : validateFinanceState(JSON.parse(raw));
  snapshotCache = { raw, state: snapshot };
  const base = baseRaw === null ? { epoch: "legacy", state: snapshot } : baseSchema.parse(JSON.parse(baseRaw));
  const prefix = `${ENTRY_PREFIX}${base.epoch}.`;
  const entries: { raw: string; entry: JournalEntry }[] = [];
  const nextEntryCache = new Map<string, { raw: string; entry: JournalEntry }>();
  for (const stored of storedEntries) {
    if (!stored.key.startsWith(prefix)) continue;
    const cached = entryCache.get(stored.key);
    const entry = cached?.raw === stored.raw ? cached.entry : entrySchema.parse(JSON.parse(stored.raw));
    if (stored.key !== `${prefix}${entry.id}`) throw new DeviceRecoveryError();
    const value = { raw: stored.raw, entry };
    nextEntryCache.set(stored.key, value);
    entries.push(value);
  }
  entries.sort((a, b) => a.entry.order - b.entry.order || a.entry.id.localeCompare(b.entry.id));
  const cachedPrefix = journalCache !== null && journalCache.baseRaw === baseRaw && baseRaw !== null &&
    journalCache.entries.length <= entries.length && journalCache.entries.every((value, index) => value === entries[index]?.raw);
  let state = cachedPrefix && journalCache ? journalCache.state : validateFinanceState(base.state);
  const start = cachedPrefix && journalCache ? journalCache.entries.length : 0;
  for (const entry of entries.slice(start)) state = applyFinanceCommand(state, entry.entry.command);
  journalCache = { baseRaw, entries: entries.map((entry) => entry.raw), state };
  entryCache = nextEntryCache;
  return { state, epoch: base.epoch, baseMissing: baseRaw === null, order: entries.at(-1)?.entry.order ?? 0 };
}

export function readDeviceState(): { state: FinanceState; status: DeviceStatus } {
  let storage: Storage | null;
  try { storage = deviceStorage(); } catch { return { state: initialFinanceState, status: "unavailable" }; }
  if (!storage) return { state: initialFinanceState, status: "ready" };
  try { return { state: readJournal(storage).state, status: "ready" }; }
  catch (error) {
    return { state: initialFinanceState, status: error instanceof DeviceSaveError || error instanceof DOMException ? "unavailable" : "damaged" };
  }
}

/** Each save has its own atomic storage key; another tab cannot overwrite it. */
export function persistCommand(command: FinanceCommand): FinanceState {
  const storage = deviceStorage();
  if (!storage) throw new DeviceSaveError();
  let current: ReturnType<typeof readJournal>;
  try { current = readJournal(storage); }
  catch (error) { if (error instanceof DeviceSaveError) throw error; if (error instanceof DOMException) throw new DeviceSaveError(error); throw new DeviceRecoveryError(); }
  // Validate against the latest persisted state before writing anything.
  const parsedCommand = financeCommandSchema.parse(command);
  applyFinanceCommand(current.state, parsedCommand);
  const id = crypto.randomUUID();
  const key = `${ENTRY_PREFIX}${current.epoch}.${id}`;
  try {
    if (current.baseMissing) storage.setItem(BASE_KEY, JSON.stringify({ epoch: current.epoch, state: current.state }));
    storage.setItem(key, JSON.stringify({ id, order: current.order + 1, command: parsedCommand }));
  } catch (cause) { throw new DeviceSaveError(cause); }
  let saved: FinanceState;
  try {
    // Re-read all independent entries, including overlapping writes from other tabs.
    saved = readJournal(storage).state;
  } catch (cause) {
    storage.removeItem(key);
    throw new Error("Another tab changed related data while you were saving. Your change wasn't kept. Refresh and try again.", { cause });
  }
  // Compatibility snapshot is a cache only. The durable journal is already saved.
  try { storage.setItem(STORAGE_KEY, JSON.stringify(saved)); }
  catch { console.info({ scope: "device_finance", event: "snapshot_cache_deferred" }); }
  return saved;
}

/** Includes untouched raw strings so malformed content remains recoverable. */
export function exportDeviceRecovery(): string {
  const storage = deviceStorage();
  if (!storage) throw new DeviceSaveError();
  const files: Record<string, string> = {};
  for (let index = 0; index < storage.length; index += 1) {
    const key = storage.key(index);
    if (key !== STORAGE_KEY && key !== BASE_KEY && !key?.startsWith(ENTRY_PREFIX)) continue;
    const value = key ? storage.getItem(key) : null;
    if (key && value !== null) files[key] = value;
  }
  return JSON.stringify({ format: "financeflow-device-recovery", version: 1, files }, null, 2);
}

/** Explicit reset archives the raw copy first; a failed archive prevents reset. */
export function resetDeviceData(): FinanceState {
  const storage = deviceStorage();
  if (!storage) throw new DeviceSaveError();
  const recovery = exportDeviceRecovery();
  const epoch = crypto.randomUUID();
  try {
    storage.setItem(`financeflow.recovery.${epoch}`, recovery);
    storage.setItem(STORAGE_KEY, JSON.stringify(initialFinanceState));
    storage.setItem(BASE_KEY, JSON.stringify({ epoch, state: initialFinanceState }));
  } catch (cause) { throw new DeviceSaveError(cause); }
  return initialFinanceState;
}

export function isFinanceStorageKey(key: string | null): boolean {
  return key === null || key === STORAGE_KEY || key === BASE_KEY || key.startsWith(ENTRY_PREFIX);
}