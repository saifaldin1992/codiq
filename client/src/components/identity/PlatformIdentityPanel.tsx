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
  type IdentityFilter,
  type IdentityStore,
  type PendingIdentity,
} from "@/lib/store-identity";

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
        <input
          data-testid="identity-note"
          aria-label={t("identity.owner.note")}
          placeholder={t("identity.owner.note")}
          maxLength={500}
          value={note}
          onChange={(event) => setNote(event.target.value)}
          className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm outline-none focus:border-codiq-accent"
        />
        {failure ? (
          <p role="alert" className="text-sm font-bold text-codiq-danger">
            {failure}
          </p>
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
          className="rounded-xl"
          onClick={() => choose(code)}
        >
          {t(`identity.filter.${code}`)}
        </Button>
      ))}
    </div>
  );
}

function StoreRow({ store }: { store: IdentityStore }) {
  return (
    <li data-testid={`identity-store-${store.slug}`} className="py-3 text-sm">
      <p className="font-bold text-codiq-text">{store.name}</p>
      <p className="text-xs text-codiq-text-muted">{storeLine(store)}</p>
    </li>
  );
}

export function PlatformIdentityPanel() {
  const [filter, setFilter] = useState<IdentityFilter>("pending");
  const { requests, stores, next, failure, load } = useQueue(filter);
  const empty = filter === "pending" ? !requests.length : !stores.length;
  return (
    <section
      data-testid="platform-identity"
      className="space-y-4 rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6"
    >
      <div className="flex items-start gap-3">
        <span className="grid h-10 w-10 shrink-0 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <ShieldCheck className="h-5 w-5" />
        </span>
        <div>
          <h2 className="font-black text-codiq-text">{t("identity.owner.title")}</h2>
          <p className="mt-1 text-xs leading-5 text-codiq-text-muted">
            {t("identity.owner.intro")}
          </p>
        </div>
      </div>
      <FilterTabs filter={filter} choose={setFilter} />
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {empty && !failure ? (
        <p className="text-sm text-codiq-text-muted">{t("identity.owner.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {filter === "pending"
          ? requests.map((entry) => (
              <RequestCard key={entry.id} entry={entry} onDecided={() => void load(null)} />
            ))
          : stores.map((store) => <StoreRow key={store.id} store={store} />)}
      </ul>
      {next ? (
        <Button variant="outline" className="rounded-xl" onClick={() => void load(next)}>
          {t("identity.owner.more")}
        </Button>
      ) : null}
    </section>
  );
}
