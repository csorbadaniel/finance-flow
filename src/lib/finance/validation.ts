import { z } from "zod";
import { DEFAULT_CURRENCY } from "./currency";
import type { FinanceState } from "./types";

export const BACKUP_VERSION = 1;
export const identifierSchema = z.string().min(1);
export const currencySchema = z.enum(["HUF", "EUR", "USD", "GBP"]);
export const calendarDateSchema = z.string().regex(/^\d{4}-\d{2}-\d{2}$/).refine((value) => {
  const parsed = new Date(`${value}T00:00:00.000Z`);
  return Number.isFinite(parsed.getTime()) && parsed.toISOString().slice(0, 10) === value;
}, "Invalid calendar date");
export const categorySchema = z.object({
  id: identifierSchema, name: z.string().min(1).refine((name) => name.trim().length > 0),
  parentId: identifierSchema.nullable(), level: z.union([z.literal(1), z.literal(2), z.literal(3)]),
  icon: z.string().optional(),
});
export const purseSchema = z.object({ id: identifierSchema, name: z.string().min(1).refine((name) => name.trim().length > 0), isDefault: z.boolean() });
export const transactionSchema = z.object({
  id: identifierSchema, recordNumber: identifierSchema, type: z.enum(["income", "expense"]),
  amount: z.number().finite("Amount must be finite and positive").positive("Amount must be positive"),
  categoryId: identifierSchema, purseId: identifierSchema, date: calendarDateSchema,
  note: z.string().optional(), createdAt: z.string().datetime({ offset: true }),
});
const financeFields = {
  categories: z.array(categorySchema), purses: z.array(purseSchema).min(1, "At least one purse is required"),
  transactions: z.array(transactionSchema), currency: currencySchema.optional(),
};
export const financeDataSchema = z.object(financeFields).superRefine((data, context) => {
  const invalid = (message: string) => context.addIssue({ code: "custom", message });
  for (const entities of [data.categories, data.purses, data.transactions]) {
    if (new Set(entities.map((entity) => entity.id)).size !== entities.length) invalid("Duplicate identifiers");
  }
  const categories = new Map(data.categories.map((category) => [category.id, category]));
  const purses = new Set(data.purses.map((purse) => purse.id));
  for (const category of data.categories) {
    const parent = category.parentId === null ? undefined : categories.get(category.parentId);
    if (category.parentId === null ? category.level !== 1 : !parent || parent.level + 1 !== category.level) {
      invalid("Invalid category tree");
    }
  }
  if (data.purses.filter((purse) => purse.isDefault).length > 1) invalid("More than one default purse");
  for (const transaction of data.transactions) {
    if (!categories.has(transaction.categoryId)) invalid("Record refers to an unknown category");
    if (!purses.has(transaction.purseId)) invalid("Record refers to an unknown purse");
  }
});

/** Legacy files can omit their version, currency, or default-purse designation. */
export function validateFinanceData(input: unknown) {
  const result = financeDataSchema.safeParse(input);
  if (!result.success) throw new Error(result.error.issues.map((issue) => issue.message).join("; "));
  const data = result.data;
  const firstPurse = data.purses[0];
  const purses = !data.purses.some((purse) => purse.isDefault) && firstPurse
    ? data.purses.map((purse) => ({ ...purse, isDefault: purse.id === firstPurse.id })) : data.purses;
  return { ...data, purses, currency: data.currency ?? DEFAULT_CURRENCY };
}

export function validateBackupData(input: unknown) {
  const envelope = z.object({
    version: z.literal(BACKUP_VERSION).optional(), exportedAt: z.string().datetime({ offset: true }).optional(),
  }).passthrough().safeParse(input);
  if (!envelope.success) throw new Error("Invalid backup data or unsupported format");
  return validateFinanceData(envelope.data);
}

export function validateFinanceState(input: unknown): FinanceState {
  const envelope = z.object({ onboardingSeen: z.boolean().default(false) }).passthrough().parse(input);
  return { ...validateFinanceData(input), onboardingSeen: envelope.onboardingSeen };
}