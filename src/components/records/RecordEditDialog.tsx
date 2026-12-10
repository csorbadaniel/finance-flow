import { useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from "@/components/ui/dialog";
import { RecordForm, type RecordValues } from "./RecordForm";
import { getErrorMessage } from "@/lib/errors";
import { financeStore } from "@/lib/finance/store";
import type { FinanceState, Transaction } from "@/lib/finance/types";

interface RecordEditDialogProps {
  state: FinanceState;
  transaction: Transaction | null;
  onClose: () => void;
}

export function RecordEditDialog({ state, transaction, onClose }: RecordEditDialogProps) {
  if (!transaction) return null;
  return <RecordEditSession key={transaction.id} state={state} transaction={transaction} onClose={onClose} />;
}

function RecordEditSession({ state, transaction, onClose }: Omit<RecordEditDialogProps, "transaction"> & { transaction: Transaction }) {
  const [isConfirmingDelete, setIsConfirmingDelete] = useState(false);
  const [deleteError, setDeleteError] = useState<string | null>(null);

  const handleSave = (values: RecordValues) => {
    setDeleteError(null);
    financeStore.updateTransaction(transaction.id, values);
    toast.success("Record updated");
    onClose();
  };

  const handleDelete = () => {
    try {
      financeStore.deleteTransaction(transaction.id);
      toast.success("Record deleted");
      onClose();
    } catch (cause) {
      setDeleteError(getErrorMessage(cause, "Could not delete the record. Please try again."));
    }
  };

  return (
    <Dialog open onOpenChange={(next) => { if (!next) onClose(); }}>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Edit record</DialogTitle>
          <DialogDescription>Record #{transaction.recordNumber}</DialogDescription>
        </DialogHeader>
        <RecordForm
          state={state}
          initialValues={transaction}
          onSave={handleSave}
          submitLabel="Save changes"
          externalError={deleteError}
          actions={isConfirmingDelete ? (
            <div className="flex items-center gap-2">
              <span className="text-sm text-muted-foreground">Delete this record?</span>
              <Button type="button" variant="destructive" onClick={handleDelete}>Confirm delete</Button>
            </div>
          ) : (
            <Button type="button" variant="outline" onClick={() => setIsConfirmingDelete(true)}>Delete record</Button>
          )}
        />
      </DialogContent>
    </Dialog>
  );
}
