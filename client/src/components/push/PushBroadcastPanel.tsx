/**
 * ق-322 — «إشعار للمتابعين»: the store's short message to the phones of the market shoppers who
 * follow it and said yes to offers. Once a week, by day; the server enforces both and the
 * three-a-week cap of each shopper, this screen only says so before he presses the button.
 */
import { useCallback, useEffect, useState } from "react";
import { BellRing } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { formatWhen } from "@/components/pos-review-queue";
import { Notice } from "@/components/ui/notice";

type Sent = {
  id: string;
  body: string;
  createdAt: string;
  finishedAt: string | null;
  audience: number;
  reached: number;
};
type Overview = {
  broadcasts: Sent[];
  audience: number;
  nextAllowedAt: string | null;
  on: boolean;
};

const MAX = 120;
const FIELD =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm";

function useBroadcasts(storeSlug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/push/broadcasts`;
  const [overview, setOverview] = useState<Overview | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(() => {
    dashboardApi<Overview>(base)
      .then(setOverview)
      .catch((error: Error) => setFailure(error.message));
  }, [base]);
  useEffect(load, [load]);
  const send = async (body: string) => {
    setFailure(null);
    try {
      await dashboardApi(base, { method: "POST", body: JSON.stringify({ body }) });
      load();
      return true;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("pushBroadcast.failed"));
      return false;
    }
  };
  return { overview, failure, send };
}

function History({ broadcasts }: { broadcasts: Sent[] }) {
  if (!broadcasts.length) {
    return <p className="text-sm text-codiq-text-muted">{t("pushBroadcast.empty")}</p>;
  }
  return (
    <ul className="divide-y divide-codiq-border">
      {broadcasts.map((sent) => (
        <li key={sent.id} className="py-3" data-testid={`push-broadcast-${sent.id}`}>
          <p className="text-sm text-codiq-text">{sent.body}</p>
          <p className="text-xs text-codiq-text-muted">
            {formatWhen(sent.createdAt)} ·{" "}
            {sent.finishedAt
              ? t("pushBroadcast.reached", { reached: sent.reached, audience: sent.audience })
              : t("pushBroadcast.sending")}
          </p>
        </li>
      ))}
    </ul>
  );
}

function Composer({
  overview,
  send,
}: {
  overview: Overview;
  send: (body: string) => Promise<boolean>;
}) {
  const [body, setBody] = useState("");
  const [busy, setBusy] = useState(false);
  if (!overview.on)
    return <p className="text-sm text-codiq-text-muted">{t("pushBroadcast.off")}</p>;
  if (overview.nextAllowedAt) {
    return (
      <p className="text-sm font-semibold text-codiq-text" data-testid="push-broadcast-next">
        {t("pushBroadcast.next", { date: formatWhen(overview.nextAllowedAt) })}
      </p>
    );
  }
  async function submit() {
    const count = overview.audience;
    if (
      !(await askConfirm(t("pushBroadcast.ask", { count }), {
        confirmLabel: t("pushBroadcast.send"),
      }))
    )
      return;
    setBusy(true);
    const ok = await send(body.trim());
    setBusy(false);
    if (ok) {
      setBody("");
      notifyDone(t("pushBroadcast.sent"));
    }
  }
  return (
    <div className="space-y-2">
      <textarea
        aria-label={t("pushBroadcast.body")}
        placeholder={t("pushBroadcast.body")}
        maxLength={MAX}
        rows={3}
        className={FIELD}
        value={body}
        onChange={(event) => setBody(event.target.value)}
        data-testid="push-broadcast-body"
      />
      <div className="flex items-center justify-between gap-2">
        <span className="text-xs text-codiq-text-muted" dir="ltr">
          {body.length}/{MAX}
        </span>
        <Button
          type="button"
          disabled={busy || !body.trim()}
          onClick={() => void submit()}
          data-testid="push-broadcast-send"
        >
          {t("pushBroadcast.send")}
        </Button>
      </div>
    </div>
  );
}

export function PushBroadcastPanel({ storeSlug }: { storeSlug?: string }) {
  const { overview, failure, send } = useBroadcasts(storeSlug ?? "");
  return (
    <section className="space-y-4 rounded-2xl bg-codiq-surface p-5" data-testid="push-broadcast">
      <h2 className="flex items-center gap-2 text-lg font-black text-codiq-text">
        <BellRing className="h-5 w-5 text-codiq-accent" /> {t("pushBroadcast.title")}
      </h2>
      <p className="text-sm leading-6 text-codiq-text-secondary">{t("pushBroadcast.intro")}</p>
      <p className="text-xs leading-5 text-codiq-text-muted">{t("pushBroadcast.rules")}</p>
      {overview ? (
        <>
          <p className="text-sm font-bold text-codiq-text" data-testid="push-broadcast-audience">
            {t("pushBroadcast.audience", { count: overview.audience })}
          </p>
          <Composer overview={overview} send={send} />
        </>
      ) : null}
      {failure ? (
        <Notice tone="danger">{failure}</Notice>
      ) : null}
      <h3 className="text-sm font-bold text-codiq-text">{t("pushBroadcast.history")}</h3>
      {overview ? <History broadcasts={overview.broadcasts} /> : null}
    </section>
  );
}
