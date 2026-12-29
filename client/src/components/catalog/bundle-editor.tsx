/**
 * Ideas study م-4 — one bundle's form: its name, its price, and its products picked with the
 * catalog's own search, each with a quantity. The list total and the saving are shown as the
 * merchant types; the server checks the price again against today's prices when it is saved.
 */
import { useState } from "react";
import { Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import { lineName } from "@/lib/line-name";
import { numberFormat as money } from "@/lib/locale";
import type { BundleDraft, StoreBundle } from "@/lib/bundles";
import { livePriceIqd } from "@shared/merchant/live-price";
import { LinePicker } from "../manual-order/lines";
import { TextAreaField, TextField } from "@/components/ui/field";
import { NumberField } from "@/components/ui/number-field";

type DraftLine = {
  variantId: string;
  label: string;
  priceIqd: number;
  quantity: number;
};

type Form = { name: string; description: string; price: string; isActive: boolean };

const MAX_ITEMS = 10;

function linesOf(bundle: StoreBundle | null): DraftLine[] {
  return (bundle?.items ?? []).map((item) => ({
    variantId: item.variantId,
    label: item.variantName ? `${item.productName} — ${item.variantName}` : item.productName,
    priceIqd: item.unitPriceIqd,
    quantity: item.quantity,
  }));
}

function formOf(bundle: StoreBundle | null): Form {
  return {
    name: bundle?.name ?? "",
    description: bundle?.description ?? "",
    price: bundle ? String(bundle.priceIqd) : "",
    isActive: bundle?.isActive ?? true,
  };
}

function draftOf(form: Form, lines: DraftLine[]): BundleDraft {
  return {
    name: form.name.trim(),
    description: form.description.trim() || null,
    priceIqd: Math.floor(Number(form.price)),
    isActive: form.isActive,
    items: lines.map(({ variantId, quantity }) => ({ variantId, quantity })),
  };
}

function DraftLines({ lines, onLines }: { lines: DraftLine[]; onLines: (l: DraftLine[]) => void }) {
  if (!lines.length) return <p className="text-sm text-codiq-text-muted">{t("bundles.noItems")}</p>;
  return (
    <ul className="divide-y divide-codiq-border">
      {lines.map((line) => (
        <li key={line.variantId} data-testid="bundle-line" className="flex items-center gap-3 py-2">
          <div className="min-w-0 flex-1">
            <p className="text-sm font-bold text-codiq-text">{line.label}</p>
            <p className="text-xs text-codiq-text-muted tabular-nums">
              {t("bundles.unitPrice", { price: money.format(line.priceIqd) })}
            </p>
          </div>
          <NumberField
            min={1}
            max={99}
            aria-label={t("bundles.quantity")}
            data-testid="bundle-quantity"
            className="w-20"
            value={line.quantity}
            onChange={(event) => {
              const quantity = Math.min(99, Math.max(1, Math.floor(Number(event.target.value))));
              const next = { ...line, quantity: Number.isFinite(quantity) ? quantity : 1 };
              onLines(lines.map((item) => (item === line ? next : item)));
            }}
          />
          <Button
            variant="ghost"
            size="icon-sm"
            type="button"
            aria-label={t("bundles.remove")}
            onClick={() => onLines(lines.filter((item) => item !== line))}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </li>
      ))}
    </ul>
  );
}

function FormFields({ form, onForm }: { form: Form; onForm: (form: Form) => void }) {
  return (
    <div className="grid gap-3 sm:grid-cols-2">
      <TextField
        data-testid="bundle-name"
        aria-label={t("bundles.name")}
        placeholder={t("bundles.name")}
        maxLength={120}
        value={form.name}
        onChange={(event) => onForm({ ...form, name: event.target.value })}
      />
      <NumberField
        min={1}
        data-testid="bundle-price"
        aria-label={t("bundles.price")}
        placeholder={t("bundles.price")}
        value={form.price}
        onChange={(event) => onForm({ ...form, price: event.target.value })}
      />
      <TextAreaField
        aria-label={t("bundles.description")}
        placeholder={t("bundles.description")}
        maxLength={2000}
        rows={2}
        className="sm:col-span-2"
        value={form.description}
        onChange={(event) => onForm({ ...form, description: event.target.value })}
      />
      <label className="flex items-center gap-2 text-sm font-semibold text-codiq-text">
        <input
          type="checkbox"
          checked={form.isActive}
          onChange={(event) => onForm({ ...form, isActive: event.target.checked })}
        />
        {t("bundles.active")}
      </label>
    </div>
  );
}

function Totals({ form, lines }: { form: Form; lines: DraftLine[] }) {
  const listTotal = lines.reduce((sum, line) => sum + line.priceIqd * line.quantity, 0);
  const price = Math.floor(Number(form.price));
  if (!lines.length) return null;
  const saving = listTotal - (Number.isFinite(price) ? price : 0);
  return (
    <p className="text-xs font-semibold text-codiq-text-muted tabular-nums">
      {t("bundles.listTotal", { total: money.format(listTotal) })}
      {price > 0 ? " · " : ""}
      {price > 0 && saving > 0 ? (
        <span className="text-codiq-success">
          {t("bundles.saving", { saving: money.format(saving) })}
        </span>
      ) : null}
      {price > 0 && saving <= 0 ? (
        <span className="text-codiq-danger">{t("bundles.notLower")}</span>
      ) : null}
    </p>
  );
}

export function BundleEditor({
  storeSlug,
  bundle,
  onSave,
  onCancel,
}: {
  storeSlug: string;
  bundle: StoreBundle | null;
  onSave: (draft: BundleDraft) => Promise<boolean>;
  onCancel: () => void;
}) {
  const [form, setForm] = useState(() => formOf(bundle));
  const [lines, setLines] = useState(() => linesOf(bundle));
  const [busy, setBusy] = useState(false);
  const ready = form.name.trim().length >= 2 && Number(form.price) > 0 && lines.length >= 2;
  return (
    <form
      data-testid="bundle-editor"
      className="space-y-3 rounded-2xl border border-codiq-border p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        await onSave(draftOf(form, lines));
        setBusy(false);
      }}
    >
      <FormFields form={form} onForm={setForm} />
      <p className="text-xs font-bold text-codiq-text-muted">{t("bundles.items")}</p>
      {lines.length < MAX_ITEMS ? (
        <LinePicker
          storeSlug={storeSlug}
          testIdPrefix="bundle"
          onPick={(product, variant) => {
            if (lines.some((line) => line.variantId === variant.id)) return;
            const label = lineName(product.name, variant.name);
            const priceIqd = livePriceIqd(variant.priceIqd ?? 0, product.cuts);
            setLines([...lines, { variantId: variant.id, label, priceIqd, quantity: 1 }]);
          }}
        />
      ) : null}
      <DraftLines lines={lines} onLines={setLines} />
      <Totals form={form} lines={lines} />
      <div className="flex gap-2">
        <Button type="submit" data-testid="bundle-save" disabled={!ready || busy}>
          {t("bundles.save")}
        </Button>
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("bundles.cancel")}
        </Button>
      </div>
    </form>
  );
}
