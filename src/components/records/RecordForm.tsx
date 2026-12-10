import { useId, useState, type ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { DialogFooter } from "@/components/ui/dialog";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select";
import { Textarea } from "@/components/ui/textarea";
import { todayIsoDate } from "@/lib/dates";
import { getErrorMessage } from "@/lib/errors";
import { getCategoryPath, getDefaultPurseId } from "@/lib/finance/selectors";
import { useCurrencySymbol } from "@/lib/finance/useFinance";
import type { FinanceState, Transaction, TransactionType } from "@/lib/finance/types";

export type RecordValues = Pick<Transaction, "type" | "amount" | "categoryId" | "purseId" | "date" | "note">;

interface RecordFormProps {
  state: FinanceState;
  initialValues?: RecordValues;
  onSave: (values: RecordValues) => void;
  submitLabel: string;
  actions?: ReactNode;
  externalError?: string | null;
}

/** The dialog owns persistence and lifecycle; this form owns draft fields and validation. */
export function RecordForm({ state, initialValues, onSave, submitLabel, actions, externalError }: RecordFormProps) {
  const prefix = useId();
  const currencySymbol = useCurrencySymbol();
  const [type, setType] = useState<TransactionType>(initialValues?.type ?? "expense");
  const [amount, setAmount] = useState(initialValues ? String(initialValues.amount) : "");
  const [categoryId, setCategoryId] = useState(initialValues?.categoryId ?? "");
  const [purseId, setPurseId] = useState(initialValues?.purseId ?? getDefaultPurseId(state) ?? "");
  const [date, setDate] = useState(initialValues?.date ?? todayIsoDate());
  const [note, setNote] = useState(initialValues?.note ?? "");
  const [error, setError] = useState<string | null>(null);

  const handleSubmit = (event: React.FormEvent) => {
    event.preventDefault();
    const parsedAmount = Number(amount.replace(",", "."));
    if (!Number.isFinite(parsedAmount) || parsedAmount <= 0) {
      setError("Enter an amount greater than zero.");
      return;
    }
    if (!categoryId) {
      setError("Choose a category.");
      return;
    }
    if (!purseId) {
      setError("Choose a purse.");
      return;
    }
    try {
      onSave({ type, amount: parsedAmount, categoryId, purseId, date, note });
      setError(null);
    } catch (cause) {
      setError(getErrorMessage(cause, "Could not save the record. Please try again."));
    }
  };

  return (
    <form className="space-y-4" onSubmit={handleSubmit}>
      <div className="grid grid-cols-2 gap-2" role="group" aria-label="Record type">
        {(["expense", "income"] as const).map((option) => (
          <Button key={option} type="button" variant={type === option ? "default" : "outline"} aria-pressed={type === option} onClick={() => setType(option)}>
            {option === "expense" ? "Expense" : "Income"}
          </Button>
        ))}
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}-amount`}>Amount ({currencySymbol})</Label>
        <Input id={`${prefix}-amount`} inputMode="decimal" value={amount} onChange={(event) => setAmount(event.target.value)} placeholder="0" />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}-category`}>Category</Label>
        <Select value={categoryId} onValueChange={setCategoryId}>
          <SelectTrigger id={`${prefix}-category`}><SelectValue placeholder="Choose a category" /></SelectTrigger>
          <SelectContent>
            {state.categories.map((category) => (
              <SelectItem key={category.id} value={category.id}>{getCategoryPath(state, category.id).map((item) => item.name).join(" › ")}</SelectItem>
            ))}
          </SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}-purse`}>Purse</Label>
        <Select value={purseId} onValueChange={setPurseId}>
          <SelectTrigger id={`${prefix}-purse`}><SelectValue placeholder="Choose a purse" /></SelectTrigger>
          <SelectContent>{state.purses.map((purse) => <SelectItem key={purse.id} value={purse.id}>{purse.name}</SelectItem>)}</SelectContent>
        </Select>
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}-date`}>Date</Label>
        <Input id={`${prefix}-date`} type="date" value={date} onChange={(event) => setDate(event.target.value)} />
      </div>
      <div className="space-y-1.5">
        <Label htmlFor={`${prefix}-note`}>Note (optional)</Label>
        <Textarea id={`${prefix}-note`} value={note} onChange={(event) => setNote(event.target.value)} rows={2} />
      </div>
      {externalError || error ? <p role="alert" className="text-sm text-destructive">{externalError || error}</p> : null}
      <DialogFooter className={actions ? "gap-2 sm:justify-between" : undefined}>
        {actions}
        <Button type="submit">{submitLabel}</Button>
      </DialogFooter>
    </form>
  );
}