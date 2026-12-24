/**
 * ق-498 — the reversal of an order returned after the automatic window. The order is named by its
 * store and its number there; it is written once and never edited, so it asks first.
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

export function ReturnAdjustment(props: { onDone: (notice: string) => void }) {
  const [store, setStore] = useState<Target | null>(null);
  const [number, setNumber] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const orderNumber = number.trim();

  async function record(chosen: Target) {
    const names = { store: chosen.name, number: orderNumber };
    const asked = { confirmLabel: say("adjustButton"), detail: say("adjustDetail") };
    if (!(await askConfirm(say("adjustAsk", names), { ...asked, destructive: true }))) return;
    await act(async () => {
      setFailure(null);
      await dashboardApi("/api/platform/finance/adjustments", {
        method: "POST",
        body: JSON.stringify({ storeSlug: chosen.value, orderNumber, note: say("adjustNote") }),
      });
      setNumber("");
      props.onDone(say("adjusted", names));
    });
  }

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
