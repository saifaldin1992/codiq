/**
 * ق-487 — a line for the programmer who connects the merchant's own system: small, and apart
 * from what the merchant reads. Its words end in `.forDeveloper`, the one place where
 * `pnpm plain-words:guard` accepts a programmer's word.
 */
import type { ReactNode } from "react";

export function DeveloperNote({ code, children }: { code: string; children: ReactNode }) {
  return (
    <p className="text-xs leading-5 text-codiq-text-muted">
      {children}{" "}
      <code dir="ltr" className="rounded bg-codiq-surface-sunken px-1">
        {code}
      </code>
    </p>
  );
}
