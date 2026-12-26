/** ق-518 — the owner frees a market number nobody confirmed, once he made sure whose it is. */
import { useState } from "react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { useAct } from "@/hooks/useAct";
import { t } from "@/i18n";
import { notifyDone } from "@/lib/notify";
import { freeMarketNumber } from "@/lib/platform-customers";

export function FreeNumber({ phone, onFreed }: { phone: string; onFreed: () => void }) {
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const press = async () => {
    const sure = await askConfirm(
      t("platformCustomers.free.ask", { phone: `\u2066${phone}\u2069` }),
      {
        confirmLabel: t("platformCustomers.free"),
        detail: t("platformCustomers.free.detail"),
        destructive: true,
      }
    );
    if (!sure || !(await act(() => freeMarketNumber(phone)))) return;
    notifyDone(t("platformCustomers.free.done"));
    onFreed();
  };
  return (
    <>
      <Button
        type="button"
        variant="outline"
        size="xs"
        disabled={busy}
        data-testid="customer-free-number"
        onClick={() => void press()}
      >
        {t("platformCustomers.free")}
      </Button>
      <Notice tone="danger" size="sm">
        {failure}
      </Notice>
    </>
  );
}
