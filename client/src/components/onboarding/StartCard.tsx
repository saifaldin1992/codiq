import "@/i18n/for-onboarding"; // first: its words
import { Check, ChevronLeft, X } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import type { Start, Step } from "./use-start";

function progressWords(done: number, total: number) {
  if (done === 0) return t("onboarding.done.none", { total });
  if (done === 1) return t("onboarding.done.one", { total });
  if (done === 2) return t("onboarding.done.two", { total });
  return t("onboarding.done.few", { done, total });
}

/**
 * ق-500 — the new store's six steps, above everything on its home until they are done. The first
 * one left stands open with its reason and its button; the rest are a line each. It can be hidden,
 * and once hidden or finished it does not come back. On a phone the balance goes before it from
 * the store's first order (ق-457).
 */
export function StartCard(props: { start: Start; storeName: string; selling: boolean }) {
  const { start, storeName, selling } = props;
  const { state } = start;
  if (!state?.visible) return null;
  const percent = Math.round((state.completedCount / state.totalCount) * 100);
  const next = state.steps.find((step) => !step.done);
  return (
    <section
      className={selling ? undefined : "max-sm:order-first"}
      data-testid="merchant-onboarding"
    >
      <h2 className="mb-3 text-2xl font-bold text-codiq-text">
        {t("onboarding.welcome", { store: storeName })}
      </h2>
      <Card>
        <div className="flex items-start justify-between gap-3">
          <div>
            <p data-testid="onboarding-ready" className="text-xl font-bold text-codiq-text">
              {t("onboarding.ready", { pct: percent })}
            </p>
            <p className="mt-1 text-sm text-codiq-text-muted">
              {progressWords(state.completedCount, state.totalCount)}
            </p>
          </div>
          <Button
            type="button"
            variant="ghost"
            size="xs"
            data-testid="onboarding-dismiss"
            onClick={start.dismiss}
          >
            <X />
            {t("onboarding.dismiss")}
          </Button>
        </div>
        <div className="my-4 h-2.5 overflow-hidden rounded-full bg-codiq-border">
          <div
            className="h-full rounded-full bg-codiq-accent transition-all"
            style={{ width: `${percent}%` }}
          />
        </div>
        <Notice tone="danger" className="mb-3">
          {start.failure}
        </Notice>
        <ol className="grid gap-2" style={COLUMNS}>
          {state.steps.map((step) => (
            <StepBox key={step.key} step={step} start={start} open={step === next} />
          ))}
        </ol>
      </Card>
    </section>
  );
}

/** A line each on a phone, and as many beside each other as the page has room for. */
const COLUMNS = { gridTemplateColumns: "repeat(auto-fit, minmax(min(100%, 230px), 1fr))" };

type BoxProps = { step: Step; start: Start; open: boolean };

function StepBox({ step, start, open }: BoxProps) {
  const testId = `onboarding-step-${step.key}`;
  if (open)
    return (
      <li className="rounded-2xl bg-codiq-accent-soft p-4" data-testid={testId}>
        <OpenStep step={step} start={start} />
      </li>
    );
  const title = t(`onboarding.${step.key}.title`);
  if (step.done)
    return (
      <li
        className="flex items-center gap-3 self-start p-3 text-sm text-codiq-text-muted"
        data-testid={testId}
      >
        <Mark done />
        <span className="line-through">{title}</span>
        <span className="sr-only">{t("onboarding.isDone")}</span>
      </li>
    );
  // Before his first product there is no example to open: the line says when there will be.
  const early = step.key === "order_preview" && !start.state?.preview;
  return (
    <li data-testid={testId}>
      <button
        type="button"
        disabled={early}
        data-testid={`onboarding-cta-${step.key}`}
        onClick={() => start.go(step)}
        className="flex w-full items-center gap-3 rounded-2xl p-3 text-start text-sm font-bold text-codiq-text hover:bg-codiq-neutral-soft"
      >
        <Mark />
        <span className="min-w-0 flex-1">
          {title}
          {early ? (
            <span className="block text-xs font-medium text-codiq-text-muted">
              {t("onboarding.order_preview.later")}
            </span>
          ) : null}
        </span>
        {early ? null : <ChevronLeft className="h-5 w-5 shrink-0 text-codiq-text-muted" />}
      </button>
    </li>
  );
}

function Mark({ done, open }: { done?: boolean; open?: boolean }) {
  const look = done
    ? "bg-codiq-success text-codiq-on-fill"
    : `border-2 ${open ? "border-codiq-accent" : "border-codiq-border-strong"}`;
  return (
    <span
      aria-hidden="true"
      className={`grid h-6 w-6 shrink-0 place-items-center rounded-full ${look}`}
    >
      {done ? <Check className="h-4 w-4" /> : null}
    </span>
  );
}

/** The step he is on: why, and the button that does it. A saved draft is published right here. */
function OpenStep({ step, start }: Omit<BoxProps, "open">) {
  const draft = step.key === "first_product" ? (start.state?.draft ?? null) : null;
  return (
    <>
      <div className="flex items-center gap-3 text-base font-bold text-codiq-text">
        <Mark open />
        <span className="min-w-0 flex-1">{t(`onboarding.${step.key}.title`)}</span>
        {draft ? <Badge tone="warning">{t("onboarding.draft.badge")}</Badge> : null}
      </div>
      <p className="mt-2 text-sm leading-7 text-codiq-text">
        {draft
          ? t("onboarding.draft.hint", { name: draft.name })
          : t(`onboarding.${step.key}.hint`)}
      </p>
      <Button
        type="button"
        className="mt-3"
        disabled={start.busy}
        data-testid={draft ? "onboarding-publish" : `onboarding-cta-${step.key}`}
        onClick={() => (draft ? void start.publish(draft) : start.go(step))}
      >
        {draft ? t("onboarding.draft.cta") : t(`onboarding.${step.key}.cta`)}
      </Button>
    </>
  );
}
