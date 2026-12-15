/**
 * PG-2 (plan §4) — «سجل النشاط»: the merchant's own «من فعل ماذا» timeline,
 * read from `store_audit_events` through `GET …/audit-events`.
 * Two deliberate choices.
 *
 * 1. **The action is a noun, not a conjugated verb.** The plan's sample line
 *    («سارة (موظفة) حذفت …») inflects for the actor's gender, which the server
 *    does not know and never will — `actor_label` is a text snapshot of a name.
 *    Guessing would produce «سارة … حذف» half the time, and ق-96 forbids the
 *    feminine forms outright. «إزالة المنتج «قميص قطني» · سارة (موظف)» is
 *    gender-free, shorter, and scans as a log line rather than a sentence.
 * 2. **Every value shown is the snapshot the event carries**, not a live join:
 *    the staff member may have left and the product may already be purged, so
 *    re-resolving names would turn old lines into blanks or, worse, into the
 *    name of whoever holds that id today.
 *
 * Read-only by construction: `store_audit_events` is append-only in the database
 * (`store_audit_events_immutable`), so there is nothing here to edit or delete.
 */
import { History, LoaderCircle, ShieldAlert, X } from "lucide-react";
import { useCallback, useEffect, useRef, useState } from "react";
import { t } from "@/i18n";
import { ActivityEntry, type AuditEvent } from "@/components/activity/entry";
import { Button } from "@/components/ui/button";
import {
  TrashApiError,
  merchantStoreBase,
  readableError,
  trashApi,
} from "@/components/DeleteConfirmSheet";
import { LOCALE } from "@/lib/locale";

const ENTITY_FILTERS: Array<{ value: string; label: string }> = [
  { value: "", label: "كل الأنواع" },
  { value: "product", label: "المنتجات" },
  { value: "product_variant", label: "متغيّرات المنتج" },
  { value: "product_category", label: "التصنيفات" },
  { value: "coupon", label: "الكوبونات" },
  { value: "staff_membership", label: "الفريق" },
  { value: "store_verification", label: "التوثيق" },
];

const timeOnly = new Intl.DateTimeFormat(LOCALE, { timeStyle: "short" });
const fullStamp = new Intl.DateTimeFormat(LOCALE, { dateStyle: "medium", timeStyle: "short" });

function whenLabel(iso: string): string {
  const at = new Date(iso);
  const startOfToday = new Date();
  startOfToday.setHours(0, 0, 0, 0);
  if (at.valueOf() >= startOfToday.valueOf()) return `اليوم ${timeOnly.format(at)}`;
  const startOfYesterday = new Date(startOfToday.valueOf() - 86_400_000);
  if (at.valueOf() >= startOfYesterday.valueOf()) return `أمس ${timeOnly.format(at)}`;
  return fullStamp.format(at);
}

