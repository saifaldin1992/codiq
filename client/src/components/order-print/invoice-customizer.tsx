/**
 * Ideas study ج-8 — «شكل الفاتورة»: the store's invoice choices on the left, the invoice itself
 * on the right, redrawn with every keystroke from a sample order, so the merchant sees what
 * the paper will say before he prints a real one. Saved once, applied to every print.
 */
import "@/i18n/for-store-desk";
import { useCallback, useEffect, useState } from "react";

import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  fetchInvoiceChoice,
  saveInvoiceChoice,
  type InvoiceChoice,
} from "@/lib/invoice-settings";
import { notifyDone } from "@/lib/notify";
import type { Sheet } from "./documents";
import { Invoice } from "./invoice";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { TextField } from "@/components/ui/field";
import { Card } from "@/components/ui/card";

const TEXTS = [
  { key: "headerNote", max: 200, hint: "invoice.settings.headerHint" },
  { key: "footerNote", max: 300, hint: "invoice.settings.footerHint" },
  { key: "supportPhone", max: 30, hint: null },
] as const;
const SWITCHES = ["showIssueDate", "showSku", "showImages", "showNote", "showQr"] as const;

function sampleSheet(choice: InvoiceChoice, storeSlug: string): Sheet {
  const item = {
    id: "sample-line",
    productName: t("invoice.sample.product"),
    variantName: t("invoice.sample.variant"),
    sku: "SH-104-BL-L",
    quantity: 2,
    unitPriceIqd: 15000,
    lineTotalIqd: 30000,
  };
  const order = {
    id: "sample",
    orderNumber: "1042",
    status: "new",
    createdAt: new Date().toISOString(),
    customerName: t("invoice.sample.customer"),
    recipientPhone: "07701234567",
    shippingGovernorate: t("invoice.sample.governorate"),
    shippingAddressLine1: null,
    shippingAddressLine2: null,
    shippingLandmark: t("invoice.sample.address"),
    subtotalIqd: 30000,
    deliveryFeeIqd: 5000,
    discountIqd: 0,
    totalIqd: 35000,
    codIqd: 35000,
    loyaltyPointsSpent: 0,
    loyaltyDiscountIqd: 0,
    couponCode: null,
    customerNote: t("invoice.sample.note"),
    paymentStatus: "unpaid",
    items: [item],
  };
  return {
    store: {
      slug: storeSlug,
      name: t("invoice.sample.store"),
      businessName: "",
      contactPhone: null,
    },
    orders: [order],
    picking: [],
    totals: { orders: 1, units: 2, collectIqd: 35000 },
    invoice: choice,
  };
}

export function InvoiceCustomizer({ storeSlug }: { storeSlug: string }) {
  const [choice, setChoice] = useState<InvoiceChoice | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const refused = (error: unknown) =>
    setFailure(error instanceof Error ? error.message : t("invoice.settings.failed"));
  const load = useCallback(() => {
    setFailure(null);
    fetchInvoiceChoice(storeSlug).then(setChoice).catch(refused);
  }, [storeSlug]);
  useEffect(load, [load]);
  if (!choice) return failure ? <NotRead why={failure} onRetry={load} /> : <LoadingSkeleton />;

  async function save(current: InvoiceChoice) {
    setBusy(true);
    setFailure(null);
    try {
      setChoice(await saveInvoiceChoice(storeSlug, current));
      notifyDone(t("invoice.settings.saved"));
    } catch (error) {
      refused(error);
    } finally {
      setBusy(false);
    }
  }
  const sheet = sampleSheet(choice, storeSlug);
  return (
    <div className="grid grid-cols-1 max-w-[1100px] gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
      <ChoiceForm
        choice={choice}
        busy={busy}
        failure={failure}
        onChange={setChoice}
        onSave={() => void save(choice)}
      />
      <section aria-label={t("invoice.settings.preview")} className="min-w-0">
        <p className="mb-2 text-xs font-bold text-codiq-text-muted">
          {t("invoice.settings.preview")}
        </p>
        <Card look="sm soft">
          <Invoice sheet={sheet} order={sheet.orders[0]} />
        </Card>
      </section>
    </div>
  );
}

type FormProps = {
  choice: InvoiceChoice;
  busy: boolean;
  failure: string | null;
  onChange: (choice: InvoiceChoice) => void;
  onSave: () => void;
};

function ChoiceForm({ choice, busy, failure, onChange, onSave }: FormProps) {
  return (
    <Card
      as="form"
      look="lg line"
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault();
        onSave();
      }}
    >
      <div>
        <h2 className="text-lg font-bold text-codiq-text">{t("invoice.settings.title")}</h2>
        <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{t("invoice.settings.body")}</p>
      </div>
      {TEXTS.map(({ key, max, hint }) => (
        <label key={key} className="block text-xs font-bold text-codiq-text-secondary">
          {t(`invoice.settings.${key}`)}
          <TextField
            value={choice[key]}
            maxLength={max}
            dir={key === "supportPhone" ? "ltr" : undefined}
            placeholder={hint ? t(hint) : undefined}
            onChange={(event) => onChange({ ...choice, [key]: event.target.value })}
            className="mt-1"
          />
        </label>
      ))}
      <fieldset className="space-y-2">
        <legend className="mb-1 text-xs font-bold text-codiq-text-secondary">
          {t("invoice.settings.shows")}
        </legend>
        {SWITCHES.map((key) => (
          <label key={key} className="flex items-center gap-2 text-sm text-codiq-text">
            <input
              type="checkbox"
              checked={choice[key]}
              data-testid={`invoice-${key}`}
              onChange={(event) => onChange({ ...choice, [key]: event.target.checked })}
              className="h-4 w-4 accent-codiq-accent"
            />
            {t(`invoice.settings.${key}`)}
          </label>
        ))}
      </fieldset>
      <Notice tone="danger" size="sm">{failure}</Notice>
      <Button type="submit" disabled={busy} className="w-full">
        {t("invoice.settings.save")}
      </Button>
    </Card>
  );
}
