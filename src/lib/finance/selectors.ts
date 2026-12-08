import type { Category, FinanceState, Transaction, TransactionType } from "./types";
import { toIsoDate } from "@/lib/dates";

export { formatMoney } from "./currency";

export function getCategoryById(state: FinanceState, id: string): Category | undefined {
  return state.categories.find((c) => c.id === id);
}

/** Returns ancestor chain root → leaf for a given category id. */
export function getCategoryPath(state: FinanceState, id: string): Category[] {
  const out: Category[] = [];
  const visited = new Set<string>();
  let current = getCategoryById(state, id);
  while (current) {
    if (visited.has(current.id)) break;
    visited.add(current.id);
    out.unshift(current);
    current = current.parentId ? getCategoryById(state, current.parentId) : undefined;
  }
  return out;
}

/** All descendant IDs of a category (inclusive). */
export function getCategorySubtreeIds(state: FinanceState, rootId: string): Set<string> {
  const out = new Set<string>([rootId]);
  let changed = true;
  while (changed) {
    changed = false;
    for (const c of state.categories) {
      if (c.parentId && out.has(c.parentId) && !out.has(c.id)) {
        out.add(c.id);
        changed = true;
      }
    }
  }
  return out;
}

export function isInCurrentMonth(isoDate: string, now: Date = new Date()): boolean {
  return isoDate.slice(0, 7) === toIsoDate(now).slice(0, 7);
}

export interface MonthSummary {
  income: number;
  expense: number;
  balance: number;
}

export function getMonthSummary(transactions: Transaction[], now: Date = new Date()): MonthSummary {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (!isInCurrentMonth(t.date, now)) continue;
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

export function getDefaultPurseId(state: FinanceState): string | undefined {
  return (state.purses.find((p) => p.isDefault) ?? state.purses[0])?.id;
}

export { formatDisplayDate, formatMonthKey } from "@/lib/dates";

/** Returns the YYYY-MM month key of an ISO date. */
export function getMonthKey(isoDate: string): string {
  return isoDate.slice(0, 7);
}

export interface TransactionFilters {
  search: string;
  type: TransactionType | "all";
  categoryId: string | "all";
  purseId: string | "all";
  month: string | "all";
}

export const emptyTransactionFilters: TransactionFilters = {
  search: "",
  type: "all",
  categoryId: "all",
  purseId: "all",
  month: "all",
};

/** Applies the record filters and returns the matching transactions, newest first. */
export function filterTransactions(
  state: FinanceState,
  filters: TransactionFilters,
): Transaction[] {
  const search = filters.search.trim().toLowerCase();
  const categoryIds =
    filters.categoryId === "all" ? null : getCategorySubtreeIds(state, filters.categoryId);

  return state.transactions
    .filter((t) => {
      if (filters.type !== "all" && t.type !== filters.type) return false;
      if (categoryIds && !categoryIds.has(t.categoryId)) return false;
      if (filters.purseId !== "all" && t.purseId !== filters.purseId) return false;
      if (filters.month !== "all" && getMonthKey(t.date) !== filters.month) return false;
      if (search) {
        const categoryName = getCategoryPath(state, t.categoryId)
          .map((c) => c.name)
          .join(" ")
          .toLowerCase();
        const haystack = `${t.note ?? ""} ${categoryName} ${t.recordNumber} ${t.amount}`.toLowerCase();
        if (!haystack.includes(search)) return false;
      }
      return true;
    })
    .sort((a, b) => (a.date < b.date ? 1 : a.date > b.date ? -1 : 0));
}

/** Distinct month keys present in the data, newest first. */
export function getAvailableMonths(state: FinanceState): string[] {
  return [...new Set(state.transactions.map((t) => getMonthKey(t.date)))].sort().reverse();
}

/** Groups transactions by month key, preserving the incoming order. */
export function groupByMonth(transactions: Transaction[]): { monthKey: string; items: Transaction[] }[] {
  const groups: { monthKey: string; items: Transaction[] }[] = [];
  for (const t of transactions) {
    const monthKey = getMonthKey(t.date);
    const last = groups[groups.length - 1];
    if (last && last.monthKey === monthKey) last.items.push(t);
    else groups.push({ monthKey, items: [t] });
  }
  return groups;
}

export function sumByType(transactions: Transaction[]): MonthSummary {
  let income = 0;
  let expense = 0;
  for (const t of transactions) {
    if (t.type === "income") income += t.amount;
    else expense += t.amount;
  }
  return { income, expense, balance: income - expense };
}

/** Counts include records assigned to descendants, without per-row transaction scans. */
export function getCategoryRecordCounts(state: FinanceState): Map<string, number> {
  const counts = new Map(state.categories.map((category) => [category.id, 0]));
  const paths = new Map(state.categories.map((category) => [category.id, getCategoryPath(state, category.id)]));
  for (const transaction of state.transactions) {
    for (const category of paths.get(transaction.categoryId) ?? []) {
      counts.set(category.id, (counts.get(category.id) ?? 0) + 1);
    }
  }
  return counts;
}

/** Signed balances share the same income/expense rule used by monthly totals. */
export function getPurseBalances(state: FinanceState): Map<string, number> {
  const balances = new Map(state.purses.map((purse) => [purse.id, 0]));
  for (const transaction of state.transactions) {
    balances.set(transaction.purseId, (balances.get(transaction.purseId) ?? 0) + (transaction.type === "income" ? transaction.amount : -transaction.amount));
  }
  return balances;
}
