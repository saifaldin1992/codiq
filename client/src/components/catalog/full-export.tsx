/**
 * Ideas study ح-6 — «أين بياناتي إن غادرت؟» answered with a button: the store's full copy, one
 * ZIP. Shown in the OWNER's dashboard only (the server refuses staff whatever they hold).
 */
import { Archive, FileDown } from "lucide-react";
import { arStoreExport as words } from "@/i18n/ar-store-export";
import { FullRestorePanel } from "./full-restore";
import { IconTile } from "@/components/ui/icon-tile";
import { Card } from "@/components/ui/card";
import { buttonLook } from "@/components/ui/button";

export function FullExportCard({ storeSlug }: { storeSlug: string }) {
  if (!window.location.pathname.startsWith("/merchant/")) return null;
  const href = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/export/full.zip`;
  return (
    <Card as="section" look="xl">
      <div className="flex items-center gap-3">
        <IconTile icon={Archive} />
        <div>
          <h2 className="font-bold text-codiq-text">{words.title}</h2>
          <p className="mt-1 text-xs leading-6 text-codiq-text-muted">{words.body}</p>
        </div>
      </div>
      <p className="mt-3 text-[11px] text-codiq-text-muted">{words.note}</p>
      <a
        data-testid="store-full-export"
        href={href}
        download
        className={buttonLook({ variant: "outline-accent", className: "mt-5 rounded-xl" })}
      >
        <FileDown className="h-4 w-4" aria-hidden />
        {words.download}
      </a>
      <FullRestorePanel storeSlug={storeSlug} />
    </Card>
  );
}
