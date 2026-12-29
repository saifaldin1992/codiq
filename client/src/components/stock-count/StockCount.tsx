/** ق-534 — «جرد المخزون»: he counts the shelf, sees the difference, and agrees. */
import "@/i18n/for-stock-count";
import { useState } from "react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { LoadingLine } from "@/components/ui/loading-line";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { usePanelRead } from "@/hooks/usePanelRead";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { num } from "@/lib/locale";
import type { StockCountView } from "@shared/merchant/stock-count";
import { Counting } from "./Counting";
import { Differences } from "./Differences";
import { Start } from "./Start";
import { type CountUrls, countUrls } from "./urls";
import { lines, pieces } from "./words";

const STEPS = ["write", "report", "fixed"] as const;
type Step = (typeof STEPS)[number];
const RULES = ["blind", "sales", "courier", "uncounted", "kept"] as const;

function Steps({ now }: { now: Step }) {
  return (
    <ol className="flex flex-wrap gap-2" data-testid="count-steps">
      {STEPS.map((step, at) => (
        <li key={step} aria-current={step === now ? "step" : undefined}>
          <Badge size="lg" tone={step === now ? "accent" : "neutral"}>
            {num(at + 1)}. {t(`shelf.step.${step}`)}
          </Badge>
        </li>
      ))}
    </ol>
  );
}

function Rules() {
  return (
    <Card as="section" className="space-y-2">
      <h2 className="font-bold text-codiq-text">{t("shelf.rules")}</h2>
      <ul className="list-inside list-disc space-y-1 text-sm leading-7 text-codiq-text-secondary">
        {RULES.map((rule) => (
          <li key={rule}>{t(`shelf.rule.${rule}`)}</li>
        ))}
      </ul>
    </Card>
  );
}

type ReportProps = {
  urls: CountUrls;
  count: StockCountView;
  busy: boolean;
  onAgree: () => void;
  onBack: () => void;
};
function Report({ urls, count, busy, onAgree, onBack }: ReportProps) {
  const { different } = count;
  return (
    <Card as="section" className="space-y-3">
      <h2 className="font-bold text-codiq-text">
        {different ? t("shelf.differ", { lines: num(different) }) : t("shelf.same")}
      </h2>
      {different ? <Differences urls={urls} /> : null}
      <div className="flex flex-wrap gap-2">
        <Button type="button" disabled={busy} onClick={onAgree}>
          {t(different ? "shelf.agree" : "shelf.end")}
        </Button>
        <Button type="button" variant="outline" disabled={busy} onClick={onBack}>
          {t("shelf.back")}
        </Button>
      </div>
    </Card>
  );
}

function Fixed({
  urls,
  count,
  onAgain,
}: {
  urls: CountUrls;
  count: StockCountView;
  onAgain: () => void;
}) {
  const said = count.left ? "shelf.fixedSome" : "shelf.fixed";
  const corrected = count.different > count.left;
  const facts = [
    ["counted", lines(count.counted)],
    ["matched", num(count.matched)],
    ["missing", pieces(count.missing)],
    ["extra", pieces(count.extra)],
  ] as const;
  return (
    <Card as="section" className="space-y-3">
      <Notice tone="success">{t(corrected ? said : "shelf.nothing")}</Notice>
      <h2 className="font-bold text-codiq-text">{t("shelf.report")}</h2>
      <dl className="divide-y divide-codiq-border text-sm" data-testid="count-report">
        {facts.map(([fact, value]) => (
          <div key={fact} className="flex justify-between gap-3 py-2">
            <dt className="text-codiq-text-secondary">{t(`shelf.r.${fact}`)}</dt>
            <dd className="font-bold text-codiq-text">{value}</dd>
          </div>
        ))}
      </dl>
      {count.left ? (
        <div className="space-y-2" data-testid="count-left">
          <h3 className="text-sm font-bold text-codiq-text">{t("shelf.leftTitle")}</h3>
          <Notice tone="warning">{t("shelf.leftWhy")}</Notice>
          <Differences urls={urls} ended />
        </div>
      ) : null}
      <div className="flex flex-wrap gap-2">
        <Button asChild variant="outline">
          <a href={urls.report} download>
            {t("shelf.file")}
          </a>
        </Button>
        <Button type="button" variant="outline" onClick={onAgain}>
          {t("shelf.again")}
        </Button>
      </div>
    </Card>
  );
}

function useStockCount(slug: string, base: string) {
  const { view, setView, unread, reload } = usePanelRead<{ count: StockCountView | null }>(
    `${base}/inventory/count`
  );
  const [step, setStep] = useState<Step>("write");
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const count = view?.count ?? null;
  const urls = countUrls(slug, count?.id ?? "");
  /** Sends one act; what stands on the server is read again when it is refused. */
  async function act(url: string, method: "POST" | "DELETE", next: Step, body?: object) {
    setBusy(true);
    setFailure(null);
    try {
      const answer = await dashboardApi<{ count: StockCountView } | undefined>(url, {
        method,
        headers: { "content-type": "application/json" },
        body: JSON.stringify(body ?? {}),
      });
      setView({ count: answer?.count ?? null });
      setStep(next);
    } catch (error) {
      setFailure(failureText(error));
      await reload();
    }
    setBusy(false);
  }
  return {
    ...{ view, count, urls, step, setStep, failure, busy, unread, reload },
    told: (next: StockCountView | null) => setView({ count: next }),
    /** The numbers above the list are read with it: two saves may have answered out of order. */
    see: () => reload().then(() => setStep("report")),
    again: () => {
      setView({ count: null });
      setStep("write");
    },
    start: (categoryId: string | null) =>
      void act(`${base}/inventory/counts`, "POST", "write", { categoryId }),
    finish: () => void act(urls.finish, "POST", "fixed"),
    cancel: async () => {
      const yes = await askConfirm(t("shelf.cancelAsk"), {
        detail: t("shelf.cancelDetail"),
        confirmLabel: t("shelf.cancel"),
        cancelLabel: t("shelf.keep"),
        destructive: true,
      });
      if (yes) await act(urls.itself, "DELETE", "write");
    },
  };
}

export function StockCount({ storeSlug }: { storeSlug: string }) {
  const slug = encodeURIComponent(storeSlug);
  const base = `/api/merchant/stores/${slug}`;
  const view = useStockCount(slug, base);
  const { count, urls, step, busy, failure } = view;
  if (view.unread) return <NotRead why={view.unread} onRetry={() => void view.reload()} />;
  if (!view.view) return <LoadingLine />;
  return (
    <div className="space-y-4">
      <p className="text-sm text-codiq-text-secondary">{t("shelf.hint")}</p>
      <Steps now={step} />
      {count ? <Notice tone="danger">{failure}</Notice> : null}
      {!count ? <Start {...{ base, busy, failure }} onStart={view.start} /> : null}
      {count && step === "write" ? (
        <Counting
          {...{ urls, count }}
          onCounted={view.told}
          onSee={view.see}
          onCancel={() => void view.cancel()}
        />
      ) : null}
      {count && step === "report" ? (
        <Report
          {...{ urls, count, busy }}
          onAgree={view.finish}
          onBack={() => view.setStep("write")}
        />
      ) : null}
      {count && step === "fixed" ? <Fixed {...{ urls, count }} onAgain={view.again} /> : null}
      <Rules />
    </div>
  );
}
