import { RefreshCw, ShieldAlert } from "lucide-react";
import { Button } from "@/components/ui/button";
import { salesPhrase, TillDialog } from "./shared";
import { t } from "@/i18n";
import type { TillView } from "./use-till";

/** The device was unpaired: its own state, not an error toast. */
export function RevokedPanel({
  till: { revoked, queueState, reloadAfterRevoke },
}: {
  till: TillView;
}) {
  return (
    revoked && (
      <TillDialog label="الجهاز ملغى" panel="revoked">
        <ShieldAlert className="mx-auto mb-4 h-10 w-10 text-codiq-danger" />
        <h2 className="mb-2 text-lg font-bold">هذا الجهاز أُلغي ربطه</h2>
        {queueState.pending + queueState.failed > 0 && (
          <p
            data-testid="till-queue-revoked-count"
            className="mb-4 rounded-2xl bg-codiq-warning-soft px-4 py-3 text-sm font-bold leading-6 text-codiq-warning"
          >
            {t("till.keptHere", { sales: salesPhrase(queueState.pending + queueState.failed) })}
          </p>
        )}
        <p className="mb-6 text-sm leading-7 text-codiq-text-muted">
          نادِ المدير: البيعة لم تُسجَّل، والسلة محفوظة كما هي. بعد ربط جهاز جديد من الإعدادات اضغط
          «تحديث الأجهزة» وأكمل من حيث توقفت.
        </p>
        <Button
          data-testid="till-revoked-reload"
          className="w-full font-bold"
          onClick={reloadAfterRevoke}
        >
          <RefreshCw className="h-4 w-4" /> تحديث الأجهزة
        </Button>
      </TillDialog>
    )
  );
}
