import { useSyncExternalStore } from "react";
import { financeStore } from "./store";
import { initialFinanceState } from "./initialState";
import type { FinanceState } from "./types";
import { formatMoney, getCurrencySymbol } from "./currency";
import type { DeviceStatus } from "./devicePersistence";

const getServerSnapshot = (): FinanceState => initialFinanceState;

export function useFinance(): FinanceState {
  return useSyncExternalStore(
    (l) => financeStore.subscribe(l),
    () => financeStore.getState(),
    getServerSnapshot,
  );
}

export { financeStore };

export function useDeviceStatus(): DeviceStatus {
  return useSyncExternalStore(
    (listener) => financeStore.subscribe(listener),
    () => financeStore.getDeviceStatus(),
    () => "ready",
  );
}

/**
 * Returns a formatter bound to the user's currency preference.
 * Use this instead of calling `formatMoney` with a hard-coded currency.
 */
export function useMoneyFormatter(): (amount: number) => string {
  const { currency } = useFinance();
  return (amount: number) => formatMoney(amount, currency);
}

/** Currency symbol for the active preference (for input labels etc.). */
export function useCurrencySymbol(): string {
  const { currency } = useFinance();
  return getCurrencySymbol(currency);
}
