/**
 * Ideas study ح-6 — «أين بياناتي إن غادرت؟» answered with a button: the store's full copy, one
 * ZIP. Shown in the OWNER's dashboard only (the server refuses staff whatever they hold).
 */
import { Archive, FileDown } from "lucide-react";
import { arStoreExport as words } from "@/i18n/ar-store-export";
import { FullRestorePanel } from "./full-restore";

export function FullExportCard({ storeSlug }: { storeSlug: string }) {
  if (!window.location.pathname.startsWith("/merchant/")) return null;
  const href = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/export/full.zip`;
  return (
    <section className="rounded-[26px] border border-codiq-surface bg-codiq-surface p-7 shadow-sm sm:p-9">
      <div className="flex items-center gap-3">
        <span className="grid h-11 w-11 place-items-center rounded-2xl bg-codiq-accent-soft text-codiq-accent-on-soft">
          <Archive className="h-5 w-5" aria-hidden />
        </span>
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
        className="mt-5 inline-flex items-center gap-2 rounded-xl border border-codiq-border-strong bg-codiq-surface px-4 py-2.5 text-sm font-bold text-codiq-accent transition hover:bg-codiq-canvas"
      >
        <FileDown className="h-4 w-4" aria-hidden />
        {words.download}
      </a>
      <FullRestorePanel storeSlug={storeSlug} />
    </section>
  );
}
