/**
 * The store's coupons — manager. Split verbatim from CouponsManager.tsx (review batch 7, ت-٣);
 * CouponsManager.tsx re-exports what it always exported.
 */
import "@/i18n/for-coupons"; // first: its words
import { useState, useCallback, useEffect } from "react";
import { DeletionFlow, refusal, type Said, SaidLine, useDeletion } from "@/components/DeletionFlow";
import { ShieldAlert, RefreshCw, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { t } from "@/i18n";
import { type Coupon, type Draft, emptyDraft, api, draftBody, draftOf } from "./shared";
import { CouponForm } from "./CouponForm";
import { CouponCard } from "./CouponCard";
import { type CouponTab, CouponStateTabs } from "./CouponStateTabs";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { useLatestRequest } from "@/hooks/useLatestRequest";
import { num } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";

/** ل-11, ق-494: the form above the list, brought to the eye and ready to type in. */
function focusForm() {
  const field = document.getElementById("coupon-code");
  field?.scrollIntoView({ block: "center" });
  field?.focus({ preventScroll: true });
}

/** ق-494: after an edit, the coupon it was about — not the top of the list. */
const backTo = (couponId: string) =>
  requestAnimationFrame(() =>
    document.getElementById(`coupon-${couponId}`)?.scrollIntoView({ block: "center" })
  );

export function CouponsManager({ storeSlug }: { storeSlug?: string }) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  // 20-2: the list used to be every live coupon in the store, forever. Nothing
  // expires a coupon row, so a merchant running a code per campaign grew it without a ceiling.
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<Said>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const deletion = useDeletion();
  const [tab, setTab] = useState<CouponTab>("all");
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/coupons`
    : null;

  const begin = useLatestRequest();
  const refresh = useCallback(
    async (cursor?: string) => {
      if (!base) return;
      const isCurrent = begin();
      if (cursor) setLoadingMore(true);
      try {
        const query = new URLSearchParams({ limit: "50" });
        if (cursor) query.set("cursor", cursor);
        if (tab !== "all") query.set("state", tab);
        const data = await api<{ coupons: Coupon[]; nextCursor: string | null }>(
          `${base}?${query.toString()}`
        );
        if (!isCurrent()) return;
        setCoupons((current) => (cursor ? [...current, ...data.coupons] : data.coupons));
        setNextCursor(data.nextCursor);
      } catch (error) {
        if (isCurrent()) setMessage(refusal(error, "تعذر تحميل الكوبونات."));
      } finally {
        if (isCurrent()) {
          setLoading(false);
          setLoadingMore(false);
        }
      }
    },
    [base, tab, begin]
  );

  useEffect(() => {
    void refresh();
  }, [refresh]);

  async function submit(event: React.FormEvent) {
    event.preventDefault();
    if (!base || !draft.code.trim()) return;
    setBusy(true);
    try {
      if (editingId) {
        await api(`${base}/${editingId}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draftBody(draft)),
        });
        notifyDone("تم تحديث الكوبون.");
        backTo(editingId);
      } else {
        await api(base, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draftBody(draft)),
        });
        notifyDone("تم إنشاء الكوبون داخل المتجر الحالي.");
      }
      setDraft(emptyDraft);
      setEditingId(null);
      await refresh();
    } catch (error) {
      setMessage(refusal(error, "تعذر حفظ الكوبون."));
    } finally {
      setBusy(false);
    }
  }

  async function toggleActive(coupon: Coupon) {
    if (!base) return;
    setBusy(true);
    try {
      await api(`${base}/${coupon.id}`, {
        method: "PATCH",
        headers: { "content-type": "application/json" },
        body: JSON.stringify({ isActive: !coupon.isActive }),
      });
      await refresh();
      notifyDone(
        coupon.isActive
          ? "أُوقف الكوبون — يبقى في هذه القائمة ولا يعمل في المتجر."
          : "تم تفعيل الكوبون."
      );
    } catch (error) {
      setMessage(refusal(error, "تعذر تغيير حالة الكوبون."));
    } finally {
      setBusy(false);
    }
  }

  function startEditing(coupon: Coupon) {
    setEditingId(coupon.id);
    setDraft(draftOf(coupon));
    focusForm();
  }

  if (!storeSlug)
    return (
      <div className="rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft p-6 text-sm leading-7 text-codiq-danger-hover">
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا من «متاجري» قبل إدارة الكوبونات.
      </div>
    );
  if (loading) return <LoadingSkeleton label="جارٍ تحميل كوبونات المتجر…" boxed />;

  return (
    <div className="space-y-5">
      <SaidLine>{message}</SaidLine>
      <DeletionFlow
        storeSlug={storeSlug}
        deletion={deletion}
        reload={refresh}
        say={setMessage}
        restored="أُعيد الكوبون. إن كانت مدته قد انتهت فهو يعود منتهياً — الاستعادة لا تمدّد نافذته."
        deactivated="أُوقف الكوبون بدل إزالته — يبقى في هذه القائمة."
      />
      <CouponForm
        storeSlug={storeSlug}
        draft={draft}
        setDraft={setDraft}
        editing={editingId !== null}
        busy={busy}
        onSubmit={submit}
        onCancelEdit={() => {
          if (editingId) backTo(editingId);
          setEditingId(null);
          setDraft(emptyDraft);
        }}
      />
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-codiq-text-secondary">
            {num(coupons.length)} كوبون معروض{nextCursor ? " — وهناك المزيد" : ""}
          </p>
          <Button type="button" variant="outline" size="sm" onClick={() => void refresh()}>
            <RefreshCw className="ml-1 h-3.5 w-3.5" />
            تحديث
          </Button>
        </div>
        <CouponStateTabs tab={tab} onChange={setTab} />
        {coupons.map((coupon) => (
          <CouponCard
            key={coupon.id}
            coupon={coupon}
            busy={busy}
            onEdit={() => startEditing(coupon)}
            onToggle={() => void toggleActive(coupon)}
            onRemove={() => {
              setMessage(null);
              deletion.ask({ entityType: "coupon", id: coupon.id, label: coupon.code });
            }}
          />
        ))}
        {!coupons.length ? (
          <EmptyState
            icon={TicketPercent}
            title={tab === "all" ? t("empty.coupons.title") : t("coupon.tab.empty")}
            hint={tab === "all" ? t("empty.coupons.hint") : undefined}
            action={tab === "all" ? { label: t("empty.coupons.action"), onClick: focusForm } : null}
            testId="coupons-empty"
          />
        ) : null}
        <LoadMoreButton
          cursor={nextCursor}
          busy={loadingMore}
          onLoad={(cursor) => void refresh(cursor)}
          testId="coupons-more"
        />
      </div>
    </div>
  );
}
