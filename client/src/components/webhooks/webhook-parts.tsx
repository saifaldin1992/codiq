/** ق-331 — the pieces of the «Webhooks» screen: one address, the new-address form, the log. */
import { useState } from "react";
import { t } from "@/i18n";
import type { MessageKey } from "@/i18n/ar";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { formatWhen } from "@/components/pos-review-queue";

export type Webhook = {
  id: string;
  url: string;
  events: string[];
  createdAt: string;
  disabledAt: string | null;
  lastSuccessAt: string | null;
  /** Messages lost since something last arrived there; three stop it (ق-568). */
  lostInARow: number;
};

export type Delivery = {
  id: string;
  webhookId: string;
  event: string;
  status: "pending" | "delivered" | "failed";
  attempts: number;
  lastStatus: number | null;
  lastError: string | null;
  createdAt: string;
  nextAttemptAt: string;
};

const eventLabel = (event: string) => t(`webhooks.event.${event}` as MessageKey);

export function WebhookRow({
  hook,
  onPing,
  onEnable,
  onDelete,
}: {
  hook: Webhook;
  onPing: () => void;
  onEnable: () => void;
  onDelete: () => void;
}) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-testid={`webhook-${hook.id}`}>
      <div className="min-w-0 flex-1">
        <p dir="ltr" className="break-all text-start font-bold text-codiq-text">
          {hook.url}
        </p>
        <p className="text-xs text-codiq-text-muted">
          {hook.events.map(eventLabel).join(" · ")} · {t("webhooks.lastSuccess")}{" "}
          {hook.lastSuccessAt ? formatWhen(hook.lastSuccessAt) : t("webhooks.never")}
        </p>
        <p
          className={`text-xs font-bold ${hook.disabledAt ? "text-codiq-danger" : "text-codiq-success"}`}
          data-testid="webhook-state"
        >
          {hook.disabledAt ? t("webhooks.stopped") : t("webhooks.active")}
          {!hook.disabledAt && hook.lostInARow > 0 ? (
            <span className="text-codiq-danger" data-testid="webhook-lost">
              {" · "}
              {t(hook.lostInARow === 1 ? "webhooks.lost.1" : "webhooks.lost.2")}
            </span>
          ) : null}
        </p>
      </div>
      {hook.disabledAt ? (
        <Button type="button" size="sm" onClick={onEnable}>
          {t("webhooks.enable")}
        </Button>
      ) : (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={onPing}
          data-testid="webhook-ping"
        >
          {t("webhooks.ping")}
        </Button>
      )}
      <Button type="button" variant="outline" size="sm" onClick={onDelete}>
        {t("webhooks.delete")}
      </Button>
    </li>
  );
}

export function NewWebhookForm({
  events,
  add,
}: {
  events: string[];
  add: (url: string, events: string[]) => Promise<boolean>;
}) {
  const [url, setUrl] = useState("");
  const [chosen, setChosen] = useState<string[]>(["order.created"]);
  const [busy, setBusy] = useState(false);
  const toggle = (event: string) =>
    setChosen((now) => (now.includes(event) ? now.filter((e) => e !== event) : [...now, event]));
  async function submit() {
    setBusy(true);
    const done = await add(url.trim(), chosen);
    setBusy(false);
    if (done) setUrl("");
  }
  return (
    <form
      className="space-y-3"
      onSubmit={(event) => {
        event.preventDefault();
        void submit();
      }}
    >
      <label className="flex flex-col gap-1 text-sm text-codiq-text">
        {t("webhooks.url")}
        <Input
          dir="ltr"
          type="url"
          value={url}
          maxLength={500}
          placeholder="https://"
          onChange={(event) => setUrl(event.target.value)}
          data-testid="webhook-url"
        />
      </label>
      <fieldset className="flex flex-wrap gap-4 text-sm text-codiq-text">
        <legend className="mb-1">{t("webhooks.events")}</legend>
        {events.map((event) => (
          <label key={event} className="flex items-center gap-2">
            <input
              type="checkbox"
              checked={chosen.includes(event)}
              onChange={() => toggle(event)}
              data-testid={`webhook-event-${event}`}
            />
            {eventLabel(event)}
          </label>
        ))}
      </fieldset>
      <Button
        type="submit"
        disabled={busy || !url.trim() || chosen.length === 0}
        data-testid="webhook-add"
      >
        {t("webhooks.add")}
      </Button>
    </form>
  );
}

export function DeliveryLog({ deliveries, max }: { deliveries: Delivery[]; max: number }) {
  if (deliveries.length === 0)
    return <p className="text-sm text-codiq-text-muted">{t("webhooks.logEmpty")}</p>;
  return (
    <ul className="divide-y divide-codiq-border text-sm" data-testid="webhook-log">
      {deliveries.map((row) => (
        <li key={row.id} className="flex flex-wrap gap-x-3 py-2">
          <span className="font-bold text-codiq-text">{eventLabel(row.event)}</span>
          <span className="text-codiq-text-secondary">
            {t(`webhooks.status.${row.status}` as MessageKey)}
          </span>
          <span className="text-codiq-text-muted">
            {t("webhooks.attempts", { n: row.attempts, max })}
          </span>
          {row.status === "pending" && row.attempts > 0 ? (
            <span className="text-codiq-text-muted">
              {t("webhooks.nextTry")} {formatWhen(row.nextAttemptAt)}
            </span>
          ) : null}
          {row.lastError ? (
            <span dir="ltr" className="w-full truncate text-xs text-codiq-danger">
              {row.lastError}
            </span>
          ) : null}
          <span className="text-xs text-codiq-text-muted">{formatWhen(row.createdAt)}</span>
        </li>
      ))}
    </ul>
  );
}
