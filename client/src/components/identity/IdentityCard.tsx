/**
 * Ideas study ل-6 (ق-289) — the merchant's identity card on the market profile: where his store
 * stands (verified, waiting, days left, hidden), why a document was refused, and the form that
 * sends one photo of a document. The photo is seen by the platform's owner alone and deleted at
 * his decision; the card says so before anything is sent.
 */
import { useCallback, useEffect, useState } from "react";
import { BadgeCheck, IdCard } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { dayFormat } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import {
  DOCUMENT_KINDS,
  documentKindLabel,
  fetchStoreIdentity,
  sendIdentity,
  type DocumentKind,
  type StoreIdentity,
} from "@/lib/store-identity";

const FIELD =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm " +
  "text-codiq-text outline-none focus:border-codiq-accent";
const DAY = 24 * 60 * 60 * 1000;
const day = (iso: string) => dayFormat.format(new Date(iso));

/** The one line that says where the store stands. */
function standing(identity: StoreIdentity): { text: string; tone: "ok" | "warn" | "info" } {
  if (identity.identityVerifiedAt)
    return {
      tone: "ok",
      text: t("identity.verified", {
        date: day(identity.identityVerifiedAt),
        kind: documentKindLabel(identity.identityDocumentKind),
      }),
    };
  if (identity.latestRequest?.status === "pending")
    return {
      tone: "info",
      text: t("identity.pending", { date: day(identity.latestRequest.createdAt) }),
    };
  if (identity.marketHiddenUnverified) return { tone: "warn", text: t("identity.hidden") };
  if (identity.identityDueAt && identity.marketStatus === "listed") {
    const days = Math.ceil((new Date(identity.identityDueAt).getTime() - Date.now()) / DAY);
    return { tone: "warn", text: days > 0 ? t("identity.due", { days }) : t("identity.dueToday") };
  }
  return { tone: "info", text: t("identity.notListed", { days: identity.graceDays }) };
}

const TONE = {
  ok: "bg-codiq-success-soft text-codiq-success",
  warn: "bg-codiq-danger-soft text-codiq-danger",
  info: "bg-codiq-accent-soft text-codiq-accent-on-soft",
};

type Draft = { kind: DocumentKind; number: string; image: File | null };

/** Sends one draft; says so with a toast and reloads the card, or keeps the server's reason. */
function useSendIdentity(storeSlug: string, onSent: () => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function send({ kind, number, image }: Draft) {
    if (!image) return;
    setBusy(true);
    setFailure(null);
    try {
      await sendIdentity(storeSlug, { documentKind: kind, documentNumber: number, image });
      notifyDone(t("identity.sent"));
      onSent();
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("identity.failed"));
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, send };
}

const LABEL = "grid gap-1 text-xs font-bold text-codiq-text-muted";

function DraftFields({ draft, edit }: { draft: Draft; edit: (patch: Partial<Draft>) => void }) {
  return (
    <>
      <label className={LABEL}>
        {t("identity.kind")}
        <select
          data-testid="identity-kind"
          className={FIELD}
          value={draft.kind}
          onChange={(event) => edit({ kind: event.target.value as DocumentKind })}
        >
          {DOCUMENT_KINDS.map((code) => (
            <option key={code} value={code}>
              {documentKindLabel(code)}
            </option>
          ))}
        </select>
      </label>
      <label className={LABEL}>
        {t("identity.number")}
        <input
          data-testid="identity-number"
          className={FIELD}
          maxLength={40}
          value={draft.number}
          onChange={(event) => edit({ number: event.target.value })}
        />
      </label>
      <label className={`${LABEL} sm:col-span-2`}>
        {t("identity.image")}
        <input
          data-testid="identity-image"
          type="file"
          accept="image/jpeg,image/png,image/webp"
          className={FIELD}
          onChange={(event) => edit({ image: event.target.files?.[0] ?? null })}
        />
      </label>
    </>
  );
}

function IdentityForm({ storeSlug, onSent }: { storeSlug: string; onSent: () => void }) {
  const [draft, setDraft] = useState<Draft>({ kind: "national_id", number: "", image: null });
  const { busy, failure, send } = useSendIdentity(storeSlug, onSent);
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <DraftFields draft={draft} edit={(patch) => setDraft((now) => ({ ...now, ...patch }))} />
      <p className="text-xs leading-6 text-codiq-text-muted sm:col-span-2">
        {t("identity.privacy")}
      </p>
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger sm:col-span-2">
          {failure}
        </p>
      ) : null}
      <Button
        type="button"
        data-testid="identity-send"
        disabled={!draft.image || busy}
        onClick={() => void send(draft)}
        className="w-fit rounded-xl"
      >
        {busy ? t("identity.sending") : t("identity.send")}
      </Button>
    </div>
  );
}

export function IdentityCard({ storeSlug }: { storeSlug: string }) {
  const [identity, setIdentity] = useState<StoreIdentity | null>(null);
  const reload = useCallback(() => {
    fetchStoreIdentity(storeSlug)
      .then(setIdentity)
      .catch(() => setIdentity(null));
  }, [storeSlug]);
  useEffect(reload, [reload]);
  if (!identity) return null;
  const line = standing(identity);
  const canSend = !identity.identityVerifiedAt && identity.latestRequest?.status !== "pending";
  const refused = identity.latestRequest?.status === "rejected" ? identity.latestRequest : null;
  return (
    <section
      data-testid="identity-card"
      className="space-y-4 rounded-[24px] border border-codiq-border bg-codiq-surface p-5 shadow-sm"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          {identity.identityVerifiedAt ? (
            <BadgeCheck className="h-5 w-5" />
          ) : (
            <IdCard className="h-5 w-5" />
          )}
        </span>
        <div>
          <h2 className="font-black text-codiq-text">{t("identity.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{t("identity.intro")}</p>
        </div>
      </div>
      <p
        data-testid="identity-standing"
        className={`rounded-2xl px-4 py-3 text-sm font-semibold ${TONE[line.tone]}`}
      >
        {line.text}
      </p>
      {refused && canSend ? (
        <p className="text-sm font-semibold text-codiq-danger">
          {t("identity.rejected", { note: refused.decisionNote ?? "" })}
        </p>
      ) : null}
      {canSend ? <IdentityForm storeSlug={storeSlug} onSent={reload} /> : null}
    </section>
  );
}
