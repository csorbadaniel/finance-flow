import { useState } from "react";
import { toast } from "sonner";
import { Download, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent, AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle } from "@/components/ui/alert-dialog";
import { financeStore, useDeviceStatus } from "@/lib/finance/useFinance";
import { downloadFile } from "@/lib/download";
import { todayIsoDate } from "@/lib/dates";
import { getErrorMessage } from "@/lib/errors";

export function DeviceRecovery() {
  const status = useDeviceStatus();
  const [downloadedCopy, setDownloadedCopy] = useState<string | null>(null);
  const [confirming, setConfirming] = useState(false);
  if (status === "ready") return null;
  const download = () => {
    try {
      const copy = financeStore.exportRecoveryCopy();
      downloadFile(`financeflow-recovery-${todayIsoDate()}.json`, copy, "application/json");
      setDownloadedCopy(copy);
    } catch (error) { toast.error(getErrorMessage(error)); }
  };
  const reset = () => {
    try {
      if (downloadedCopy !== financeStore.exportRecoveryCopy()) throw new Error("Device data changed. Download a new recovery copy before resetting.");
      financeStore.resetDevice();
      setConfirming(false);
      toast.success("Device data reset; your recovery archive has been kept");
    } catch (error) { toast.error(getErrorMessage(error)); }
  };
  return (
    <section className="space-y-3 border-b border-border pb-4" aria-label="Device recovery">
      <p role="alert" className="text-sm text-destructive">
        {status === "damaged" ? "Saved device data is damaged. The original copy has been preserved; changes are blocked until you recover or reset it." : "Browser storage is unavailable. Changes cannot be saved. Allow storage for this site, then try again."}
      </p>
      <div className="flex flex-wrap gap-2">
        <Button variant="outline" onClick={download}><Download />Download recovery copy</Button>
        {status === "damaged" && <Button variant="outline" disabled={downloadedCopy === null} onClick={() => setConfirming(true)}><RotateCcw />Reset device data</Button>}
        <Button variant="ghost" onClick={() => financeStore.retryStorage()}>Retry storage</Button>
      </div>
      <AlertDialog open={confirming} onOpenChange={setConfirming}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Reset device data?</AlertDialogTitle>
            <AlertDialogDescription>Your downloaded recovery copy and a device recovery archive will be kept. Current device records will be cleared. You can then import a valid backup or restore a cloud backup.</AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction onClick={reset}>Reset and keep recovery archive</AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </section>
  );
}