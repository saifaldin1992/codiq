/**
 * CD-3 «إرجاعاتي» — what the shopper asked for, and what he was told.
 *
 * The page is honest about what a request IS: an ask, not a return. A portal
 * that showed «تم الإرجاع» the moment he pressed the button would have him
 * expecting his money while the merchant has not even seen the request.
 *
 * A refusal is shown WITH ITS REASON, in full. A rejection the shopper cannot
 * read is a rejection he will phone about, and the merchant was required to
 * write one precisely so this line could exist.
 */
import "@/i18n/for-customer-orders"; // first: its words
import { useOwnList } from "@/components/storefront/use-own-list";
import { SignInFirst } from "@/components/storefront/sign-in-first";
import { useCallback } from "react";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { Link } from "wouter";
import { Clock3, PackageX, RotateCcw } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { useStorefront } from "@/components/StorefrontProvider";
import { storefrontApi } from "@/lib/storefront-api";
import type { ReturnRequest } from "@/lib/storefront-rows";
import { iqd, LOCALE } from "@/lib/locale";
import { t } from "@/i18n";
import { LoadingLine } from "@/components/ui/loading-line";
import { Badge } from "@/components/ui/badge";

const day = (value: string) =>
  new Intl.DateTimeFormat(LOCALE, { year: "numeric", month: "long", day: "numeric" }).format(
    new Date(value)
  );

/**
 * Each state says what it MEANS for him, not what it is called in the database. A yes means
 * what he asked for (ق-557), so its sentence is `meaningOf`'s.
 */
const STATE: Record<ReturnRequest["status"], { label: string; meaning: string; tint: string }> = {
  requested: {
    label: "بانتظار رد التاجر",
    meaning: "وصل طلبك ولم يُجب عليه بعد.",
    tint: "bg-codiq-warning-soft text-codiq-warning",
  },
  approved: {
    label: "تمت الموافقة",
    meaning: "",
    tint: "bg-codiq-success-soft text-codiq-success",
  },
  rejected: {
    label: "مرفوض",
    meaning: "رفض التاجر الطلب، والسبب مذكور أدناه.",
    tint: "bg-codiq-danger-soft text-codiq-danger",
  },
  withdrawn: {
    label: "سحبتَه",
    meaning: "سحبتَ هذا الطلب قبل أن يُجاب عليه.",
    tint: "bg-codiq-neutral-soft text-codiq-text-secondary",
  },
};

const meaningOf = (item: ReturnRequest) =>
  item.status === "approved"
    ? t(item.kind === "exchange" ? "returns.meansExchange" : "returns.meansRefund")
    : STATE[item.status].meaning;

export default function CustomerReturnsPage() {
  const { slug, customer, loading } = useStorefront();
  const read = useCallback(
    async (cursor?: string) => {
      const { requests: rows, nextCursor } = await storefrontApi.returns(slug, cursor);
      return { rows, nextCursor };
    },
    [slug]
  );
  const list = useOwnList(read, Boolean(customer), "تعذر تحميل طلبات الإرجاع.");
  const { rows: requests, nextCursor, loadingMore, failure, busyId, load, act } = list;
  const withdraw = (item: ReturnRequest) =>
    act(item.id, () => storefrontApi.withdrawReturn(slug, item.id), "تعذر السحب.");

  if (loading)
    return (
      <LoadingLine className="text-[var(--storefront-muted)]">لحظة…</LoadingLine>
    );
  if (!customer)
    return (
      <SignInFirst
        storeSlug={slug}
        title="إرجاعاتي"
        why="سجّل الدخول لترى طلبات الإرجاع."
      />
    );

  return (
    <section className="space-y-4">
      <h1 className="flex items-center gap-2 text-lg font-black text-[var(--storefront-text)]">
        <RotateCcw className="h-5 w-5" /> إرجاعاتي
      </h1>
      <Notice tone="danger">{failure}</Notice>
      {!requests ? (
        <LoadingLine className="text-[var(--storefront-muted)]" />
      ) : null}
      {requests && requests.length === 0 ? (
        <p className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-6 text-center text-sm text-[var(--storefront-muted)]">
          لا طلبات إرجاع. تجد زر «طلب إرجاع» داخل أي طلب استلمتَه.
        </p>
      ) : null}

      <ul className="space-y-2.5">
        {(requests ?? []).map((item) => {
          const state = STATE[item.status];
          return (
            <li key={item.id} className="rounded-2xl bg-[var(--storefront-surface)] px-4 py-3.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <Link
                  href={`/store/${slug}/account/orders/${item.order.id}`}
                  className="text-sm font-bold text-[var(--storefront-text)] hover:underline"
                >
                  الطلب <span dir="ltr">{item.order.orderNumber}</span> ·{" "}
                  {iqd(item.order.totalIqd)}
                </Link>
                <Badge className={state.tint}>{state.label}</Badge>
              </div>
              <p className="mt-1 text-[13px] text-[var(--storefront-muted)]">{meaningOf(item)}</p>
              <p className="mt-1.5 text-[13px] leading-6 text-[var(--storefront-text)]">
                سببك: {item.reason}
              </p>
              {item.decisionNote ? (
                <p className="mt-1.5 rounded-xl bg-[var(--storefront-canvas)] px-3 py-2 text-[13px] leading-6 text-[var(--storefront-text)]">
                  رد التاجر: {item.decisionNote}
                </p>
              ) : null}
              <p className="mt-1.5 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-[var(--storefront-muted)]">
                <span>طُلب في {day(item.createdAt)}</span>
                {item.decidedAt ? <span>· أُجيب في {day(item.decidedAt)}</span> : null}
                {item.status === "requested" ? (
                  // The deadline is his information too: after it, the merchant
                  // can no longer settle it through the normal path.
                  <span className="flex items-center gap-1">
                    <Clock3 className="h-3 w-3" aria-hidden="true" /> مهلة المعالجة حتى{" "}
                    {day(item.reversalDeadline)}
                  </span>
                ) : null}
              </p>
              {item.status === "requested" ? (
                <Button
                  size="sm"
                  variant="ghost"
                  disabled={busyId === item.id}
                  onClick={() => void withdraw(item)}
                  className="mt-2 text-[var(--storefront-muted)]"
                >
                  <PackageX className="ml-1 h-3.5 w-3.5" /> اسحب الطلب
                </Button>
              ) : null}
            </li>
          );
        })}
      </ul>
      <LoadMoreButton
        tone="storefront"
        cursor={nextCursor}
        busy={loadingMore}
        onLoad={(cursor) => void load(cursor)}
        testId="returns-more"
      />
    </section>
  );
}
