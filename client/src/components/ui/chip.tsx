/**
 * ق-382 — one choice among a few, shown in a row: a filter, a tab, an answer. The chosen one is
 * filled. It says it is chosen to a screen reader too, in the word its `role` needs.
 */
import type { ComponentProps } from "react";
import { cn } from "@/lib/utils";

const SHAPE = [
  "inline-flex shrink-0 items-center justify-center gap-1.5 rounded-full border px-3 py-1.5",
  "text-xs font-bold outline-none transition-colors focus-visible:ring-4",
  "focus-visible:ring-codiq-accent-soft disabled:cursor-not-allowed disabled:opacity-60",
].join(" ");
const ON = "border-codiq-accent bg-codiq-accent text-codiq-on-fill";
const OFF = [
  "border-codiq-border bg-codiq-surface text-codiq-text-secondary",
  "hover:border-codiq-accent hover:text-codiq-accent",
].join(" ");
const SAYS = { tab: "aria-selected", radio: "aria-checked" } as const;

export function Chip(props: ComponentProps<"button"> & { on: boolean }) {
  const { on, className, role, ...rest } = props;
  const says = { [SAYS[role as keyof typeof SAYS] ?? "aria-pressed"]: on };
  return (
    <button
      type="button"
      role={role}
      className={cn(SHAPE, on ? ON : OFF, className)}
      {...says}
      {...rest}
    />
  );
}

/** A row of chips over a screen's parts; each is named `<testId>-<part>` for the tests. */
export function ChipTabs<T extends string>(props: {
  entries: readonly { id: T; label: string }[];
  chosen: T;
  onChoose: (id: T) => void;
  testId: string;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      {props.entries.map(({ id, label }) => (
        <Chip
          key={id}
          on={props.chosen === id}
          onClick={() => props.onChoose(id)}
          data-testid={`${props.testId}-${id}`}
        >
          {label}
        </Chip>
      ))}
    </div>
  );
}
