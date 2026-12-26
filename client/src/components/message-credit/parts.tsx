/** ق-516 — what the two credit pages are made of. */
import type { ReactNode } from "react";
import { Card } from "@/components/ui/card";
import { cn } from "@/lib/utils";

export function Section(props: { title: string; testId: string; children: ReactNode }) {
  return (
    <Card as="section" data-testid={props.testId} className="space-y-3">
      <h2 className="text-base font-bold text-codiq-text">{props.title}</h2>
      {props.children}
    </Card>
  );
}

/** A list's line: what it is, a word under it, and its number at the other end. */
export function Row(props: {
  name: ReactNode;
  hint?: ReactNode;
  children?: ReactNode;
  testId?: string;
}) {
  return (
    <li
      data-testid={props.testId}
      className="flex items-center justify-between gap-3 border-t border-codiq-border py-3 text-sm first:border-t-0"
    >
      <span className="min-w-0">
        <span className="block text-codiq-text">{props.name}</span>
        {props.hint ? (
          <span className="mt-0.5 block text-xs leading-5 text-codiq-text-muted">{props.hint}</span>
        ) : null}
      </span>
      <span className="shrink-0 font-bold text-codiq-text">{props.children}</span>
    </li>
  );
}

export function CreditBar(props: { parts: [number, number]; whole: number; label: string }) {
  const wide = (part: number) => `${props.whole > 0 ? (100 * part) / props.whole : 0}%`;
  return (
    <div
      role="img"
      aria-label={props.label}
      className="flex h-3 overflow-hidden rounded-full bg-codiq-neutral-soft"
    >
      {props.parts.map((part, at) => (
        <span
          key={at}
          className={cn("h-full", at ? "bg-codiq-success" : "bg-codiq-accent")}
          style={{ width: wide(part) }}
        />
      ))}
    </div>
  );
}
