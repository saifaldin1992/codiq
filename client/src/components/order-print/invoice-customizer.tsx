/**
 * Ideas study ج-8 — «شكل الفاتورة»: the store's invoice choices on the left, the invoice itself
 * on the right, redrawn with every keystroke from a sample order, so the merchant sees what
 * the paper will say before he prints a real one. Saved once, applied to every print.
 */
import { useEffect, useState } from "react";
import { LoaderCircle } from "lucide-react";
import { Button } from "@/components/ui/button";
import { t } from "@/i18n";
import {
  fetchInvoiceChoice,
  INVOICE_DEFAULTS,
  saveInvoiceChoice,
  type InvoiceChoice,
} from "@/lib/invoice-settings";
import { notifyDone } from "@/lib/notify";
import type { Sheet } from "./documents";
import { Invoice } from "./invoice";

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
    shippingAddressLine1: t("invoice.sample.address"),
    shippingAddressLine2: null,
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
  useEffect(() => {
    fetchInvoiceChoice(storeSlug)
      .then(setChoice)
      .catch((error: unknown) => {
        setChoice(INVOICE_DEFAULTS);
        setFailure(error instanceof Error ? error.message : t("invoice.settings.failed"));
      });
  }, [storeSlug]);
  if (!choice) return <LoaderCircle className="h-5 w-5 animate-spin text-codiq-text-muted" />;

  async function save(current: InvoiceChoice) {
    setBusy(true);
    setFailure(null);
    try {
      setChoice(await saveInvoiceChoice(storeSlug, current));
      notifyDone(t("invoice.settings.saved"));
    } catch (error) {
      setFailure(error instanceof Error ? error.message : t("invoice.settings.failed"));
    } finally {
      setBusy(false);
    }
  }
  const sheet = sampleSheet(choice, storeSlug);
  return (
    <div className="grid max-w-[1100px] gap-5 xl:grid-cols-[minmax(0,380px)_minmax(0,1fr)]">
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
        <div className="rounded-2xl bg-codiq-surface p-4 shadow-sm">
          <Invoice sheet={sheet} order={sheet.orders[0]} />
        </div>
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
  const field =
    "mt-1 w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm text-codiq-text outline-none focus:border-codiq-accent";
  return (
    <form
      className="space-y-4 rounded-2xl border border-codiq-border bg-codiq-surface p-5"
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
          <input
            value={choice[key]}
            maxLength={max}
            dir={key === "supportPhone" ? "ltr" : undefined}
            placeholder={hint ? t(hint) : undefined}
            onChange={(event) => onChange({ ...choice, [key]: event.target.value })}
            className={field}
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
      {failure ? (
        <p role="alert" className="text-xs font-semibold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      <Button type="submit" disabled={busy} className="w-full rounded-xl">
        {t("invoice.settings.save")}
      </Button>
    </form>
  );
}
