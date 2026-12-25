/**
 * ق-508 — Codiq in the look being tried, before anyone else sees it: the same buttons and cards
 * the screens use, with the look's variables on this frame alone. It is by day or by night as the
 * dashboard around it is.
 */
import type { CSSProperties } from "react";
import { Plus } from "lucide-react";
import { identityVariables } from "@shared/platform/identity";
import light from "@/assets/brand/codiq-logo-arabic-small-on-dark.svg?no-inline";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { useTheme } from "@/contexts/ThemeContext";
import { arPlatformIdentity as words } from "@/i18n/ar-platform-identity";
import { sameLook, shownPicture, type Draft, type Published } from "./identity-draft";

export function IdentityPreview({ draft, current }: { draft: Draft; current: Published }) {
  const { dark } = useTheme();
  // The published look is what the page already wears: nothing to set above it.
  const style = sameLook(draft.look, current)
    ? undefined
    : (identityVariables(draft.look, dark ? "night" : "day", true) as CSSProperties);
  const logo = shownPicture("logo", draft, current);
  return (
    <Card as="section" look="xl" className="space-y-3">
      <h2 className="text-lg font-bold text-codiq-text">{words.preview}</h2>
      <div
        data-testid="identity-preview"
        style={style}
        className="overflow-hidden rounded-3xl border border-codiq-border bg-codiq-canvas font-sans"
      >
        <div className="flex items-center bg-codiq-phone-head px-4 py-3">
          <img
            src={logo ?? light}
            alt=""
            loading="eager"
            className={logo ? "h-8 rounded-lg bg-codiq-on-fill p-1" : "h-8"}
          />
        </div>
        <div className="space-y-3 p-4">
          <Card>
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-xl font-bold text-codiq-accent-strong">
                {words["preview.title"]}
              </h3>
              <Badge tone="accent">{words["preview.chip"]}</Badge>
            </div>
            <p className="mt-1 text-sm text-codiq-text-secondary">{words["preview.text"]}</p>
            <p className="mt-2 text-sm font-bold text-codiq-accent">{words["preview.link"]}</p>
          </Card>
          <div aria-hidden className="pointer-events-none flex flex-wrap items-center gap-2">
            <Button tabIndex={-1}>{words["preview.go"]}</Button>
            <Button tabIndex={-1} variant="outline">
              {words["preview.other"]}
            </Button>
            <span
              className={
                "ms-auto grid h-12 w-12 place-items-center rounded-full bg-codiq-vivid " +
                "text-codiq-on-vivid"
              }
            >
              <Plus className="h-6 w-6" />
            </span>
          </div>
        </div>
      </div>
      <p className="text-xs text-codiq-text-secondary">
        {words[dark ? "preview.night" : "preview.day"]}
      </p>
    </Card>
  );
}
