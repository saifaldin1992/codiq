/**
 * «بيانات السوق» — how this store's products appear in the shared market: which market category
 * each store category belongs to, and per product the price before discount, condition, tags,
 * specifications, pre-order dates, the per-order cap and paid add-ons.
 */
import { t } from "@/i18n";
import { useCallback, useEffect, useState } from "react";
import { LoaderCircle, Plus } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";
import { PreorderFields } from "@/components/market-catalog/preorder-fields";
import type { Addon, Mapping, MarketNode, Row } from "@/components/market-catalog/types";
import { NotRead } from "@/components/ui/not-read";
import { dashboardApi as call, failureText } from "@/lib/dashboard-api";
import { LoadingLine } from "@/components/ui/loading-line";
import { SelectField, TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";
import { DeleteButton } from "@/components/ui/icon-button";
import { iqd, num } from "@/lib/locale";
import { TAG_LABELS } from "@/market/market-products";

function CategorySelect({
  tree,
  value,
  onChange,
  testId,
  emptyLabel,
}: {
  tree: MarketNode[];
  value: number | null;
  onChange: (value: number | null) => void;
  testId?: string;
  emptyLabel: string;
}) {
  return (
    <SelectField
      aria-label={t("fieldName.marketCategory")}
      value={value ?? ""}
      onChange={(event) => onChange(event.target.value ? Number(event.target.value) : null)}
      data-testid={testId}
    >
      <option value="">{emptyLabel}</option>
      {tree.map((root) => (
        <optgroup key={root.id} label={root.name}>
          <option value={root.id}>{root.name} (عامّ)</option>
          {root.children.map((child) => (
            <option key={child.id} value={child.id}>{child.name}</option>
          ))}
        </optgroup>
      ))}
    </SelectField>
  );
}

export function MarketCatalogPanel({ storeSlug }: { storeSlug?: string }) {
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/market-catalog`
    : null;
  const [mapping, setMapping] = useState<Mapping | null>(null);
  const [rows, setRows] = useState<Row[] | null>(null);
  const [cursor, setCursor] = useState<string | null>(null);
  const [editing, setEditing] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);

  const load = useCallback(
    async (after?: string | null) => {
      if (!base) return;
      const page = await call<{ products: Row[]; nextCursor: string | null }>(
        `${base}/products?limit=25${after ? `&cursor=${encodeURIComponent(after)}` : ""}`
      );
      setRows((current) => (after ? [...(current ?? []), ...page.products] : page.products));
      setCursor(page.nextCursor);
    },
    [base]
  );

  const open = useCallback(() => {
    if (!base) return;
    setUnread(null);
    const unread = (error: unknown) => setUnread(failureText(error));
    call<Mapping>(`${base}/categories`).then(setMapping).catch(unread);
    load().catch(unread);
  }, [base, load]);
  useEffect(open, [open]);

  const more = async () => {
    setAdding(true);
    await load(cursor).catch((error: unknown) => setFailure(failureText(error)));
    setAdding(false);
  };

  if (!base) return <p className="text-sm text-codiq-text-muted">اختر متجراً أولاً.</p>;
  const tree = mapping?.marketCategories ?? [];
  const nameOf = (id: number | null) =>
    id === null
      ? null
      : (tree.flatMap((root) => [root, ...root.children]).find((node) => node.id === id)?.name ??
        null);

  const mapCategory = async (categoryId: string, marketCategoryId: number | null) => {
    setFailure(null);
    setNotice(null);
    try {
      await call(`${base}/categories/${categoryId}`, {
        method: "PUT",
        body: JSON.stringify({ marketCategoryId }),
      });
      setMapping(
        (current) =>
          current && {
            ...current,
            categories: current.categories.map((row) =>
              row.id === categoryId ? { ...row, marketCategoryId } : row
            ),
          }
      );
      setNotice("رُبط التصنيف بفئة السوق.");
      await load();
    } catch (error) {
      setFailure(failureText(error));
    }
  };

  return (
    <div className="max-w-[960px] space-y-5" data-testid="market-catalog-panel">
      <Notice tone="danger" testId="market-catalog-error">{failure}</Notice>
      <Notice tone="success" testId="market-catalog-notice">{notice}</Notice>

      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">ربط تصنيفاتك بفئات السوق</p>
        <p className="text-sm text-codiq-text-secondary">
          يبحث الزبون في السوق بفئات موحّدة لكل المتاجر. اربط كل تصنيف عندك بالفئة المناسبة، فتظهر
          منتجاته فيها.
        </p>
        {!mapping ? (
          unread ? <NotRead why={unread} onRetry={open} /> : <LoadingLine />
        ) : mapping.categories.length === 0 ? (
          <p className="text-sm text-codiq-text-muted">
            لا توجد تصنيفات في متجرك بعد. يمكنك اختيار فئة السوق لكل منتج مباشرة أدناه.
          </p>
        ) : (
          <ul className="space-y-2">
            {mapping.categories.map((row) => (
              <li key={row.id} className="grid items-center gap-2 sm:grid-cols-2">
                <span className="text-sm font-semibold text-codiq-text">{row.name}</span>
                <CategorySelect
                  tree={tree}
                  value={row.marketCategoryId}
                  onChange={(value) => void mapCategory(row.id, value)}
                  emptyLabel="غير مربوط"
                  testId={`market-map-${row.id}`}
                />
              </li>
            ))}
          </ul>
        )}
      </Card>

      <Card as="section" className="space-y-3">
        <p className="text-base font-bold text-codiq-text">منتجاتك في السوق</p>
        {rows ? null : unread ? <NotRead why={unread} onRetry={open} /> : <LoadingLine />}
        <ul className="divide-y divide-codiq-border">
          {rows?.map((row) => (
            <li key={row.id} className="py-3" data-testid={`market-catalog-row-${row.id}`}>
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="min-w-0">
                  <p className="truncate text-sm font-bold text-codiq-text">{row.name}</p>
                  <p className="text-xs text-codiq-text-muted">
                    {iqd(row.priceIqd)}
                    {row.compareAtPriceIqd
                      ? ` · قبل الخصم ${num(row.compareAtPriceIqd)}`
                      : ""}{" "}
                    ·{" "}
                    {nameOf(row.effectiveMarketCategoryId) ?? (
                      <span className="font-semibold text-codiq-warning">بلا فئة في السوق</span>
                    )}
                    {row.isPreorder ? " · طلب مسبق" : ""}
                    {row.addons.length ? ` · ${num(row.addons.length)} إضافة` : ""}
                  </p>
                </div>
                <Button
                  size="sm"
                  variant="outline"
                  onClick={() => setEditing(editing === row.id ? null : row.id)}
                  data-testid={`market-catalog-edit-${row.id}`}
                >
                  {editing === row.id ? "إغلاق" : "تعديل"}
                </Button>
              </div>
              {editing === row.id ? (
                <ProductEditor
                  base={base}
                  row={row}
                  tree={tree}
                  onSaved={(next, message) => {
                    setRows(
                      (current) =>
                        current?.map((other) => (other.id === next.id ? next : other)) ?? null
                    );
                    setNotice(message);
                    setFailure(null);
                  }}
                  onError={(message) => {
                    setFailure(message);
                    setNotice(null);
                  }}
                />
              ) : null}
            </li>
          ))}
        </ul>
        {cursor ? (
          <Button
            variant="outline"
            className="w-full"
            disabled={adding}
            onClick={() => void more()}
          >
            عرض المزيد
          </Button>
        ) : null}
      </Card>
    </div>
  );
}

function ProductEditor({
  base,
  row,
  tree,
  onSaved,
  onError,
}: {
  base: string;
  row: Row;
  tree: MarketNode[];
  onSaved: (row: Row, message: string) => void;
  onError: (message: string) => void;
}) {
  const [draft, setDraft] = useState({
    ...row,
    compare: row.compareAtPriceIqd?.toString() ?? "",
    max: row.maxPerOrder?.toString() ?? "",
  });
  const [addons, setAddons] = useState<Addon[]>(row.addons);
  const [busy, setBusy] = useState(false);
  const set = (patch: Partial<typeof draft>) => setDraft({ ...draft, ...patch });

  const save = async () => {
    setBusy(true);
    try {
      const { product } = await call<{ product: Row }>(`${base}/products/${row.id}`, {
        method: "PUT",
        body: JSON.stringify({
          marketCategoryId: draft.marketCategoryId,
          compareAtPriceIqd: draft.compare ? Number(draft.compare) : null,
          condition: draft.condition,
          tags: draft.tags,
          specs: draft.specs.filter((spec) => spec.name.trim() && spec.value.trim()),
          isPreorder: draft.isPreorder,
          preorderReleaseOn: draft.isPreorder ? draft.preorderReleaseOn || null : null,
          preorderShipsBy: draft.isPreorder ? draft.preorderShipsBy || null : null,
          preorderCap: draft.isPreorder ? draft.preorderCap : null,
          maxPerOrder: draft.max ? Number(draft.max) : null,
          instalmentsEligible: draft.instalmentsEligible,
          instalmentsCashPrice: draft.instalmentsEligible && draft.instalmentsCashPrice,
          addons: addons
            .filter((addon) => addon.name.trim())
            .map(({ id, name, priceIqd, isActive }) => ({ id, name, priceIqd, isActive })),
        }),
      });
      setAddons(product.addons); // a new one keeps the number it was given
      onSaved(product, `حُفظت بيانات «${row.name}» في السوق.`);
    } catch (error) {
      onError(failureText(error));
    } finally {
      setBusy(false);
    }
  };

  return (
    <div
      className="mt-3 space-y-4 rounded-2xl bg-codiq-surface-sunken p-4"
      data-testid="market-product-editor"
    >
      <div className="grid gap-3 sm:grid-cols-2">
        <label className="space-y-1 text-sm">
          <span className="font-semibold">فئة السوق</span>
          <CategorySelect
            tree={tree}
            value={draft.marketCategoryId}
            onChange={(value) => set({ marketCategoryId: value })}
            emptyLabel={row.storeCategory ? `كما في تصنيف «${row.storeCategory}»` : "بلا فئة"}
            testId="market-editor-category"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">السعر قبل الخصم (د.ع)</span>
          <TextField
            value={draft.compare}
            onChange={(event) => set({ compare: event.target.value.replace(/[^\d]/g, "") })}
            inputMode="numeric"
            placeholder={`أعلى من ${num(row.priceIqd)}`}
            data-testid="market-editor-compare"
          />
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">الحالة</span>
          <SelectField
            value={draft.condition}
            onChange={(event) => set({ condition: event.target.value as Row["condition"] })}
          >
            <option value="new">جديد</option>
            <option value="used">مستعمل</option>
            <option value="refurbished">مجدّد</option>
          </SelectField>
        </label>
        <label className="space-y-1 text-sm">
          <span className="font-semibold">الحدّ الأقصى لكل طلب</span>
          <TextField
            value={draft.max}
            onChange={(event) => set({ max: event.target.value.replace(/[^\d]/g, "") })}
            inputMode="numeric"
            placeholder="بلا حدّ"
            data-testid="market-editor-max"
          />
        </label>
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">شارات المنتج</p>
        <div className="flex flex-wrap gap-2">
          {Object.entries(TAG_LABELS).map(([code, label]) => (
            <label
              key={code}
              className="flex items-center gap-1 rounded-full bg-codiq-surface px-3 py-1.5 text-xs"
            >
              <input
                type="checkbox"
                checked={draft.tags.includes(code)}
                onChange={(event) =>
                  set({
                    tags: event.target.checked
                      ? [...draft.tags, code]
                      : draft.tags.filter((tag) => tag !== code),
                  })
                }
                data-testid={`market-editor-tag-${code}`}
              />{" "}
              {label}
            </label>
          ))}
        </div>
      </div>
      <div className="space-y-2">
        <div className="flex flex-wrap gap-4" data-testid="market-editor-instalments">
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              checked={draft.instalmentsEligible}
              onChange={(event) =>
                set({
                  instalmentsEligible: event.target.checked,
                  ...(event.target.checked ? {} : { instalmentsCashPrice: false }),
                })
              }
              data-testid="market-editor-instalments-eligible"
            />{" "}
            متاح بالتقسيط
          </label>
          <label className="flex items-center gap-2 text-sm font-semibold">
            <input
              type="checkbox"
              disabled={!draft.instalmentsEligible}
              checked={draft.instalmentsCashPrice}
              onChange={(event) => set({ instalmentsCashPrice: event.target.checked })}
              data-testid="market-editor-instalments-cash"
            />{" "}
            أقساط بسعر الكاش (يتحمّل المتجر رسوم الجهة)
          </label>
        </div>
        <label className="flex items-center gap-2 text-sm font-semibold">
          <input
            type="checkbox"
            checked={draft.isPreorder}
            onChange={(event) => set({ isPreorder: event.target.checked })}
            data-testid="market-editor-preorder"
          />{" "}
          طلب مسبق (يُحجز قبل وصول الشحنة)
        </label>
        {draft.isPreorder ? <PreorderFields draft={draft} set={set} /> : null}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">المواصفات</p>
        {draft.specs.map((spec, index) => (
          <div key={index} className="flex gap-2">
            <TextField
              value={spec.name}
              onChange={(event) =>
                set({
                  specs: draft.specs.map((other, at) =>
                    at === index ? { ...other, name: event.target.value } : other
                  ),
                })
              }
              placeholder="مثال: الذاكرة"
              maxLength={40}
            />
            <TextField
              value={spec.value}
              onChange={(event) =>
                set({
                  specs: draft.specs.map((other, at) =>
                    at === index ? { ...other, value: event.target.value } : other
                  ),
                })
              }
              placeholder="256GB"
              maxLength={120}
            />
            <DeleteButton
              label="حذف"
              onClick={() => set({ specs: draft.specs.filter((_, at) => at !== index) })}
            />
          </div>
        ))}
        {draft.specs.length < 30 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => set({ specs: [...draft.specs, { name: "", value: "" }] })}
            data-testid="market-editor-add-spec"
          >
            <Plus className="h-4 w-4" /> مواصفة
          </Button>
        ) : null}
      </div>
      <div className="space-y-2">
        <p className="text-sm font-semibold">إضافات اختياريّة بسعر</p>
        {addons.map((addon, index) => (
          <div key={index} className="flex items-center gap-2">
            <TextField
              value={addon.name}
              onChange={(event) =>
                setAddons(
                  addons.map((other, at) =>
                    at === index ? { ...other, name: event.target.value } : other
                  )
                )
              }
              placeholder="مثال: تغليف هدية"
              maxLength={80}
            />
            <TextField
              value={addon.priceIqd || ""}
              onChange={(event) =>
                setAddons(
                  addons.map((other, at) =>
                    at === index
                      ? {
                          ...other,
                          priceIqd: Number(event.target.value.replace(/[^\d]/g, "")) || 0,
                        }
                      : other
                  )
                )
              }
              inputMode="numeric"
              placeholder="السعر"
              className="w-32"
            />
            <label className="flex items-center gap-1 text-xs">
              <input
                type="checkbox"
                checked={addon.isActive}
                onChange={(event) =>
                  setAddons(
                    addons.map((other, at) =>
                      at === index ? { ...other, isActive: event.target.checked } : other
                    )
                  )
                }
              />{" "}
              مفعّلة
            </label>
            <DeleteButton
              label="حذف"
              onClick={() => setAddons(addons.filter((_, at) => at !== index))}
            />
          </div>
        ))}
        {addons.length < 20 ? (
          <Button
            type="button"
            size="sm"
            variant="outline"
            onClick={() => setAddons([...addons, { name: "", priceIqd: 0, isActive: true }])}
            data-testid="market-editor-add-addon"
          >
            <Plus className="h-4 w-4" /> إضافة
          </Button>
        ) : null}
      </div>
      <Button onClick={() => void save()} disabled={busy} data-testid="market-editor-save">
        {busy ? <LoaderCircle className="h-4 w-4 animate-spin" /> : null} حفظ
      </Button>
    </div>
  );
}
