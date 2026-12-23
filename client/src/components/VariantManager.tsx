import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { Boxes, LoaderCircle, PackageMinus, Pencil, Plus, Power, Trash2 } from "lucide-react";
import { SwatchDot, SwatchField } from "@/components/variants/swatch";
import { QuantityNote, QuantityNoteField } from "@/components/variants/quantity-note";
import { StockForm, type StockChange } from "@/components/variants/stock-form";
import { VariantField } from "@/components/variants/variant-field";
import { VariantOptionsEditor } from "@/components/variants/options-editor";
import { Button } from "@/components/ui/button";
import { askDelete } from "@/components/ui/confirm-dialog";
import { DashboardApiError, dashboardFetch, failureText } from "@/lib/dashboard-api";
import { iqd } from "@/lib/locale";
import { requireWhole } from "@/lib/whole-number";
import { LoadingLine } from "@/components/ui/loading-line";
import {
  bodyFromDraft,
  draftFromVariant,
  emptyDraft,
  type ProductVariantRecord,
  type VariantDraft } from "./variant-draft";
import { Badge } from "@/components/ui/badge";
import { Card } from "@/components/ui/card";

/**
 * Phase 20A-2: the merchant's variant editor. Every product owns at least an implicit
 * default variant (the backend guarantees it); this panel lists, creates and edits
 * variants, adjusts their stock through the inventory route, and states the server's
 * guards (protected default, order/cart references, duplicate SKU) in Arabic.
 */

const variantGuardMessages: Record<string, string> = {
  DEFAULT_VARIANT_PROTECTED: "لا يمكن حذف المتغير الافتراضي للمنتج.",
  VARIANT_REFERENCED_BY_ORDER: "لا يمكن حذف متغير مرتبط بطلب أو حجز سابق.",
  VARIANT_IN_USE: "لا يمكن حذف متغير موجود حاليًا في سلال العملاء.",
  DUPLICATE_VARIANT_SKU: "يوجد متغير آخر بنفس SKU داخل هذا المتجر.",
  INVALID_INPUT: "تحقق من القيم المدخلة: الأسعار والكميات يجب أن تكون أرقامًا موجبة.",
};

/** The shared call, with the guard codes said the variant editor's way. */
async function variantApi<T>(url: string, init?: RequestInit): Promise<T> {
  try {
    return await dashboardFetch<T>(url, init, "تعذر إتمام عملية المتغير.");
  } catch (error) {
    const guard = error instanceof DashboardApiError && variantGuardMessages[error.code];
    throw guard ? new Error(guard) : error;
  }
}

/** Null once saved; otherwise the reason, for the open form to show. */
async function sendStock(variantUrl: string, change: StockChange) {
  try {
    await variantApi(`${variantUrl}/inventory`, {
      method: "POST",
      headers: { "content-type": "application/json" },
      body: JSON.stringify(change),
    });
    return null;
  } catch (error) {
    return failureText(error);
  }
}

