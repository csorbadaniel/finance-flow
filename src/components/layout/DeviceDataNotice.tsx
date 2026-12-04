import { Link } from "@tanstack/react-router";
import { useDeviceStatus } from "@/lib/finance/useFinance";

export function DeviceDataNotice() {
  const status = useDeviceStatus();
  if (status === "ready") return null;
  return (
    <aside role="alert" className="border-b border-destructive/40 bg-background px-4 py-3 text-sm text-foreground">
      {status === "damaged" ? "Saved device data needs recovery. The original copy is preserved; changes are blocked." : "Browser storage is unavailable; changes cannot be saved."}{" "}
      <Link to="/settings" className="font-medium text-primary underline">Open recovery settings</Link>
    </aside>
  );
}