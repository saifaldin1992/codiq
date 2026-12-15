/**
 * The store's coupons — manager. Split verbatim from CouponsManager.tsx (review batch 7, ت-٣);
 * CouponsManager.tsx re-exports what it always exported.
 */
import { useState, useCallback, useEffect } from "react";
import {
  type DeleteTarget,
  type SoftDeleteResponse,
  UndoBar,
  DeleteConfirmSheet,
} from "@/components/DeleteConfirmSheet";
import { ShieldAlert, LoaderCircle, RefreshCw, TicketPercent } from "lucide-react";
import { Button } from "@/components/ui/button";
import { EmptyState } from "@/components/ui/empty-state";
import { LoadMoreButton } from "@/components/LoadMoreButton";
import { t } from "@/i18n";
import { type Coupon, type Draft, emptyDraft, api, draftBody, draftOf } from "./shared";
import { CouponForm } from "./CouponForm";
import { CouponCard } from "./CouponCard";
import { type CouponTab, CouponStateTabs } from "./CouponStateTabs";

/** ل-11: the empty list's first step — the form above it, focused. */
function focusForm() {
  const field = document.getElementById("coupon-code");
  field?.scrollIntoView({ block: "center", behavior: "smooth" });
  field?.focus({ preventScroll: true });
}

export function CouponsManager({ storeSlug }: { storeSlug?: string }) {
  const [coupons, setCoupons] = useState<Coupon[]>([]);
  // 20-2: the list used to be every live coupon in the store, forever. Nothing
  // expires a coupon row, so a merchant running a code per campaign grew it without a ceiling.
  const [nextCursor, setNextCursor] = useState<string | null>(null);
  const [loadingMore, setLoadingMore] = useState(false);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [draft, setDraft] = useState<Draft>(emptyDraft);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<DeleteTarget | null>(null);
  const [undo, setUndo] = useState<{ result: SoftDeleteResponse; label: string } | null>(null);
  const [tab, setTab] = useState<CouponTab>("all");
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/marketing/coupons`
    : null;

  const refresh = useCallback(
    async (cursor?: string) => {
      if (!base) return;
      if (cursor) setLoadingMore(true);
      else setLoading(true);
      try {
        const query = new URLSearchParams({ limit: "50" });
        if (cursor) query.set("cursor", cursor);
        if (tab !== "all") query.set("state", tab);
        const data = await api<{ coupons: Coupon[]; nextCursor: string | null }>(
          `${base}?${query.toString()}`
        );
        setCoupons((current) => (cursor ? [...current, ...data.coupons] : data.coupons));
        setNextCursor(data.nextCursor);
      } catch (error) {
        setMessage(error instanceof Error ? error.message : "تعذر تحميل الكوبونات.");
      } finally {
        setLoading(false);
        setLoadingMore(false);
      }
    },
    [base, tab]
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
        setMessage("تم تحديث الكوبون.");
      } else {
        await api(base, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(draftBody(draft)),
        });
        setMessage("تم إنشاء الكوبون داخل المتجر الحالي.");
      }
      setDraft(emptyDraft);
      setEditingId(null);
      await refresh();
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر حفظ الكوبون.");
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
      setMessage(
        coupon.isActive
          ? "أُوقف الكوبون — يبقى في هذه القائمة ولا يعمل في المتجر."
          : "تم تفعيل الكوبون."
      );
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تغيير حالة الكوبون.");
    } finally {
      setBusy(false);
    }
  }

  function startEditing(coupon: Coupon) {
    setEditingId(coupon.id);
    setDraft(draftOf(coupon));
  }

  if (!storeSlug)
    return (
      <div className="rounded-[24px] border border-codiq-danger-border bg-codiq-danger-soft p-6 text-sm leading-7 text-codiq-danger-hover">
        <ShieldAlert className="mb-3 h-6 w-6" />
        اختر متجرًا من «متاجري» قبل إدارة الكوبونات.
      </div>
    );
  if (loading)
    return (
      <div className="flex items-center gap-3 rounded-[24px] bg-codiq-surface p-7 text-sm text-codiq-text-secondary">
        <LoaderCircle className="h-5 w-5 animate-spin text-codiq-accent" />
        جارٍ تحميل كوبونات المتجر…
      </div>
    );

  return (
    <div className="space-y-5">
      {message ? (
        <div className="rounded-2xl border border-codiq-border-strong bg-codiq-canvas px-4 py-3 text-sm text-codiq-text-secondary">
          {message}
        </div>
      ) : null}
      {undo ? (
        <UndoBar
          result={undo.result}
          label={undo.label}
          storeSlug={storeSlug}
          onUndone={() => {
            setUndo(null);
            void refresh();
            setMessage(
              "أُعيد الكوبون. إن كانت مدته قد انتهت فهو يعود منتهياً — الاستعادة لا تمدّد نافذته."
            );
          }}
          onDismiss={() => setUndo(null)}
        />
      ) : null}
      {deleteTarget ? (
        <DeleteConfirmSheet
          storeSlug={storeSlug}
          target={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={(result) => {
            setUndo({ result, label: deleteTarget.label });
            void refresh();
          }}
          onDeactivated={() => {
            void refresh();
            setMessage("أُوقف الكوبون بدل إزالته — يبقى في هذه القائمة.");
          }}
        />
      ) : null}
      <CouponForm
        storeSlug={storeSlug}
        draft={draft}
        setDraft={setDraft}
        editing={editingId !== null}
        busy={busy}
        onSubmit={submit}
        onCancelEdit={() => {
          setEditingId(null);
          setDraft(emptyDraft);
        }}
      />
      <div className="space-y-3">
        <div className="flex items-center justify-between">
          <p className="text-sm font-bold text-codiq-text-secondary">
            {coupons.length} كوبون معروض{nextCursor ? " — وهناك المزيد" : ""}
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
              setUndo(null);
              setDeleteTarget({ entityType: "coupon", id: coupon.id, label: coupon.code });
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
