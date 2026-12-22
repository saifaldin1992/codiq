/**
 * ق-323 (ت-9) — «مفاتيح API»: the store's owner makes a key, copies it once, and revokes it.
 * The server keeps only a hash, so the secret on this screen is the only copy there will be.
 */
import { useState } from "react";
import { useDashboardResource } from "@/lib/use-dashboard-resource";
import { KeyRound } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askDelete } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";
import { OneTimeSecret } from "@/components/ui/one-time-secret";
import { formatWhen } from "@/components/pos-review-queue";
import { Notice } from "@/components/ui/notice";
import { Card } from "@/components/ui/card";

type Key = {
  id: string;
  name: string;
  prefix: string;
  lastUsedAt: string | null;
  revokedAt: string | null;
  createdAt: string;
};

function useKeys(storeSlug: string) {
  const base = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/api-keys`;
  const { data, failure, act } = useDashboardResource<{ keys: Key[] }>(base, t("apiKeys.failed"));
  const create = (name: string) =>
    act(() =>
      dashboardApi<{ secret: string }>(base, { method: "POST", body: JSON.stringify({ name }) })
    );
  const revoke = (id: string) => act(() => dashboardApi(`${base}/${id}`, { method: "DELETE" }));
  return { keys: data?.keys ?? null, failure, create, revoke };
}

function KeyRow({ entry, onRevoke }: { entry: Key; onRevoke: () => void }) {
  return (
    <li className="flex flex-wrap items-center gap-3 py-3" data-testid={`api-key-${entry.id}`}>
      <div className="min-w-0 flex-1">
        <p className="font-bold text-codiq-text">{entry.name}</p>
        <p className="text-xs text-codiq-text-muted">
          <span dir="ltr">{entry.prefix}…</span> · {t("apiKeys.created")}{" "}
          {formatWhen(entry.createdAt)} · {t("apiKeys.lastUsed")}{" "}
          {entry.lastUsedAt ? formatWhen(entry.lastUsedAt) : t("apiKeys.never")}
        </p>
      </div>
      {entry.revokedAt ? (
        <span className="text-xs font-bold text-codiq-text-muted">{t("apiKeys.revoked")}</span>
      ) : (
        <Button type="button" variant="outline" size="sm" onClick={onRevoke}>
          {t("apiKeys.revoke")}
        </Button>
      )}
    </li>
  );
}

function NewKeyForm({ create }: { create: (name: string) => Promise<{ secret: string } | null> }) {
  const [name, setName] = useState("");
  const [secret, setSecret] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function submit() {
    setBusy(true);
    const made = await create(name.trim());
    setBusy(false);
    if (!made) return;
    setSecret(made.secret);
    setName("");
  }
  return (
    <>
      <form
        className="flex flex-wrap items-end gap-2"
        onSubmit={(event) => {
          event.preventDefault();
          void submit();
        }}
      >
        <label className="flex min-w-[220px] flex-1 flex-col gap-1 text-sm text-codiq-text">
          {t("apiKeys.name")}
          <Input
            value={name}
            maxLength={60}
            onChange={(event) => setName(event.target.value)}
            data-testid="api-key-name"
          />
        </label>
        <Button type="submit" disabled={busy || !name.trim()} data-testid="api-key-create">
          {t("apiKeys.create")}
        </Button>
      </form>
      {secret ? <OneTimeSecret secret={secret} testId="api-key-secret" /> : null}
    </>
  );
}

export function ApiKeysPanel({ storeSlug }: { storeSlug?: string }) {
  const { keys, failure, create, revoke } = useKeys(storeSlug ?? "");
  async function cancel(entry: Key) {
    if (!(await askDelete(t("apiKeys.revokeAsk", { name: entry.name }), t("apiKeys.revoke"))))
      return;
    if (await revoke(entry.id)) notifyDone(t("apiKeys.revokedNow"));
  }
  return (
    <Card as="section" look="lg soft" className="space-y-4" data-testid="api-keys">
      <h2 className="flex items-center gap-2 text-lg font-black text-codiq-text">
        <KeyRound className="h-5 w-5 text-codiq-accent" /> {t("apiKeys.title")}
      </h2>
      <p className="text-sm leading-6 text-codiq-text-secondary">{t("apiKeys.intro")}</p>
      <p className="text-xs text-codiq-text-muted">
        {t("apiKeys.usage")}{" "}
        <code dir="ltr" className="rounded bg-codiq-surface-sunken px-1">
          Authorization: Bearer cdq_…
        </code>
      </p>
      <NewKeyForm create={create} />
      {failure ? (
        <Notice tone="danger">{failure}</Notice>
      ) : null}
      {keys && keys.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("apiKeys.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(keys ?? []).map((entry) => (
          <KeyRow key={entry.id} entry={entry} onRevoke={() => void cancel(entry)} />
        ))}
      </ul>
    </Card>
  );
}
