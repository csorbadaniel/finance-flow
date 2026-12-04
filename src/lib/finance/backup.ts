/** Versioned, faithful finance transfers with explicit legacy CSV support. */
import Papa from "papaparse";
import { DEFAULT_CURRENCY, type CurrencyCode } from "./currency";
import { BACKUP_VERSION, validateBackupData } from "./validation";
import type { Category, Purse, Transaction } from "./types";
export { BACKUP_VERSION } from "./validation";

export interface BackupData {
  categories: Category[]; purses: Purse[]; transactions: Transaction[]; currency?: CurrencyCode;
}
export interface BackupFile extends BackupData { version: number; exportedAt: string }
export const CSV_VERSION = 2;
export const CSV_COLUMNS = ["kind", "id", "name", "parentId", "level", "isDefault", "recordNumber", "type", "amount", "categoryId", "purseId", "date", "note", "icon", "createdAt", "currency", "version"] as const;

export function toJson(data: BackupData): string {
  const file: BackupFile = { ...validateBackupData(data), version: BACKUP_VERSION, exportedAt: new Date().toISOString() };
  return JSON.stringify(file, null, 2);
}
export function toCsv(input: BackupData): string {
  const data = validateBackupData(input);
  const rows: Record<string, unknown>[] = [{ kind: "metadata", version: CSV_VERSION, currency: data.currency }];
  for (const category of data.categories) rows.push({ kind: "category", ...category });
  for (const purse of data.purses) rows.push({ kind: "purse", ...purse });
  for (const transaction of data.transactions) rows.push({ kind: "transaction", ...transaction });
  return Papa.unparse({ fields: [...CSV_COLUMNS], data: rows.map((row) => CSV_COLUMNS.map((column) => row[column] ?? "")) }, { newline: "\n" });
}
export function parseCsvRows(text: string): string[][] {
  const result = Papa.parse<string[]>(text.replace(/^\uFEFF/, ""), { skipEmptyLines: "greedy" });
  if (result.errors.length) throw new Error("This CSV contains malformed rows or quoting.");
  return result.data;
}
export function parseJsonBackup(text: string): BackupData {
  let parsed: unknown;
  try { parsed = JSON.parse(text); } catch { throw new Error("This file is not valid JSON."); }
  return validateBackupData(parsed);
}
export function parseCsvBackup(text: string): BackupData {
  const rows = parseCsvRows(text);
  const header = rows[0]?.map((cell) => cell.trim());
  if (!header || rows.length < 2) throw new Error("This CSV file is empty.");
  if (header[0] !== "kind") throw new Error('The first CSV column must be named "kind".');
  if (new Set(header).size !== header.length) throw new Error("This CSV contains duplicate columns.");
  const get = (row: string[], column: string) => row[header.indexOf(column)] ?? "";
  const metadata = rows.slice(1).filter((row) => get(row, "kind").trim() === "metadata");
  if (metadata.length > 1) throw new Error("This CSV contains duplicate metadata.");
  const meta = metadata[0];
  const legacy = !meta;
  if (meta && get(meta, "version") !== String(CSV_VERSION)) throw new Error("Unsupported CSV format version.");
  if (!legacy && CSV_COLUMNS.some((column) => !header.includes(column))) throw new Error("This CSV is missing required columns.");
  const categories: unknown[] = [], purses: unknown[] = [], transactions: unknown[] = [];
  for (const row of rows.slice(1)) {
    if (row.length !== header.length) throw new Error("This CSV contains an incomplete row.");
    const kind = get(row, "kind").trim().toLowerCase();
    const id = get(row, "id") || (legacy ? `import-${crypto.randomUUID()}` : "");
    switch (kind) {
      case "metadata": break;
      case "category": categories.push({ id, name: get(row, "name"), parentId: get(row, "parentId") || null,
        level: Number(get(row, "level")) || (legacy ? 1 : 0), ...(get(row, "icon") ? { icon: get(row, "icon") } : {}) }); break;
      case "purse": {
        const value = get(row, "isDefault").trim().toLowerCase();
        if (value !== "true" && value !== "false" && !(legacy && value === "")) throw new Error("Invalid default purse value.");
        purses.push({ id, name: get(row, "name"), isDefault: value === "true" }); break;
      }
      case "transaction": transactions.push({ id, recordNumber: get(row, "recordNumber") || (legacy ? "00000" : ""),
        type: get(row, "type").trim().toLowerCase(), amount: Number(get(row, "amount").replace(",", ".")),
        categoryId: get(row, "categoryId"), purseId: get(row, "purseId"), date: get(row, "date"),
        ...(get(row, "note") ? { note: get(row, "note") } : {}),
        createdAt: get(row, "createdAt") || (legacy ? new Date().toISOString() : "") }); break;
      default: throw new Error(`Unknown row type "${kind}".`);
    }
  }
  return validateBackupData({ categories, purses, transactions, ...(meta ? { currency: get(meta, "currency") } : {}) });
}
export function parseBackup(text: string, fileName = ""): BackupData {
  const content = text.replace(/^\uFEFF/, "");
  return fileName.toLowerCase().endsWith(".csv") || (!fileName.toLowerCase().endsWith(".json") && !content.trim().startsWith("{"))
    ? parseCsvBackup(content) : parseJsonBackup(content);
}

export const exampleBackup: BackupData = {
  currency: DEFAULT_CURRENCY,
  categories: [
    { id: "cat-food", name: "Food", parentId: null, level: 1 },
    { id: "cat-food-groceries", name: "Groceries", parentId: "cat-food", level: 2 },
    { id: "cat-salary", name: "Salary", parentId: null, level: 1 },
  ],
  purses: [
    { id: "purse-cash", name: "Cash", isDefault: true },
    { id: "purse-card", name: "Bank card", isDefault: false },
  ],
  transactions: [
    {
      id: "txn-example-1",
      recordNumber: "00001",
      type: "income",
      amount: 450000,
      categoryId: "cat-salary",
      purseId: "purse-card",
      date: "2026-09-01",
      note: "Monthly salary",
      createdAt: "2026-09-01T08:00:00.000Z",
    },
    {
      id: "txn-example-2",
      recordNumber: "00002",
      type: "expense",
      amount: 12500,
      categoryId: "cat-food-groceries",
      purseId: "purse-cash",
      date: "2026-09-02",
      note: "Weekly groceries",
      createdAt: "2026-09-02T17:30:00.000Z",
    },
  ],
};
