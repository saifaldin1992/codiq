import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { ArrowLeft, Check, Circle, PackageCheck, Sparkles, X } from "lucide-react";
import { useCallback, useEffect, useState } from "react";
import { iqd, numberFormat as money } from "@/lib/locale";
import { t } from "@/i18n";
import { shareStoreLink, STORE_SHARED_EVENT } from "@/lib/store-share";
import { optional } from "@/lib/net";

/**
 * PG-8 (ق-76) — the first path a new merchant walks.
 *
 * Four of the six steps read their state from his actual store, so the card can
 * never claim he did something he has since undone. The fifth is «see what an
 * arriving order looks like» — and it CREATES NOTHING: the example below is
 * rendered from his own product and never inserted, which is how it stays out of
 * his ledger and his analytics by construction rather than by everyone
 * remembering to exclude it.
 *
 * It never blocks the dashboard: it is a card above the content with a dismiss
 * button, and once dismissed or finished it does not come back.
 */
interface Step {
  key: string;
  done: boolean;
  href: string | null;
}
interface Onboarding {
  visible: boolean;
  completedCount: number;
  totalCount: number;
  steps: Step[];
  preview: {
    productName: string;
    unitPriceIqd: number;
    quantity: number;
    deliveryFeeIqd: number;
    totalIqd: number;
  } | null;
}

const LABELS: Record<string, { title: string; hint: string; cta: string }> = {
  first_product: {
    title: "أضف أول منتج",
    hint: "اسم وسعر وكمية — تستطيع تعديل الباقي لاحقاً.",
    cta: "أضف منتجاً",
  },
  product_image: {
    title: "أضف صورة للمنتج",
    hint: "المنتج بصورة يُشترى أكثر بكثير من منتج بلا صورة.",
    cta: "أضف صورة",
  },
  delivery_enabled: {
    get title() {
      return t("onboarding.delivery.title");
    },
    get hint() {
      return t("onboarding.delivery.hint");
    },
    get cta() {
      return t("onboarding.delivery.cta");
    },
  },
  order_preview: {
    title: "شاهد كيف يصلك الطلب",
    hint: "مثال مبنيّ من منتجك أنت — لا يُنشئ طلباً ولا يدخل حساباتك.",
    cta: "أرني",
  },
  store_published: {
    title: "انشر متجرك",
    hint: "متجر غير منشور لا يراه زبون.",
    cta: "إعدادات المتجر",
  },
  store_shared: {
    get title() {
      return t("onboarding.share.title");
    },
    get hint() {
      return t("onboarding.share.hint");
    },
    get cta() {
      return t("onboarding.share.cta");
    },
  },
};

