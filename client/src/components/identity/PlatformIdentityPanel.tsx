/**
 * Ideas study ل-6 (ق-289) — «توثيق المتاجر», the owner's screen: the requests waiting for him
 * (oldest first) with the document itself, the stores not verified yet and when each leaves the
 * market, and the verified ones with who verified them. His decision deletes the document.
 */
import { useCallback, useEffect, useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { dayFormat } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import {
  decideIdentity,
  documentKindLabel,
  fetchIdentityQueue,
  identityDocumentUrl,
  verifyStoreMyself,
  type IdentityFilter,
  type IdentityStore,
  type PendingIdentity,
} from "@/lib/store-identity";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";

const FILTERS: IdentityFilter[] = ["pending", "unverified", "verified"];
const day = (iso: string) => dayFormat.format(new Date(iso));
const failed = (error: unknown) => (error instanceof Error ? error.message : t("identity.failed"));

function useQueue(filter: IdentityFilter) {
  const [requests, setRequests] = useState<PendingIdentity[]>([]);
  const [stores, setStores] = useState<IdentityStore[]>([]);
  const [next, setNext] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(
    async (cursor: string | null) => {
      try {
        const page = await fetchIdentityQueue(filter, cursor);
        setRequests((rows) => [...(cursor ? rows : []), ...(page.requests ?? [])]);
        setStores((rows) => [...(cursor ? rows : []), ...(page.stores ?? [])]);
        setNext(page.nextCursor);
        setFailure(null);
      } catch (error) {
        setFailure(failed(error));
      }
    },
    [filter]
  );
  useEffect(() => {
    void load(null);
  }, [load]);
  return { requests, stores, next, failure, load };
}

function useDecide(entry: PendingIdentity, note: string, onDecided: () => void) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function decide(decision: "approve" | "reject") {
    setBusy(true);
    setFailure(null);
    try {
      await decideIdentity(entry.id, decision, note);
      notifyDone(t(decision === "approve" ? "identity.owner.approved" : "identity.owner.rejected"));
      onDecided();
    } catch (error) {
      setFailure(failed(error));
    } finally {
      setBusy(false);
    }
  }
  return { busy, failure, decide };
}

/** Whose document it is: the store, the kind and number, the merchant and when it was sent. */
function RequestFacts({ entry }: { entry: PendingIdentity }) {
  const owner = entry.store.merchant;
  return (
    <>
      <p className="font-black text-codiq-text">{entry.store.name}</p>
      <p className="text-codiq-text-muted">
        {documentKindLabel(entry.documentKind)} ·{" "}
        {entry.documentNumber
          ? t("identity.owner.numberLine", { number: entry.documentNumber })
          : t("identity.owner.noNumber")}
      </p>
      <p className="text-xs text-codiq-text-muted">
        {t("identity.owner.merchant", { name: owner.ownerName ?? "—", phone: owner.phone ?? "—" })}
        {" · "}
        {t("identity.owner.sentAt", { date: day(entry.createdAt) })}
      </p>
    </>
  );
}

function RequestCard({ entry, onDecided }: { entry: PendingIdentity; onDecided: () => void }) {
  const [note, setNote] = useState("");
  const { busy, failure, decide } = useDecide(entry, note, onDecided);
  return (
    <li
      data-testid={`identity-request-${entry.store.slug}`}
      className="grid gap-4 py-4 md:grid-cols-[220px_1fr]"
    >
      <a href={identityDocumentUrl(entry.id)} target="_blank" rel="noreferrer">
        <img
          loading="lazy"
          src={identityDocumentUrl(entry.id)}
          alt={t("identity.owner.document", { store: entry.store.name })}
          className="max-h-56 w-full rounded-2xl border border-codiq-border object-contain"
        />
      </a>
      <div className="space-y-2 text-sm">
        <RequestFacts entry={entry} />
        <TextField
          data-testid="identity-note"
          aria-label={t("identity.owner.note")}
          placeholder={t("identity.owner.note")}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
        />
        {failure ? (
          <Notice tone="danger">{failure}</Notice>
        ) : null}
        <div className="flex flex-wrap gap-2">
          <Button
            data-testid="identity-approve"
            disabled={busy}
            onClick={() => void decide("approve")}
          >
            {t("identity.owner.approve")}
          </Button>
          <Button
            variant="outline"
            data-testid="identity-reject"
            className="text-codiq-danger"
            disabled={busy || !note.trim()}
            onClick={() => void decide("reject")}
          >
            {t("identity.owner.reject")}
          </Button>
        </div>
      </div>
    </li>
  );
}

