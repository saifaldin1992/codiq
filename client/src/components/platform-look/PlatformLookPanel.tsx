/**
 * ق-508 (الشغلة 108) — «الهوية البصرية»: Codiq's own colours, font, buttons, logo and icon. The
 * owner tries them on the preview, publishes them to everyone at once, and brings any earlier look
 * back with a press. A colour whose words cannot be read stops the publish and offers its fix.
 */
import { unreadableColours, type IdentityLook } from "@shared/platform/identity";
import { Button } from "@/components/ui/button";
import { NotRead } from "@/components/ui/not-read";
import { Notice } from "@/components/ui/notice";
import { LoadingSkeleton } from "@/components/ui/skeleton";
import { arPlatformIdentity as words } from "@/i18n/ar-platform-identity";
import { useIdentity, usePublish } from "./identity-draft";
import { ButtonsCard, ColoursCard, FontCard } from "./IdentityFields";
import { IdentityHistory } from "./IdentityHistory";
import { IdentityPreview } from "./IdentityPreview";
import { PicturesCard } from "./PicturesCard";

export function PlatformLookPanel() {
  const { admin, draft, setDraft, unread, load, dirty, undo } = useIdentity();
  const { busy, done, failure, publish, restore } = usePublish(load);
  if (unread) return <NotRead why={unread} onRetry={() => void load()} />;
  if (!admin || !draft) return <LoadingSkeleton />;
  const set = (change: Partial<IdentityLook>) =>
    setDraft({ ...draft, look: { ...draft.look, ...change } });
  const fields = { look: draft.look, set };
  const blocked = busy || done || !dirty || unreadableColours(draft.look).length > 0;
  return (
    <div className="max-w-[1100px] space-y-4" data-testid="platform-identity">
      <p className="text-sm leading-7 text-codiq-text-secondary">{words.intro}</p>
      <div className="grid items-start gap-4 lg:grid-cols-[minmax(0,1fr)_400px]">
        <div className="space-y-4">
          <ColoursCard {...fields} />
          <FontCard {...fields} />
          <ButtonsCard {...fields} />
          <PicturesCard draft={draft} current={admin.current} setDraft={setDraft} />
        </div>
        <div className="order-first space-y-4 lg:sticky lg:top-4 lg:order-none">
          <IdentityPreview draft={draft} current={admin.current} />
          <div className="flex flex-wrap gap-2">
            <Button
              disabled={blocked}
              data-testid="identity-publish"
              onClick={() => void publish(draft)}
            >
              {busy ? words.publishing : words.publish}
            </Button>
            {dirty ? (
              <Button variant="outline" data-testid="identity-undo" onClick={undo}>
                {words.undo}
              </Button>
            ) : null}
          </div>
          <Notice tone="danger" testId="identity-failure">
            {failure}
          </Notice>
          <Notice tone="success" testId="identity-done">
            {done ? words.published : null}
          </Notice>
          <p className="text-xs leading-6 text-codiq-text-secondary">{words.notChanged}</p>
        </div>
      </div>
      <IdentityHistory admin={admin} busy={busy || done} restore={(n) => void restore(n)} />
    </div>
  );
}
