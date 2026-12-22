/**
 * ق-331 (24-د) — «روابط Webhooks»: the store's owner adds an https address, picks what it hears,
 * copies the signing secret once, sends a test, and reads the last twenty deliveries.
 */
import { useState } from "react";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import { Webhook as WebhookIcon } from "lucide-react";
import { t } from "@/i18n";
import { askDelete } from "@/components/ui/confirm-dialog";
import { OneTimeSecret } from "@/components/ui/one-time-secret";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";
import {
  DeliveryLog,
  NewWebhookForm,
  WebhookRow,
  type Delivery,
  type Webhook,
} from "./webhook-parts";

type Overview = {
  webhooks: Webhook[];
  deliveries: Delivery[];
  events: string[];
  maxAttempts: number;
};
type PingResult = { ok: boolean; status: number | null; error: string | null };

function useWebhooks(storeSlug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/webhooks`;
  const {
    data: overview,
    failure,
    act,
  } = useDashboardResource<Overview>(base, t("webhooks.failed"));
  const post = { method: "POST" } as const;
  return {
    overview,
    failure,
    add: (url: string, events: string[]) =>
      act(() =>
        dashboardApi<{ secret: string }>(base, { ...post, body: JSON.stringify({ url, events }) })
      ),
    ping: (id: string) =>
      act(() => dashboardApi<{ result: PingResult }>(`${base}/${id}/ping`, post)),
    enable: (id: string) => act(() => dashboardApi(`${base}/${id}/enable`, post)),
    remove: (id: string) => act(() => dashboardApi(`${base}/${id}`, { method: "DELETE" })),
  };
}

function Intro() {
  return (
    <>
      <h2 className="flex items-center gap-2 text-lg font-black text-codiq-text">
        <WebhookIcon className="h-5 w-5 text-codiq-accent" /> {t("webhooks.title")}
      </h2>
      <p className="text-sm leading-6 text-codiq-text-secondary">{t("webhooks.intro")}</p>
      <p className="text-xs leading-5 text-codiq-text-muted">
        {t("webhooks.signing")}{" "}
        <code dir="ltr" className="rounded bg-codiq-surface-sunken px-1">
          Codiq-Signature: t=…,v1=…
        </code>{" "}
        {t("webhooks.thin")}
      </p>
    </>
  );
}

export function WebhooksPanel({ storeSlug }: { storeSlug?: string }) {
  const hooks = useWebhooks(storeSlug ?? "");
  const [secret, setSecret] = useState<string | null>(null);
  async function add(url: string, events: string[]) {
    const made = await hooks.add(url, events);
    if (made) setSecret(made.secret);
    return made !== null;
  }
  async function ping(hook: Webhook) {
    const answer = await hooks.ping(hook.id);
    if (!answer) return;
    const { result } = answer;
    notifyDone(
      result.ok
        ? t("webhooks.pingOk", { status: result.status ?? "" })
        : t("webhooks.pingFailed", { error: result.error ?? "" })
    );
  }
  async function remove(hook: Webhook) {
    if (!(await askDelete(t("webhooks.deleteAsk", { url: hook.url }), t("webhooks.delete"))))
      return;
    if (await hooks.remove(hook.id)) notifyDone(t("webhooks.deleted"));
  }
  async function enable(hook: Webhook) {
    if (await hooks.enable(hook.id)) notifyDone(t("webhooks.enabled"));
  }
  const { overview } = hooks;
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="webhooks">
      <Intro />
      <NewWebhookForm events={overview?.events ?? []} add={add} />
      {secret ? <OneTimeSecret secret={secret} testId="webhook-secret" /> : null}
      {hooks.failure ? (
        <Notice tone="danger">{hooks.failure}</Notice>
      ) : null}
      {overview && overview.webhooks.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("webhooks.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(overview?.webhooks ?? []).map((hook) => (
          <WebhookRow
            key={hook.id}
            hook={hook}
            onPing={() => void ping(hook)}
            onEnable={() => void enable(hook)}
            onDelete={() => void remove(hook)}
          />
        ))}
      </ul>
      <h3 className="font-bold text-codiq-text">{t("webhooks.log")}</h3>
      <DeliveryLog deliveries={overview?.deliveries ?? []} max={overview?.maxAttempts ?? 8} />
    </Card>
  );
}