function storeLine(store: IdentityStore) {
  if (store.identityVerifiedAt)
    return t("identity.owner.verifiedLine", {
      date: day(store.identityVerifiedAt),
      kind: documentKindLabel(store.identityDocumentKind),
      by: store.identityVerifiedByOwner?.displayName ?? "—",
    });
  if (store.marketHiddenUnverified) return t("identity.owner.hidden");
  if (store.marketStatus === "listed" && store.identityDueAt)
    return t("identity.owner.dueAt", { date: day(store.identityDueAt) });
  return t("identity.owner.notListed");
}

function FilterTabs({
  filter,
  choose,
}: {
  filter: IdentityFilter;
  choose: (code: IdentityFilter) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2" role="tablist">
      {FILTERS.map((code) => (
        <Button
          key={code}
          role="tab"
          aria-selected={filter === code}
          data-testid={`identity-filter-${code}`}
          variant={filter === code ? "default" : "outline"}
          size="sm"
          onClick={() => choose(code)}
        >
          {t(`identity.filter.${code}`)}
        </Button>
      ))}
    </div>
  );
}

/** ق-434: the owner knows the store and verifies it himself. */
function VerifyButton({ store, onVerified }: { store: IdentityStore; onVerified: () => void }) {
  const [busy, setBusy] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function verify() {
    const sure = await askConfirm(t("identity.owner.verifyAsk", { store: store.name }), {
      confirmLabel: t("identity.owner.verify"),
      detail: t("identity.owner.verifyDetail"),
    });
    if (!sure) return;
    setBusy(true);
    setFailure(null);
    try {
      await verifyStoreMyself(store.id);
      notifyDone(t("identity.owner.verifiedNow"));
      onVerified();
    } catch (error) {
      setFailure(failed(error));
    } finally {
      setBusy(false);
    }
  }
  return (
    <div className="flex shrink-0 flex-col items-end gap-2">
      <Button
        size="sm"
        variant="outline"
        data-testid={`identity-verify-${store.slug}`}
        disabled={busy}
        onClick={() => void verify()}
      >
        {t("identity.owner.verify")}
      </Button>
      {failure ? <Notice tone="danger">{failure}</Notice> : null}
    </div>
  );
}

function StoreRow({ store, onVerified }: { store: IdentityStore; onVerified: () => void }) {
  return (
    <li
      data-testid={`identity-store-${store.slug}`}
      className="flex items-center justify-between gap-3 py-3 text-sm"
    >
      <div className="min-w-0">
        <p className="font-bold text-codiq-text">{store.name}</p>
        <p className="text-xs text-codiq-text-muted">{storeLine(store)}</p>
      </div>
      {store.identityVerifiedAt ? null : <VerifyButton store={store} onVerified={onVerified} />}
    </li>
  );
}

export function PlatformIdentityPanel() {
  const [filter, setFilter] = useState<IdentityFilter>("pending");
  const { requests, stores, next, failure, load } = useQueue(filter);
  const empty = filter === "pending" ? !requests.length : !stores.length;
  return (
    <Card as="section" look="lg line" data-testid="platform-identity" className="space-y-4">
      <div className="flex items-start gap-3">
        <IconTile icon={ShieldCheck} />
        <div>
          <h2 className="font-black text-codiq-text">{t("identity.owner.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
            {t("identity.owner.intro")}
          </p>
        </div>
      </div>
      <FilterTabs filter={filter} choose={setFilter} />
      {failure ? (
        <Notice tone="danger">{failure}</Notice>
      ) : null}
      {empty && !failure ? (
        <p className="text-sm text-codiq-text-muted">{t("identity.owner.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {filter === "pending"
          ? requests.map((entry) => (
              <RequestCard key={entry.id} entry={entry} onDecided={() => void load(null)} />
            ))
          : stores.map((store) => (
              <StoreRow key={store.id} store={store} onVerified={() => void load(null)} />
            ))}
      </ul>
      {next ? (
        <Button variant="outline" onClick={() => void load(next)}>
          {t("identity.owner.more")}
        </Button>
      ) : null}
    </Card>
  );
}