export function MerchantOnboarding({
  storeSlug,
  storeName,
  navigate,
}: {
  storeSlug?: string;
  storeName?: string;
  navigate: (path: string) => void;
}) {
  const [state, setState] = useState<Onboarding | null>(null);
  // ق-494: the example order, from the press on «أرني» until he closes it — also when seeing it was
  // the last step, after which the card itself does not come back.
  const [example, setExample] = useState<Onboarding["preview"]>(null);
  const base = storeSlug
    ? `/api/merchant/stores/${encodeURIComponent(storeSlug)}/onboarding`
    : null;

  const load = useCallback(async () => {
    if (!base) return;
    // A welcome card must never be the reason a dashboard fails to render.
    const payload = await optional<{ onboarding: Onboarding }>(base);
    if (payload) setState(payload.onboarding);
  }, [base]);

  useEffect(() => {
    void load();
    // A share from the home page's own button ticks the step here too (ع-8).
    const reload = () => void load();
    window.addEventListener(STORE_SHARED_EVENT, reload);
    return () => window.removeEventListener(STORE_SHARED_EVENT, reload);
  }, [load]);

  async function post(action: "preview-seen" | "dismiss") {
    if (!base) return;
    // Same reasoning: silence beats a broken dashboard.
    const url = `${base}/${action}`;
    const payload = await optional<{ onboarding: Onboarding }>(url, { method: "POST" });
    if (payload) setState(payload.onboarding);
  }

  if (!state?.visible && !example) return null;
  if (!state?.visible) return <ExampleOrder of={example} onClose={() => setExample(null)} />;
  const percent = Math.round((state.completedCount / state.totalCount) * 100);

  return (
    <section
      data-testid="merchant-onboarding"
      className="rounded-[24px] border border-codiq-border-strong bg-gradient-to-bl from-codiq-canvas to-white p-5 sm:p-6"
    >
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex items-center gap-2">
          <span className="grid h-9 w-9 place-items-center rounded-2xl bg-codiq-accent text-codiq-on-fill">
            <Sparkles className="h-4 w-4" />
          </span>
          <div>
            <p data-testid="onboarding-ready" className="text-sm font-bold text-codiq-text">
              {t("onboarding.ready", { pct: money.format(percent) })}
            </p>
            <p className="text-[12px] text-codiq-text-muted">
              {t("onboarding.progress", {
                done: money.format(state.completedCount),
                total: money.format(state.totalCount),
              })}
            </p>
          </div>
        </div>
        <Button
          type="button"
          variant="ghost"
          size="sm"
          data-testid="onboarding-dismiss"
          onClick={() => void post("dismiss")}
          className="h-8 text-[12px] text-codiq-text-muted"
        >
          <X className="ml-1 h-3.5 w-3.5" />
          إخفاء
        </Button>
      </div>

      <div className="mt-4 h-1.5 overflow-hidden rounded-full bg-codiq-border">
        <div
          className="h-full rounded-full bg-codiq-accent transition-all"
          style={{ width: `${percent}%` }}
        />
      </div>

      <ol className="mt-4 space-y-2">
        {state.steps.map((step) => {
          const label = LABELS[step.key];
          if (!label) return null;
          return (
            <Card
              as="li"
              look="sm soft"
              key={step.key}
              data-testid={`onboarding-step-${step.key}`}
              className={`flex flex-wrap items-center gap-3 ${step.done ? "bg-codiq-success-soft" : ""}`}
            >
              <span
                className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${step.done ? "bg-codiq-success text-codiq-on-fill" : "border border-codiq-border-strong text-codiq-text-muted"}`}
              >
                {step.done ? (
                  <Check className="h-3.5 w-3.5" />
                ) : (
                  <Circle className="h-2 w-2 fill-current" />
                )}
              </span>
              <span className="min-w-0 flex-1">
                <span
                  className={`block text-sm font-bold ${step.done ? "text-codiq-success line-through decoration-codiq-success-border" : "text-codiq-text"}`}
                >
                  {label.title}
                </span>
                {!step.done ? (
                  <span className="mt-0.5 block text-[12px] leading-5 text-codiq-text-muted">
                    {label.hint}
                  </span>
                ) : null}
              </span>
              {!step.done ? (
                <Button
                  type="button"
                  size="sm"
                  variant="outline"
                  data-testid={`onboarding-cta-${step.key}`}
                  onClick={() => {
                    if (step.key === "order_preview") {
                      setExample(state.preview);
                      void post("preview-seen");
                    } else if (step.key === "store_shared" && storeSlug) {
                      void shareStoreLink(storeSlug, storeName ?? storeSlug);
                    } else if (step.href) navigate(step.href);
                  }}
                  className="h-8 shrink-0 text-[12px]"
                >
                  {label.cta}
                  <ArrowLeft className="mr-1 h-3 w-3" />
                </Button>
              ) : null}
            </Card>
          );
        })}
      </ol>

      <ExampleOrder of={example} onClose={() => setExample(null)} />
    </section>
  );
}

function ExampleLine({ label, amount }: { label: string; amount: number }) {
  return (
    <div className="flex justify-between gap-4">
      <span>{label}</span>
      <span className="font-bold">{iqd(amount)}</span>
    </div>
  );
}

/** Built from his own product; said plainly to be an example, so he does not look for it. */
function ExampleOrder({ of, onClose }: { of: Onboarding["preview"]; onClose: () => void }) {
  if (!of) return null;
  const goods = `${of.productName} × ${money.format(of.quantity)}`;
  return (
    <Card look="sm line" data-testid="onboarding-preview" className="mt-4">
      <p className="flex items-center gap-1.5 text-[12px] font-bold text-codiq-accent">
        <PackageCheck className="h-3.5 w-3.5" />
        {t("onboarding.example.title")}
      </p>
      <div className="mt-3 space-y-1.5 text-sm text-codiq-text-secondary">
        <ExampleLine label={goods} amount={of.unitPriceIqd} />
        <ExampleLine label={t("onboarding.example.delivery")} amount={of.deliveryFeeIqd} />
        <div className="border-t border-codiq-neutral-soft pt-1.5 text-base">
          <ExampleLine label={t("onboarding.example.total")} amount={of.totalIqd} />
        </div>
      </div>
      <p className="mt-3 rounded-xl bg-codiq-surface-sunken px-3 py-2 text-[11px] leading-5 text-codiq-text-muted">
        {t("onboarding.example.only")}
      </p>
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid="onboarding-preview-close"
        className="mt-3"
        onClick={onClose}
      >
        {t("onboarding.example.close")}
      </Button>
    </Card>
  );
}
