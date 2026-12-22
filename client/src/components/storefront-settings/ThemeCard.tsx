/**
 * Ideas study م-2/م-3 — «المظهر»: the store's colour and font. A ready look sets both at once
 * (م-3), the colour can then be any the merchant likes, and the phone beside it shows the shop
 * as it will be before anything is saved. One colour is all he picks: every shade is derived
 * from it (shared/storefront/theme.ts), deepened if white text would not read on it.
 */
import { useEffect, useState } from "react";
import { Paintbrush } from "lucide-react";
import { Button } from "@/components/ui/button";
import {
  FONT_FAMILIES,
  STORE_FONTS,
  STORE_THEME_PRESETS,
  storePalette,
  PLATFORM_ACCENT,
  type StoreFont,
} from "@shared/storefront/theme";
import { arStoreTheme } from "@/i18n/ar-store-theme";
import { fontStack, loadStoreFont } from "@/lib/store-theme";
import { Notice } from "@/components/ui/notice";
import { Card, useSection, type Settings } from "./kit";
import { ThemePreview } from "./ThemePreview";

type CardProps = { settings: Settings; base: string; onSaved: (settings: Settings) => void };
const chip =
  "rounded-xl border border-codiq-border px-3 py-2 text-xs font-bold text-codiq-text-secondary " +
  "aria-pressed:border-codiq-accent aria-pressed:bg-codiq-accent-soft aria-pressed:text-codiq-accent";

function Presets({ pick }: { pick: (accent: string | null, font: StoreFont) => void }) {
  return (
    <div>
      <p className="mb-2 text-xs font-bold text-codiq-text-secondary">{arStoreTheme.presets}</p>
      <div className="flex flex-wrap gap-2">
        {STORE_THEME_PRESETS.map((preset) => (
          <button
            key={preset.key}
            type="button"
            data-testid={`theme-preset-${preset.key}`}
            onClick={() => pick(preset.accent, preset.font)}
            className={`${chip} inline-flex items-center gap-2`}
          >
            <span
              aria-hidden
              className="h-4 w-4 rounded-full"
              style={{ background: preset.accent ?? PLATFORM_ACCENT }}
            />
            {arStoreTheme[`preset.${preset.key}`]}
          </button>
        ))}
      </div>
    </div>
  );
}

function ColourField({ accent, set }: { accent: string | null; set: (v: string | null) => void }) {
  const drawn = accent ? storePalette(accent)?.day["--codiq-accent"] : null;
  return (
    <div>
      <p className="mb-2 text-xs font-bold text-codiq-text-secondary">{arStoreTheme.colour}</p>
      <div className="flex flex-wrap items-center gap-2">
        <input
          type="color"
          data-testid="theme-colour"
          aria-label={arStoreTheme.colour}
          value={accent ?? PLATFORM_ACCENT}
          onChange={(event) => set(event.target.value.toLowerCase())}
          className="h-10 w-14 cursor-pointer rounded-lg border border-codiq-border bg-codiq-surface"
        />
        <code dir="ltr" className="text-xs text-codiq-text-secondary">
          {accent ?? PLATFORM_ACCENT}
        </code>
        <button
          type="button"
          aria-pressed={accent === null}
          onClick={() => set(null)}
          className={chip}
        >
          {arStoreTheme.platformColour}
        </button>
      </div>
      {drawn && drawn !== accent ? (
        <p data-testid="theme-deepened" className="mt-2 text-xs text-codiq-text-muted">
          {arStoreTheme.deepened}
        </p>
      ) : null}
    </div>
  );
}

function FontField({ font, set }: { font: StoreFont; set: (font: StoreFont) => void }) {
  useEffect(() => STORE_FONTS.forEach(loadStoreFont), []);
  return (
    <div>
      <p className="mb-2 text-xs font-bold text-codiq-text-secondary">{arStoreTheme.font}</p>
      <div role="radiogroup" className="grid grid-cols-2 gap-2">
        {STORE_FONTS.map((option) => (
          <button
            key={option}
            type="button"
            role="radio"
            aria-checked={font === option}
            aria-pressed={font === option}
            data-testid={`theme-font-${option}`}
            onClick={() => set(option)}
            className={`${chip} text-start`}
          >
            <span className="block text-sm" style={{ fontFamily: fontStack(option) }}>
              {arStoreTheme.sample}
            </span>
            <span dir="ltr" className="text-[10px] text-codiq-text-muted">
              {FONT_FAMILIES[option].family.replaceAll('"', "")}
            </span>
          </button>
        ))}
      </div>
    </div>
  );
}

export function ThemeCard({ settings, base, onSaved }: CardProps) {
  const { busy, error, save } = useSection(base, onSaved);
  const [accent, setAccent] = useState<string | null>(settings.themeAccent);
  const [font, setFont] = useState<StoreFont>(settings.themeFont);
  const changed = accent !== settings.themeAccent || font !== settings.themeFont;
  return (
    <Card
      icon={Paintbrush}
      title={arStoreTheme.title}
      hint={arStoreTheme.hint}
      testId="storefront-theme"
    >
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-[1fr_260px]">
        <div className="space-y-5">
          <Presets
            pick={(nextAccent, nextFont) => {
              setAccent(nextAccent);
              setFont(nextFont);
            }}
          />
          <ColourField accent={accent} set={setAccent} />
          <FontField font={font} set={setFont} />
          <Button
            disabled={busy || !changed}
            data-testid="theme-save"
            onClick={() => void save({ themeAccent: accent, themeFont: font }, arStoreTheme.saved)}
          >
            {arStoreTheme.save}
          </Button>
          {error ? (
            <Notice tone="danger" size="sm">{error}</Notice>
          ) : null}
        </div>
        <ThemePreview accent={accent} font={font} storeName={settings.name} />
      </div>
    </Card>
  );
}
