/**
 * ق-498 — the reversal of an order returned after the automatic window. The order is named by its
 * store and its number there; it is written once and never edited, so it asks first, naming the
 * amount (ق-514).
 */
import { useState } from "react";
import { Scale } from "lucide-react";
import { type Target, TargetPicker } from "@/components/platform-target";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { TextField } from "@/components/ui/field";
import { Notice } from "@/components/ui/notice";
import { SectionLabel } from "@/components/ui/section-label";
import { useAct } from "@/hooks/useAct";
import { accountText as say } from "@/lib/account";
import { dashboardApi } from "@/lib/dashboard-api";
import { iqd } from "@/lib/locale";

type Reversal = { orderNumber: string; subtotalIqd: number; commissionIqd: number };

/** The server names the amount first, or says why there is nothing to reverse. */
async function reverse(chosen: Target, orderNumber: string) {
  const query = new URLSearchParams({ storeSlug: chosen.value, orderNumber });
  const { preview } = await dashboardApi<{ preview: Reversal }>(
    `/api/platform/finance/adjustments/preview?${query}`
  );
  const names = { store: chosen.name, number: preview.orderNumber };
  const amounts = { amount: iqd(preview.subtotalIqd), fee: iqd(preview.commissionIqd) };
  const sure = await askConfirm(say("adjustAsk", { ...names, ...amounts }), {
    confirmLabel: say("adjustButton"),
    detail: say("adjustDetail", amounts),
    destructive: true,
  });
  if (!sure) return false;
  await dashboardApi("/api/platform/finance/adjustments", {
    method: "POST",
    body: JSON.stringify({ storeSlug: chosen.value, orderNumber, note: say("adjustNote") }),
  });
  return say("adjusted", names);
}

export function ReturnAdjustment(props: { onDone: (notice: string) => void }) {
  const [store, setStore] = useState<Target | null>(null);
  const [number, setNumber] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const orderNumber = number.trim();

  const record = (chosen: Target) =>
    act(async () => {
      setFailure(null);
      const done = await reverse(chosen, orderNumber);
      if (!done) return;
      setNumber("");
      props.onDone(done);
    });

  return (
    <Card look="lg soft" className="space-y-3">
      <SectionLabel icon={Scale}>{say("adjustTitle")}</SectionLabel>
      <TargetPicker kind="store" target={store} onChange={setStore} testId="finance-adjust-store" />
      <form
        className="flex flex-wrap items-center gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          if (store) void record(store);
        }}
      >
        <TextField
          data-testid="finance-adjust-order"
          aria-label={say("adjustOrder")}
          placeholder={say("adjustOrder")}
          value={number}
          onChange={(event) => setNumber(event.target.value)}
          inputMode="numeric"
          fieldSize="sm"
          className="flex-1"
        />
        <Button
          type="submit"
          size="sm"
          variant="destructive-soft"
          data-testid="finance-adjust-submit"
          disabled={busy || !store || !orderNumber}
        >
          {say("adjustButton")}
        </Button>
      </form>
      <Notice tone="danger">{failure}</Notice>
    </Card>
  );
}
