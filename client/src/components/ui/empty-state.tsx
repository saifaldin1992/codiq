/**
 * Ideas study ل-11 — one empty state for the dashboard: what is missing, why, and the first step
 * as a button. An empty list caused by a filter offers to clear it; an empty store offers to
 * start. The list screens used to end in a grey sentence each worded its own way.
 */
import type { LucideIcon } from "lucide-react";
import type { ReactNode } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";

type EmptyAction = { label: string; onClick: () => void };

export function EmptyState(props: {
  icon: LucideIcon;
  title: string;
  hint?: string;
  action?: EmptyAction | null;
  testId?: string;
}) {
  const Icon = props.icon;
  return (
    <div
      data-testid={props.testId ?? "empty-state"}
      className="rounded-[24px] bg-codiq-surface p-8 text-center shadow-sm"
    >
      <span className="mx-auto grid h-12 w-12 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
        <Icon className="h-6 w-6" strokeWidth={1.8} />
      </span>
      <p className="mt-3 font-bold text-codiq-text">{props.title}</p>
      {props.hint ? (
        <p className="mx-auto mt-1 max-w-md text-sm leading-6 text-codiq-text-muted">
          {props.hint}
        </p>
      ) : null}
      {props.action ? (
        <Button
          type="button"
          size="sm"
          className="mt-4"
          data-testid="empty-state-action"
          onClick={props.action.onClick}
        >
          {props.action.label}
        </Button>
      ) : null}
    </div>
  );
}

/** ق-382 — the short form, when a filter or a search simply matched nothing. */
export function EmptyLine({ children }: { children: ReactNode }) {
  return (
    <Card as="p" look="sm soft" className="py-6 text-center text-sm text-codiq-text-muted">
      {children}
    </Card>
  );
}
