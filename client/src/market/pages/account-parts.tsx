/** The pieces the account screens share: field and button styles, the error line, the way back. */
import { ChevronLeft } from "lucide-react";
import { Link } from "wouter";

export const field =
  "w-full rounded-2xl border border-codiq-border bg-codiq-surface px-3 py-2.5 text-sm text-codiq-text";
export const primary =
  "w-full rounded-full bg-codiq-accent py-3 text-sm font-black text-codiq-surface disabled:opacity-50";

export { Problem } from "./sign-in-parts";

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
