/** A labelled text input in the merchant's variant form (Phase 20A). */
import type React from "react";
import { TextField } from "@/components/ui/field";

export function VariantField({
  label,
  ...props
}: React.InputHTMLAttributes<HTMLInputElement> & { label: string }) {
  return (
    <label className="block text-right">
      <span className="mb-1.5 block text-xs font-bold text-codiq-text-secondary">{label}</span>
      <TextField {...props} />
    </label>
  );
}
