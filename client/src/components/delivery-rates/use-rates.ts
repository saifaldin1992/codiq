/** The store's delivery fees: read once, and each write answered by the server's own rows. */
import { useCallback, useEffect, useState } from "react";
import { DashboardApiError, dashboardApi } from "@/lib/dashboard-api";
import { t } from "@/i18n";

export type Rate = {
  governorate: string;
  amountIqd: number;
  isEnabled: boolean;
  isSuggested: boolean; // ق-476
  minDays: number | null; // ج-7
  maxDays: number | null;
  updatedAt: string;
};
export type RateChange = {
  amountIqd?: number;
  isEnabled?: boolean;
  days?: { min: number; max: number } | null;
};
type Said = { tone: "success" | "danger"; text: string } | null;

/** Stands in `busy` for a write about every row at once. */
export const EVERY_ROW = "*";

const api = <T>(url: string, init?: RequestInit) =>
  dashboardApi<T>(url, init, t("deliveryRates.failed"));
const reason = (error: unknown) =>
  error instanceof Error ? error.message : t("deliveryRates.failed");

export function useDeliveryRates(storeSlug?: string) {
  const [rates, setRates] = useState<Rate[] | null>(null);
  const [said, setSaid] = useState<Said>(null);
  const [busy, setBusy] = useState<string | null>(null);
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug ?? "")}/delivery-rates`;
  const refuse = useCallback((text: string) => setSaid({ tone: "danger", text }), []);

  const load = useCallback(async () => {
    if (!storeSlug) return;
    try {
      setRates((await api<{ rates: Rate[] }>(base)).rates);
      setSaid(null);
    } catch (error) {
      const denied = error instanceof DashboardApiError && error.code === "STAFF_PERMISSION_DENIED";
      refuse(denied ? t("deliveryRates.denied") : reason(error));
      setRates(null);
    }
  }, [base, refuse, storeSlug]);
  useEffect(() => void load(), [load]);

  /** One write: what it is about is held meanwhile, and what came of it is said. */
  async function write<T>(about: string, path: string, init: RequestInit, done: string) {
    setBusy(about);
    setSaid(null);
    try {
      const answer = await api<T>(`${base}${path}`, init);
      setSaid({ tone: "success", text: done });
      return answer;
    } catch (error) {
      refuse(reason(error));
      return null;
    } finally {
      setBusy(null);
    }
  }

  async function saveRow(governorate: string, change: RateChange, done: string) {
    const init = { method: "PUT", body: JSON.stringify(change) };
    const path = `/${encodeURIComponent(governorate)}`;
    const answer = await write<{ rate: Rate }>(governorate, path, init, done);
    if (!answer) return;
    setRates(
      (now) => now?.map((rate) => (rate.governorate === governorate ? answer.rate : rate)) ?? null
    );
  }

  /** «طبّق على الكل» and «اعتمد الأسعار»: every row at once. Answers whether it was written. */
  async function saveAll(path: string, init: RequestInit, done: string) {
    const answer = await write<{ rates: Rate[] }>(EVERY_ROW, path, init, done);
    if (answer) setRates(answer.rates);
    return answer !== null;
  }

  return { rates, said, busy, load, refuse, saveRow, saveAll };
}