function VariantForm({
  draft,
  setDraft,
  includeStock,
  busy,
  onSubmit,
  onCancel,
}: {
  draft: VariantDraft;
  setDraft: (draft: VariantDraft) => void;
  includeStock: boolean;
  busy: boolean;
  onSubmit: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      onSubmit={(event) => {
        event.preventDefault();
        onSubmit();
      }}
      className="mt-3 grid gap-3 rounded-2xl bg-codiq-surface-sunken p-4 sm:grid-cols-2"
    >
      <VariantField
        required
        label="اسم المتغير"
        value={draft.name}
        onChange={(event) => setDraft({ ...draft, name: event.target.value })}
      />
      <VariantField
        required={!includeStock}
        placeholder={t("productForm.codeAuto")}
        label="SKU المتغير"
        value={draft.sku}
        onChange={(event) => setDraft({ ...draft, sku: event.target.value })}
      />
      <VariantField
        required
        type="number"
        min="0"
        label={t("variants.formPrice")}
        value={draft.priceIqd}
        onChange={(event) => setDraft({ ...draft, priceIqd: event.target.value })}
      />
      {includeStock ? (
        <VariantField
          type="number"
          min="0"
          label={t("variants.formStock")}
          value={draft.stockQuantity}
          onChange={(event) => setDraft({ ...draft, stockQuantity: event.target.value })}
        />
      ) : null}
      <VariantField
        type="number"
        min="0"
        label={t("variants.formThreshold")}
        value={draft.lowStockThreshold}
        onChange={(event) => setDraft({ ...draft, lowStockThreshold: event.target.value })}
      />
      <label className="flex items-center gap-2 self-end pb-1 text-sm font-bold text-codiq-text-secondary">
        <input
          type="checkbox"
          checked={draft.isActive}
          onChange={(event) => setDraft({ ...draft, isActive: event.target.checked })}
          className="h-4 w-4 accent-codiq-accent"
        />
        متغير فعّال في المتجر
      </label>
      <QuantityNoteField
        value={draft.quantityNote}
        onChange={(quantityNote) => setDraft({ ...draft, quantityNote })}
      />
      <SwatchField value={draft.swatch} onChange={(swatch) => setDraft({ ...draft, swatch })} />
      <VariantOptionsEditor
        rows={draft.options}
        onChange={(options) => setDraft({ ...draft, options })}
      />
      <div className="flex gap-2 sm:col-span-2">
        <Button disabled={busy} type="submit" size="sm">
          {busy ? <LoaderCircle className="ml-1 h-3.5 w-3.5 animate-spin" /> : null}حفظ المتغير
        </Button>
        <Button disabled={busy} type="button" variant="outline" size="sm" onClick={onCancel}>
          إلغاء
        </Button>
      </div>
    </form>
  );
}

function VariantBadges({ variant }: { variant: ProductVariantRecord }) {
  return (
    <>
      {variant.isDefault ? <Badge tone="accent" size="sm">افتراضي</Badge> : null}
      {!variant.isActive ? (
        <span className="rounded-full bg-codiq-canvas px-2 py-0.5 text-[10px] font-bold text-codiq-text-muted">
          معطّل
        </span>
      ) : null}
      {variant.isLowStock ? <Badge tone="danger" size="sm">مخزون منخفض</Badge> : null}
    </>
  );
}

function VariantMeta({ variant }: { variant: ProductVariantRecord }) {
  const optionEntries = Object.entries(variant.options ?? {});
  return (
    <>
      <p className="mt-1.5 text-xs text-codiq-text-muted">
        SKU: {variant.sku} · المخزون: {variant.stockQuantity} · حد التنبيه:{" "}
        {variant.lowStockThreshold}
      </p>
      {optionEntries.length ? (
        <div className="mt-2 flex flex-wrap gap-1.5">
          {optionEntries.map(([key, value]) => (
            <Badge key={key} tone="neutral" size="sm">{key}: {String(value)}</Badge>
          ))}
        </div>
      ) : null}
    </>
  );
}

