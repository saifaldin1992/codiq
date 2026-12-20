/** The pieces the account screens share: field and button styles, the error line, the way back. */
import { ChevronLeft, CircleAlert } from "lucide-react";
import { Link } from "wouter";

export const field =
  "w-full rounded-2xl border border-codiq-border bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text";
export const primary =
  "w-full rounded-full bg-codiq-accent py-3 text-sm font-black text-codiq-surface disabled:opacity-50";

const tone = "font-semibold text-codiq-danger";

export function Problem({ text }: { text: string | null }) {
  return text ? (
    <p
      className={`flex items-center gap-2 rounded-2xl bg-codiq-danger-soft px-3 py-2 text-xs ${tone}`}
      data-testid="market-account-error"
    >
      <CircleAlert className="h-4 w-4 shrink-0" /> {text}
    </p>
  ) : null;
}

export function Back({ href, label }: { href: string; label: string }) {
  return (
    <Link
      href={href}
      className="inline-flex items-center gap-1 text-xs font-bold text-codiq-accent"
    >
      <ChevronLeft className="h-4 w-4 rotate-180" /> {label}
    </Link>
  );
}
