/** ق-529 — what the three monitoring pages are made of: their columns, a card, a row, a number. */
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import type { MessageKey } from "@/i18n/ar";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";

export function Columns({ main, side }: { main: ReactNode; side: ReactNode }) {
  return (
    <div className="grid max-w-[1180px] items-start gap-4 xl:grid-cols-[minmax(0,1.15fr)_minmax(0,1fr)]">
      <div className="min-w-0 space-y-4">{main}</div>
      <div className="min-w-0 space-y-4">{side}</div>
    </div>
  );
}

export function Part(props: {
  title: string;
  aside?: ReactNode;
  testId?: string;
  children: ReactNode;
}) {
  return (
    <Card as="section" data-testid={props.testId}>
      <div className="mb-3 flex flex-wrap items-center justify-between gap-2">
        <h2 className="font-display text-lg font-bold text-codiq-text">{props.title}</h2>
        {props.aside}
      </div>
      {props.children}
    </Card>
  );
}

export const Rows = ({ children }: { children: ReactNode }) => (
  <ul className="divide-y divide-codiq-border">{children}</ul>
);

/** What it is, a line or two under it, and what stands at its end. */
export function Row(props: {
  mark?: ReactNode;
  title: ReactNode;
  lines?: ReactNode[];
  end?: ReactNode;
  below?: ReactNode;
  testId?: string;
}) {
  return (
    <li className="py-3 first:pt-0 last:pb-0" data-testid={props.testId}>
      <div className="flex flex-wrap items-center gap-3">
        {props.mark}
        <div className="min-w-0 flex-1 basis-40">
          <p className="break-words text-sm font-bold text-codiq-text">{props.title}</p>
          {props.lines?.map((line, at) =>
            line ? (
              <p key={at} className="break-words text-xs leading-6 text-codiq-text-muted">
                {line}
              </p>
            ) : null
          )}
        </div>
        {props.end ? <div className="flex flex-wrap items-center gap-2">{props.end}</div> : null}
      </div>
      {props.below ? <div className="mt-3">{props.below}</div> : null}
    </li>
  );
}

export function Figure(props: { value: ReactNode; label: string; wide?: boolean }) {
  return (
    <div className={cn("rounded-2xl bg-codiq-surface-sunken p-3", props.wide && "col-span-2")}>
      <p className="font-display text-2xl font-extrabold text-codiq-text">{props.value}</p>
      <p className="mt-1 text-xs leading-5 text-codiq-text-muted">{props.label}</p>
    </div>
  );
}

export function HowItWorks({ lines }: { lines: MessageKey[] }) {
  return (
    <Part title={t("monitor.how")}>
      <ul className="divide-y divide-codiq-border">
        {lines.map((line) => (
          <li
            key={line}
            className="py-2.5 text-sm leading-6 text-codiq-text-secondary first:pt-0 last:pb-0"
          >
            {t(line)}
          </li>
        ))}
      </ul>
    </Part>
  );
}
