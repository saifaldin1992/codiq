/** The pieces the account screens share: a line of the menu, the error line, the way back. */
import { ChevronLeft, type LucideIcon } from "lucide-react";
import { Link } from "wouter";

export { Problem } from "@/components/sign-in-parts";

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

export function MenuLink({
  href,
  icon: Icon,
  label,
  testId,
}: {
  href: string;
  icon: LucideIcon;
  label: string;
  testId: string;
}) {
  return (
    <Link
      href={href}
      className="flex items-center justify-between px-4 py-3.5 text-sm font-semibold text-codiq-text"
      data-testid={testId}
    >
      <span className="flex items-center gap-3">
        <Icon className="h-5 w-5 text-codiq-accent" /> {label}
      </span>
      <ChevronLeft className="h-4 w-4 text-codiq-text-muted" />
    </Link>
  );
}
