/** ق-566 — a store's mail of a new order to its merchant: the owner alone may stop it. */
import { useCallback, useEffect, useState } from "react";
import { Card } from "@/components/ui/card";
import { NotRead } from "@/components/ui/not-read";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { usePlatformMay } from "@/lib/platform-may";

type Answer = { orderMail: boolean };

export function OrderMailSwitch({ storeSlug }: { storeSlug: string }) {
  const [on, setOn] = useState<boolean | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const isOwner = usePlatformMay()("owner");
  const url = `/api/platform/stores/${encodeURIComponent(storeSlug)}/messaging-caps`;
  const ask = useCallback(
    async (init?: RequestInit) => {
      setBusy(true);
      try {
        setOn((await dashboardApi<Answer>(url, init)).orderMail);
        setFailure(null);
      } catch (error) {
        setFailure(failureText(error, t("directory.orderMailFailed")));
      } finally {
        setBusy(false);
      }
    },
    [url]
  );
  useEffect(() => void ask(), [ask]);
  if (on === null) return failure ? <NotRead why={failure} onRetry={() => void ask()} /> : null;
  return (
    <Card as="section" look="sm line" className="mt-3">
      <label className="flex items-center justify-between gap-3 text-sm font-black text-codiq-text">
        {t("directory.orderMail")}
        <input
          type="checkbox"
          className="h-5 w-5 accent-codiq-accent"
          data-testid="store-order-mail"
          checked={on}
          disabled={busy || !isOwner}
          onChange={(event) =>
            void ask({ method: "PUT", body: JSON.stringify({ orderMail: event.target.checked }) })
          }
        />
      </label>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{t("directory.orderMailHint")}</p>
      {failure ? (
        <p role="alert" className="mt-1 text-xs text-codiq-danger">
          {failure}
        </p>
      ) : null}
    </Card>
  );
}
