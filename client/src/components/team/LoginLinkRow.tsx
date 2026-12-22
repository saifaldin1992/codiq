/** ق-382 — the sign-in address a manager copies and sends to the person they just added. */
import { Copy } from "lucide-react";
import { Button } from "@/components/ui/button";
import { copyAndNotify } from "@/lib/notify";
import { t } from "@/i18n";

type Props = { path: string; label: string; copied: string; testId: string };

export function LoginLinkRow({ path, label, copied, testId }: Props) {
  const link = `${window.location.origin}${path}`;
  return (
    <div className="mb-4 flex flex-wrap items-center gap-2 rounded-2xl bg-codiq-accent-soft px-4 py-3 text-xs font-semibold text-codiq-accent-on-soft">
      <span>{label}</span>
      <code dir="ltr" className="min-w-0 break-all rounded-lg bg-codiq-surface px-2 py-1 font-bold">
        {link}
      </code>
      <Button
        type="button"
        variant="outline"
        size="xs"
        data-testid={testId}
        onClick={() => void copyAndNotify(link, copied)}
      >
        <Copy className="h-3.5 w-3.5" /> {t("secretOnce.copy")}
      </Button>
    </div>
  );
}
