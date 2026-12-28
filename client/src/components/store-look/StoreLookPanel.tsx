/**
 * ق-509 (الشغلة 109) — «هوية متجري»: the store's logo, colour, font, phone icon and cover in one
 * place, seen before they are saved and saved together. They reach the store, the invoice, the
 * mails, the picture of a shared link and the phone's home screen.
 */
import "@/i18n/for-store-desk";
import { Button } from "@/components/ui/button";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import { PlanGate } from "@/components/plans/PlanGate";
import { ColourCard, FontCard } from "./ColourAndFont";
import { type LookEditor, useStoreLook } from "./look-draft";
import { CoverCard, IconCard, LogoCard } from "./LookPictures";
import { LookPreview } from "./LookPreview";

export function StoreLookPanel({ storeSlug }: { storeSlug?: string }) {
  if (!storeSlug) return <p className="text-sm text-codiq-text-muted">{words.noStore}</p>;
  return <Editor key={storeSlug} storeSlug={storeSlug} />;
}

function Editor({ storeSlug }: { storeSlug: string }) {
  const editor = useStoreLook(storeSlug);
  const { draft: look, unread, load, change, setPicture } = editor;
  if (unread) return <NotRead why={unread} onRetry={() => void load()} />;
  if (!look) return <LoadingSkeleton />;
  return (
    <div className="max-w-[1100px] space-y-4" data-testid="store-look">
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <LogoCard look={look} setPicture={setPicture} />
          <ColourCard look={look} change={change} />
          <PlanGate storeSlug={storeSlug} feature="themes">
            <FontCard look={look} change={change} />
          </PlanGate>
          <IconCard look={look} setPicture={setPicture} />
          <CoverCard look={look} setPicture={setPicture} />
        </div>
        <div className="order-first lg:sticky lg:top-4 lg:order-none">
          <LookPreview look={look} />
        </div>
      </div>
      <SaveBar {...editor} />
    </div>
  );
}

function SaveBar({ dirty, busy, failure, save, undo }: LookEditor) {
  return (
    <div
      className={
        // On a phone it stands over the bar of pages (dashboard-shell/phone-bar.tsx).
        "sticky bottom-[calc(4.75rem+env(safe-area-inset-bottom))] z-10 space-y-2 rounded-2xl " +
        "border border-codiq-border bg-codiq-surface p-3 shadow-lg lg:bottom-3"
      }
    >
      <Notice tone="danger" testId="look-failure">
        {failure}
      </Notice>
      <div className="flex flex-wrap items-center gap-2">
        <p role="status" data-testid="look-state" className="flex-1 text-sm font-bold">
          {words[dirty ? "dirty" : "clean"]}
        </p>
        <Button variant="outline" disabled={!dirty || busy} data-testid="look-undo" onClick={undo}>
          {words.undo}
        </Button>
        <Button disabled={!dirty || busy} data-testid="look-save" onClick={() => void save()}>
          {busy ? words.saving : words.save}
        </Button>
      </div>
    </div>
  );
}
