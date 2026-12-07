import { z } from "zod";
import { getCategorySubtreeIds } from "./selectors";
import { categorySchema, currencySchema, financeDataSchema, identifierSchema, transactionSchema, validateFinanceData, validateFinanceState } from "./validation";
import type { FinanceState, Transaction } from "./types";

const action = <T extends string>(value: T) => z.literal(value);
export const financeCommandSchema = z.discriminatedUnion("action", [
  z.object({ action: action("add_record"), record: transactionSchema }),
  z.object({ action: action("update_record"), id: identifierSchema, patch: transactionSchema.omit({ id: true, recordNumber: true, createdAt: true }).partial() }),
  z.object({ action: action("delete_record"), id: identifierSchema }),
  z.object({ action: action("add_category"), id: identifierSchema, name: z.string(), parentId: identifierSchema.nullable() }),
  z.object({ action: action("rename_category"), id: identifierSchema, name: z.string() }),
  z.object({ action: action("delete_category"), id: identifierSchema, fallbackId: identifierSchema }),
  z.object({ action: action("add_purse"), id: identifierSchema, name: z.string() }),
  z.object({ action: action("rename_purse"), id: identifierSchema, name: z.string() }),
  z.object({ action: action("set_default_purse"), id: identifierSchema }),
  z.object({ action: action("delete_purse"), id: identifierSchema }),
  z.object({ action: action("set_onboarding"), seen: z.boolean() }),
  z.object({ action: action("set_currency"), currency: currencySchema }),
  z.object({ action: action("replace_data"), data: financeDataSchema }),
]);
export type FinanceCommand = z.infer<typeof financeCommandSchema>;

export function nextRecordNumber(transactions: Transaction[]): string {
  return String(transactions.reduce((max, transaction) => {
    const number = Number.parseInt(transaction.recordNumber, 10);
    return Number.isFinite(number) ? Math.max(max, number) : max;
  }, 0) + 1).padStart(5, "0");
}

/** Pure business rules; persistence and notifications belong to the device store. */
export function applyFinanceCommand(state: FinanceState, command: FinanceCommand): FinanceState {
  let next: FinanceState;
  switch (command.action) {
    case "add_record": {
      const record = { ...command.record, recordNumber: nextRecordNumber(state.transactions) };
      next = { ...state, transactions: [record, ...state.transactions] };
      break;
    }
    case "update_record": {
      if (!state.transactions.some((transaction) => transaction.id === command.id)) throw new Error("Transaction not found");
      const patch = command.patch.note === undefined ? command.patch : { ...command.patch, note: command.patch.note.trim() || undefined };
      next = { ...state, transactions: state.transactions.map((transaction) => transaction.id === command.id ? { ...transaction, ...patch } : transaction) };
      break;
    }
    case "delete_record": next = { ...state, transactions: state.transactions.filter((transaction) => transaction.id !== command.id) }; break;
    case "add_category": {
      const name = command.name.trim();
      if (!name) throw new Error("Name required");
      const parent = state.categories.find((category) => category.id === command.parentId);
      if (command.parentId && !parent) throw new Error("Parent not found");
      if (parent?.level === 3) throw new Error("Max depth is 3");
      if (state.categories.some((category) => category.parentId === command.parentId && category.name.toLowerCase() === name.toLowerCase())) throw new Error("A category with this name already exists here");
      const category = categorySchema.parse({ id: command.id, name, parentId: command.parentId, level: parent ? parent.level + 1 : 1 });
      next = { ...state, categories: [...state.categories, category] };
      break;
    }
    case "rename_category": {
      const name = command.name.trim();
      const category = state.categories.find((item) => item.id === command.id);
      if (!name) throw new Error("Name required");
      if (!category) throw new Error("Category not found");
      if (state.categories.some((item) => item.id !== command.id && item.parentId === category.parentId && item.name.toLowerCase() === name.toLowerCase())) throw new Error("A category with this name already exists here");
      next = { ...state, categories: state.categories.map((item) => item.id === command.id ? { ...item, name } : item) }; break;
    }
    case "delete_category": {
      const target = state.categories.find((category) => category.id === command.id);
      if (!target) throw new Error("Category not found");
      const deleted = getCategorySubtreeIds(state, command.id);
      let categories = state.categories.filter((category) => !deleted.has(category.id));
      let reassignTo = target.parentId;
      if (!reassignTo && state.transactions.some((transaction) => deleted.has(transaction.categoryId))) {
        let fallback = categories.find((category) => category.parentId === null && category.name === "Uncategorized");
        if (!fallback) {
          fallback = { id: command.fallbackId, name: "Uncategorized", parentId: null, level: 1 };
          categories = [...categories, fallback];
        }
        reassignTo = fallback.id;
      }
      next = { ...state, categories, transactions: state.transactions.map((transaction) => deleted.has(transaction.categoryId) && reassignTo ? { ...transaction, categoryId: reassignTo } : transaction) }; break;
    }
    case "add_purse": {
      const name = command.name.trim();
      if (!name) throw new Error("Name required");
      if (state.purses.some((purse) => purse.name.toLowerCase() === name.toLowerCase())) throw new Error("A purse with this name already exists");
      next = { ...state, purses: [...state.purses, { id: command.id, name, isDefault: state.purses.length === 0 }] }; break;
    }
    case "rename_purse": {
      const name = command.name.trim();
      if (!name) throw new Error("Name required");
      if (!state.purses.some((purse) => purse.id === command.id)) throw new Error("Purse not found");
      if (state.purses.some((purse) => purse.id !== command.id && purse.name.toLowerCase() === name.toLowerCase())) throw new Error("A purse with this name already exists");
      next = { ...state, purses: state.purses.map((purse) => purse.id === command.id ? { ...purse, name } : purse) }; break;
    }
    case "set_default_purse": {
      if (!state.purses.some((purse) => purse.id === command.id)) throw new Error("Purse not found");
      next = { ...state, purses: state.purses.map((purse) => ({ ...purse, isDefault: purse.id === command.id })) }; break;
    }
    case "delete_purse": {
      const remaining = state.purses.filter((purse) => purse.id !== command.id);
      const first = remaining[0];
      if (!first) throw new Error("At least one purse must remain");
      const defaultPurse = remaining.find((purse) => purse.isDefault) ?? first;
      next = { ...state, purses: remaining.map((purse) => ({ ...purse, isDefault: purse.id === defaultPurse.id })), transactions: state.transactions.map((transaction) => transaction.purseId === command.id ? { ...transaction, purseId: defaultPurse.id } : transaction) }; break;
    }
    case "set_onboarding": next = { ...state, onboardingSeen: command.seen }; break;
    case "set_currency": next = { ...state, currency: command.currency }; break;
    case "replace_data": {
      const data = validateFinanceData(command.data);
      const suppliedCurrency = typeof command.data === "object" && command.data !== null && "currency" in command.data ? command.data.currency : undefined;
      next = { ...state, ...data, currency: suppliedCurrency === undefined ? state.currency : data.currency }; break;
    }
  }
  return validateFinanceState(next);
}