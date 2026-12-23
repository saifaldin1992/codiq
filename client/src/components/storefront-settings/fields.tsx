import { Button } from "@/components/ui/button";
import { Notice } from "@/components/ui/notice";

export const HIDDEN = "border-dashed border-codiq-border-strong bg-codiq-surface-sunken";

export const label = "block space-y-1.5 text-xs font-bold text-codiq-text-secondary";

export function SaveRow({
  busy,
  error,
  labelText = "حفظ",
}: {
  busy: boolean;
  error: string | null;
  labelText?: string;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <Button
        type="submit"
        size="sm"
        disabled={busy}
        className="bg-codiq-accent hover:bg-codiq-accent-hover"
      >
        {busy ? "جارٍ الحفظ…" : labelText}
      </Button>
      <Notice tone="danger" size="sm">
        {error}
      </Notice>
    </div>
  );
}
