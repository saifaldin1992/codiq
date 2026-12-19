/**
 * ق-323 (ت-9) — «مفاتيح API»: the store's owner makes a key, copies it once, and revokes it.
 * The server keeps only a hash, so the secret on this screen is the only copy there will be.
 */
import { useCallback, useEffect, useState } from "react";
import { Copy, KeyRound } from "lucide-react";
import { t } from "@/i18n";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { askDelete } from "@/components/ui/confirm-dialog";
import { dashboardApi } from "@/lib/dashboard-api";
import { copyAndNotify, notifyDone } from "@/lib/notify";
import { formatWhen } from "@/components/pos-review-queue";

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
  const [keys, setKeys] = useState<Key[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(() => {
    dashboardApi<{ keys: Key[] }>(base)
      .then((answer) => setKeys(answer.keys))
      .catch((error: Error) => setFailure(error.message));
  }, [base]);
  useEffect(load, [load]);
  const act = async <T,>(run: () => Promise<T>) => {
    setFailure(null);
    try {
      const answer = await run();
      load();
      return answer;
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("apiKeys.failed"));
      return null;
    }
  };
  const create = (name: string) =>
    act(() =>
      dashboardApi<{ secret: string }>(base, { method: "POST", body: JSON.stringify({ name }) })
    );
  const revoke = (id: string) => act(() => dashboardApi(`${base}/${id}`, { method: "DELETE" }));
  return { keys, failure, create, revoke };
}

function NewSecret({ secret }: { secret: string }) {
  return (
    <div
      className="space-y-2 rounded-xl border border-codiq-warning bg-codiq-warning-soft p-3"
      data-testid="api-key-secret"
    >
      <p className="text-sm font-bold text-codiq-text">{t("apiKeys.secretTitle")}</p>
      <code dir="ltr" className="block break-all text-xs text-codiq-text">
        {secret}
      </code>
      <p className="text-xs text-codiq-text-secondary">{t("apiKeys.secretWarning")}</p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        onClick={() => void copyAndNotify(secret, t("apiKeys.copied"))}
      >
        <Copy className="h-4 w-4" /> {t("apiKeys.copy")}
      </Button>
    </div>
  );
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
      {secret ? <NewSecret secret={secret} /> : null}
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
    <section className="space-y-4 rounded-2xl bg-codiq-surface p-5" data-testid="api-keys">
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
        <p role="alert" className="text-sm text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {keys && keys.length === 0 ? (
        <p className="text-sm text-codiq-text-muted">{t("apiKeys.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(keys ?? []).map((entry) => (
          <KeyRow key={entry.id} entry={entry} onRevoke={() => void cancel(entry)} />
        ))}
      </ul>
    </section>
  );
}
