/** ق-509 — the store's one colour and its font (م-2). */
import { useEffect } from "react";
import { STORE_ACCENT, STORE_FONTS, STORE_SWATCHES, storePalette } from "@shared/storefront/theme";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { FontTile } from "@/components/ui/font-tile";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import { fontStack, loadStoreFont } from "@/lib/store-theme";
import { cn } from "@/lib/utils";
import type { Look } from "./look-draft";

type Props = { look: Look; change: (part: Partial<Look>) => void };

const swatch = "h-11 w-11 border-0 p-0 ring-2 ring-offset-2 ring-offset-codiq-surface";

export function ColourCard({ look, change }: Props) {
  const { accent } = look;
  const drawn = accent ? storePalette(accent)?.day["--codiq-accent"] : null;
  return (
    <Card as="section" look="xl" className="space-y-4" data-testid="look-colour">
      <div>
        <h2 className="text-lg font-bold text-codiq-text">{words.colour}</h2>
        <p className="text-sm leading-7 text-codiq-text-secondary">{words.colourHint}</p>
      </div>
      <div className="flex flex-wrap items-center gap-3">
        {STORE_SWATCHES.map(({ key, accent: colour }) => (
          <Chip
            key={key}
            on={accent === colour}
            aria-label={words[`colour.${key}`]}
            title={words[`colour.${key}`]}
            data-testid={`look-colour-${key}`}
            onClick={() => change({ accent: colour })}
            style={{ background: colour ?? STORE_ACCENT }}
            className={cn(swatch, accent === colour ? "ring-codiq-text" : "ring-transparent")}
          />
        ))}
      </div>
      <label className="flex w-fit cursor-pointer items-center gap-3 text-sm font-bold">
        <input
          type="color"
          data-testid="look-colour-other"
          value={accent ?? STORE_ACCENT}
          onChange={(event) => change({ accent: event.target.value.toLowerCase() })}
          className={
            "h-11 w-14 cursor-pointer rounded-xl border border-codiq-field-line " +
            "bg-codiq-surface p-1"
          }
        />
        {words.otherColour}
      </label>
      <p role="status" data-testid="look-colour-note" className="text-sm text-codiq-text-secondary">
        {drawn && drawn !== accent ? words.deepened : words.readable}
      </p>
    </Card>
  );
}

export function FontCard({ look, change }: Props) {
  useEffect(() => STORE_FONTS.forEach(loadStoreFont), []);
  return (
    <Card as="section" look="xl" className="space-y-3" data-testid="look-font">
      <div>
        <h2 className="text-lg font-bold text-codiq-text">{words.font}</h2>
        <p className="text-sm leading-7 text-codiq-text-secondary">{words.fontHint}</p>
      </div>
      <div className="grid grid-cols-2 gap-2">
        {STORE_FONTS.map((font) => (
          <FontTile
            key={font}
            on={look.font === font}
            family={fontStack(font)}
            name={words[`font.${font}`]}
            sample={words.sample}
            data-testid={`look-font-${font}`}
            onClick={() => change({ font })}
          />
        ))}
      </div>
    </Card>
  );
}
