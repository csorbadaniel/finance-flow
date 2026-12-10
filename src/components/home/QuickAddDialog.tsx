import { useState } from "react";
import { Plus } from "lucide-react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle, DialogTrigger } from "@/components/ui/dialog";
import { RecordForm, type RecordValues } from "@/components/records/RecordForm";
import { financeStore, useFinance } from "@/lib/finance/useFinance";

export function QuickAddDialog() {
  const state = useFinance();
  const [isOpen, setIsOpen] = useState(false);

  const handleSave = (values: RecordValues) => {
    financeStore.addTransaction(values);
    toast.success("Record added");
    setIsOpen(false);
  };

  return (
    <Dialog open={isOpen} onOpenChange={setIsOpen}>
      <DialogTrigger asChild>
        <Button size="lg" className="w-full"><Plus aria-hidden="true" />Add record</Button>
      </DialogTrigger>
      <DialogContent className="max-h-[90dvh] overflow-y-auto">
        <DialogHeader>
          <DialogTitle>Add record</DialogTitle>
          <DialogDescription>Log an income or expense in a few taps.</DialogDescription>
        </DialogHeader>
        {isOpen ? <RecordForm state={state} onSave={handleSave} submitLabel="Save record" /> : null}
      </DialogContent>
    </Dialog>
  );
}