export function VariantManager({
  base,
  productId,
  initial,
  onChanged,
}: {
  base: string;
  productId: string;
  initial?: ProductVariantRecord[];
  onChanged?: () => void;
}) {
  const [variants, setVariants] = useState<ProductVariantRecord[]>(initial ?? []);
  const [loading, setLoading] = useState(!initial);
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [creating, setCreating] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [inventoryId, setInventoryId] = useState<string | null>(null);
  const [draft, setDraft] = useState<VariantDraft>(emptyDraft);

  const variantsUrl = `${base}/products/${productId}/variants`;
  const reload = useCallback(async () => {
    try {
      const data = await variantApi<{ variants: ProductVariantRecord[] }>(variantsUrl);
      setVariants(data.variants);
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر تحميل متغيرات المنتج.");
    } finally {
      setLoading(false);
    }
  }, [variantsUrl]);
  useEffect(() => {
    void reload();
  }, [reload]);

  async function run(operation: () => Promise<unknown>, success: string) {
    setBusy(true);
    try {
      await operation();
      setMessage(success);
      await reload();
      onChanged?.();
      return true;
    } catch (error) {
      setMessage(error instanceof Error ? error.message : "تعذر إتمام عملية المتغير.");
      return false;
    } finally {
      setBusy(false);
    }
  }

  async function createVariant() {
    const done = await run(
      () =>
        variantApi(variantsUrl, {
          method: "POST",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({
            ...bodyFromDraft(draft),
            stockQuantity: requireWhole(draft.stockQuantity, t("variants.formStock")),
          }),
        }),
      "تم إنشاء المتغير داخل المنتج الحالي."
    );
    if (done) {
      setCreating(false);
      setDraft(emptyDraft);
    }
  }

  async function saveVariant(variant: ProductVariantRecord) {
    const done = await run(
      () =>
        variantApi(`${variantsUrl}/${variant.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify(bodyFromDraft(draft)),
        }),
      "تم تحديث المتغير."
    );
    if (done) setEditingId(null);
  }

  /** The number is read again either way: refused, it moved since it was shown. */
  async function saveInventory(variant: ProductVariantRecord, change: StockChange) {
    setBusy(true);
    const refused = await sendStock(`${variantsUrl}/${variant.id}`, change);
    await reload();
    setBusy(false);
    onChanged?.();
    if (refused) return refused;
    setMessage("تم تحديث مخزون المتغير.");
    setInventoryId(null);
    return null;
  }

  async function toggleActive(variant: ProductVariantRecord) {
    await run(
      () =>
        variantApi(`${variantsUrl}/${variant.id}`, {
          method: "PATCH",
          headers: { "content-type": "application/json" },
          body: JSON.stringify({ isActive: !variant.isActive }),
        }),
      variant.isActive ? "تم تعطيل المتغير في المتجر." : "تم تفعيل المتغير في المتجر."
    );
  }

  async function removeVariant(variant: ProductVariantRecord) {
    if (!(await askDelete("هل تريد إزالة هذا المتغير؟", "إزالة"))) return;
    await run(
      () => variantApi(`${variantsUrl}/${variant.id}`, { method: "DELETE" }),
      "تمت إزالة المتغير."
    );
  }

  if (loading)
    return (
      <LoadingLine className="mt-4 rounded-2xl bg-codiq-surface-sunken p-4 text-xs">
        جارٍ تحميل متغيرات المنتج…
      </LoadingLine>
    );

  return (
    <div
      data-testid="variant-manager"
      className="mt-4 rounded-2xl border border-codiq-border bg-codiq-surface-sunken p-4"
    >
      <div className="flex flex-wrap items-center justify-between gap-2">
        <span className="flex items-center gap-2 text-sm font-bold text-codiq-text-secondary">
          <Boxes className="h-4 w-4 text-codiq-accent" />
          متغيرات المنتج
          <span className="text-xs font-normal text-codiq-text-muted">{variants.length} متغير</span>
        </span>
        {!creating ? (
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => {
              setCreating(true);
              setEditingId(null);
              setInventoryId(null);
              setDraft(emptyDraft);
            }}
          >
            <Plus className="ml-1 h-3.5 w-3.5" />
            إضافة متغير
          </Button>
        ) : null}
      </div>
      {message ? (
        <div className="mt-3 rounded-xl border border-codiq-border-strong bg-codiq-canvas px-3.5 py-2.5 text-xs text-codiq-text-secondary">
          {message}
        </div>
      ) : null}
      {creating ? (
        <VariantForm
          draft={draft}
          setDraft={setDraft}
          includeStock
          busy={busy}
          onSubmit={() => void createVariant()}
          onCancel={() => {
            setCreating(false);
            setDraft(emptyDraft);
          }}
        />
      ) : null}
      <div className="mt-3 space-y-2.5">
        {variants.map((variant) => (
          <div
            key={variant.id}
            data-testid={`variant-row-${variant.sku}`}
            className="rounded-xl border border-codiq-border bg-codiq-surface p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <SwatchDot color={variant.swatch} />
                <span className="text-sm font-bold text-codiq-text-secondary">{variant.name}</span>
                <QuantityNote note={variant.quantityNote} />
                <VariantBadges variant={variant} />
              </div>
              <span className="text-xs font-bold text-codiq-accent">
                {iqd(variant.priceIqd)}
              </span>
            </div>
            <VariantMeta variant={variant} />
            <div className="mt-3 flex flex-wrap gap-2">
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setEditingId(editingId === variant.id ? null : variant.id);
                  setCreating(false);
                  setInventoryId(null);
                  setDraft(draftFromVariant(variant));
                }}
              >
                <Pencil className="ml-1 h-3.5 w-3.5" />
                تحرير
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => {
                  setInventoryId(inventoryId === variant.id ? null : variant.id);
                  setCreating(false);
                  setEditingId(null);
                }}
              >
                <PackageMinus className="ml-1 h-3.5 w-3.5" />
                ضبط المخزون
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => void toggleActive(variant)}
              >
                <Power className="ml-1 h-3.5 w-3.5" />
                {variant.isActive ? "تعطيل" : "تفعيل"}
              </Button>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy || variant.isDefault}
                title={variant.isDefault ? "المتغير الافتراضي محمي من الحذف." : undefined}
                className="border-codiq-danger-border text-codiq-danger-hover hover:bg-codiq-danger-soft"
                onClick={() => void removeVariant(variant)}
              >
                <Trash2 className="ml-1 h-3.5 w-3.5" />
                إزالة
              </Button>
            </div>
            {editingId === variant.id ? (
              <VariantForm
                draft={draft}
                setDraft={setDraft}
                includeStock={false}
                busy={busy}
                onSubmit={() => void saveVariant(variant)}
                onCancel={() => setEditingId(null)}
              />
            ) : null}
            {inventoryId === variant.id ? (
              <StockForm
                seen={variant.stockQuantity}
                busy={busy}
                onSave={(change) => saveInventory(variant, change)}
              />
            ) : null}
          </div>
        ))}
        {!variants.length ? (
          <p className="text-xs text-codiq-text-muted">لا توجد متغيرات بعد.</p>
        ) : null}
      </div>
    </div>
  );
}

/**
 * Inventory workspace card: one low-stock product expanded into its variant
 * rows, each adjustable through the variant inventory route.
 */
export function VariantInventoryPanel({
  base,
  product,
  onChanged,
}: {
  base: string;
  product: { id: string; name: string; variants: ProductVariantRecord[] };
  onChanged?: () => void;
}) {
  const [busy, setBusy] = useState(false);
  const [message, setMessage] = useState<string | null>(null);
  const [openId, setOpenId] = useState<string | null>(null);
  async function save(variant: ProductVariantRecord, change: StockChange) {
    setBusy(true);
    const variantUrl = `${base}/products/${product.id}/variants/${variant.id}`;
    const refused = await sendStock(variantUrl, change);
    setBusy(false);
    onChanged?.();
    if (refused) return refused;
    setMessage("تم تحديث مخزون المتغير.");
    setOpenId(null);
    return null;
  }
  return (
    <Card className="border-codiq-danger-border">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <p className="font-bold text-codiq-text-secondary">{product.name}</p>
        <Badge tone="danger">تنبيه مخزون</Badge>
      </div>
      {message ? (
        <div className="mt-3 rounded-xl border border-codiq-border-strong bg-codiq-canvas px-3.5 py-2.5 text-xs text-codiq-text-secondary">
          {message}
        </div>
      ) : null}
      <div className="mt-3 space-y-2.5">
        {product.variants.map((variant) => (
          <div
            key={variant.id}
            data-testid={`inventory-variant-row-${variant.sku}`}
            className="rounded-xl border border-codiq-border p-3.5"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-bold text-codiq-text-secondary">{variant.name}</span>
                <VariantBadges variant={variant} />
              </div>
              <Button
                type="button"
                variant="outline"
                size="sm"
                disabled={busy}
                onClick={() => setOpenId(openId === variant.id ? null : variant.id)}
              >
                <PackageMinus className="ml-1 h-3.5 w-3.5" />
                ضبط المخزون
              </Button>
            </div>
            <VariantMeta variant={variant} />
            {openId === variant.id ? (
              <StockForm
                seen={variant.stockQuantity}
                busy={busy}
                onSave={(change) => save(variant, change)}
              />
            ) : null}
          </div>
        ))}
      </div>
    </Card>
  );
}
