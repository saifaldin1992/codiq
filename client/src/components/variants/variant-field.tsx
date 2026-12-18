/** A labelled text input in the merchant's variant form (Phase 20A). */
import type React from "react";

export function VariantField({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">{label}</span>
      <input
        {...props}
        className="w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3.5 py-2.5 text-sm text-codiq-text outline-none transition focus:border-codiq-accent focus:ring-4 focus:ring-codiq-accent/10"
      />
    </label>
  );
}