export function ActivityLog({ storeSlug }: { storeSlug?: string }) {
  const [events, setEvents] = useState<AuditEvent[]>([]);
  const [cursor, setCursor] = useState<string | null>(null);
  const [entityType, setEntityType] = useState("");
  // ع-4: one item's own history, from its name in a line.
  const [focus, setFocus] = useState<AuditEvent | null>(null);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  const base = storeSlug ? merchantStoreBase(storeSlug) : null;
  // Switching the filter twice quickly fires two requests; without this the
  // slower one can land last and leave the timeline showing the OTHER filter's
  // rows under the filter the merchant selected.
  const request = useRef(0);

  const fetchPage = useCallback(
    async (after: string | null, replace: boolean) => {
      if (!base) return;
      const ticket = (request.current += 1);
      const query = new URLSearchParams({ limit: "25" });
      if (after) query.set("cursor", after);
      if (focus) {
        query.set("entityType", focus.entityType);
        query.set("entityId", focus.entityId);
      } else if (entityType) query.set("entityType", entityType);
      try {
        const data = await trashApi<{ events: AuditEvent[]; nextCursor: string | null }>(
          `${base}/audit-events?${query.toString()}`
        );
        if (ticket !== request.current) return;
        setEvents((current) => (replace ? data.events : [...current, ...data.events]));
        setCursor(data.nextCursor);
        setFailure(null);
      } catch (error) {
        if (ticket !== request.current) return;
        setFailure(error instanceof TrashApiError ? readableError(error) : "تعذر الاتصال بالخادم.");
        if (replace) setEvents([]);
      }
    },
    [base, entityType, focus]
  );

  useEffect(() => {
    setLoading(true);
    void fetchPage(null, true).finally(() => setLoading(false));
  }, [fetchPage]);

  if (!storeSlug || !base) {
    return (
      <div
        className="rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft p-6 text-sm leading-7 text-codiq-danger-hover"
      >
        <ShieldAlert className="mb-3 h-6 w-6" />
        افتح لوحة التاجر عبر مسار متجر محدد قبل فتح سجل النشاط.
      </div>
    );
  }

  return (
    <section
      className="rounded-[26px] border border-codiq-surface bg-codiq-surface p-6 shadow-[0_16px_44px_rgba(31,55,98,0.055)] sm:p-8"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-start gap-3">
          <span className="grid h-11 w-11 shrink-0 place-items-center rounded-2xl bg-codiq-neutral-soft text-codiq-text-secondary">
            <History className="h-5 w-5" strokeWidth={1.8} />
          </span>
          <div>
            <h2 className="font-bold text-codiq-text">سجل النشاط</h2>
            <p className="mt-1 max-w-xl text-xs leading-6 text-codiq-text-muted">
              من أزال ماذا ومتى، ومن استعاده. السجل لا يُعدَّل ولا يُحذف، ويبقى بعد تنقية العنصر
              نفسه.
            </p>
          </div>
        </div>
        <label className="text-right">
          <span className="sr-only">تصفية حسب النوع</span>
          <select
            data-testid="activity-entity-filter"
            value={entityType}
            onChange={(event) => setEntityType(event.target.value)}
            className="rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-xs font-semibold text-codiq-text"
          >
            {ENTITY_FILTERS.map((filter) => (
              <option key={filter.value} value={filter.value}>
                {filter.label}
              </option>
            ))}
          </select>
        </label>
      </div>

      {focus ? (
        <p
          data-testid="activity-focus"
          className="mt-4 flex flex-wrap items-center gap-2 text-xs font-bold text-codiq-text"
        >
          {t("activity.focus", { label: focus.entityLabel })}
          <button
            type="button"
            data-testid="activity-focus-clear"
            className="inline-flex items-center gap-1 rounded-full bg-codiq-neutral-soft px-2.5 py-1"
            onClick={() => setFocus(null)}
          >
            <X className="h-3 w-3" />
            {t("activity.showAll")}
          </button>
        </p>
      ) : null}

      {loading ? (
        <p className="mt-6 flex items-center gap-2 text-sm text-codiq-text-secondary">
          <LoaderCircle className="h-4 w-4 animate-spin text-codiq-accent" />
          جارٍ تحميل سجل النشاط…
        </p>
      ) : null}

      {failure ? (
        <p
          data-testid="activity-error"
          className="mt-6 rounded-2xl border border-codiq-danger-border bg-codiq-danger-soft px-4 py-3 text-sm leading-7 text-codiq-danger-hover"
        >
          {failure}
        </p>
      ) : null}

      {!loading && !failure && !events.length ? (
        <p className="mt-6 text-sm text-codiq-text-muted">
          لا نشاط مسجّل بعد في هذا المتجر.
        </p>
      ) : null}

      {events.length ? (
        <ol data-testid="activity-timeline" className="mt-6 space-y-0">
          {events.map((event, index) => (
            <ActivityEntry
              key={event.id}
              event={event}
              last={index === events.length - 1}
              when={whenLabel(event.createdAt)}
              onFocus={focus ? undefined : setFocus}
            />
          ))}
        </ol>
      ) : null}

      {cursor && !loading ? (
        <Button
          type="button"
          variant="outline"
          size="sm"
          className="mt-2 rounded-xl"
          disabled={loadingMore}
          data-testid="activity-load-more"
          onClick={() => {
            setLoadingMore(true);
            void fetchPage(cursor, false).finally(() => setLoadingMore(false));
          }}
        >
          {loadingMore ? <LoaderCircle className="ml-2 h-4 w-4 animate-spin" /> : null}عرض المزيد
        </Button>
      ) : null}
    </section>
  );
}
