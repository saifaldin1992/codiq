/**
 * ق-532 — a table of the merchant's goods. On a phone each row is a card and every number carries
 * its column's name; from a tablet up it is a table.
 */
import type { ComponentProps, ReactNode } from "react";
import { cn } from "@/lib/utils";

export function RowTable(props: { heads: ReactNode[]; children: ReactNode; testId: string }) {
  return (
    <table className="block w-full text-sm md:table" data-testid={props.testId}>
      <thead className="hidden md:table-header-group">
        <tr className="text-xs text-codiq-text-muted">
          {props.heads.map((head, at) => (
            <th key={at} className="px-2 py-2 text-start font-bold">
              {head}
            </th>
          ))}
        </tr>
      </thead>
      <tbody className="block md:table-row-group">{props.children}</tbody>
    </table>
  );
}

export function Row({ className, ...rest }: ComponentProps<"tr">) {
  return (
    <tr
      className={cn(
        "flex flex-wrap items-center gap-x-4 gap-y-2 border-t border-codiq-border py-3",
        "md:table-row",
        className
      )}
      {...rest}
    />
  );
}

/** `label`: the column's name, read beside the value on a phone. */
export function Cell(props: { label?: string; children: ReactNode; className?: string }) {
  return (
    <td
      className={cn(
        "block md:table-cell md:px-2 md:py-3",
        props.label && "grow basis-1/5 self-start",
        props.className
      )}
    >
      {props.label ? (
        <span className="block text-[11px] text-codiq-text-muted md:hidden">{props.label}</span>
      ) : null}
      {props.children}
    </td>
  );
}
