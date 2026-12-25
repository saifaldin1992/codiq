/** ق-508 — the four choices of the look: two colours, a font and the shape of the buttons. */
import { useEffect } from "react";
import {
  BUTTON_SHAPES,
  IDENTITY_FONTS,
  identityVariables,
  readableColours,
  unreadableColours,
  type ButtonShape,
  type IdentityLook,
} from "@shared/platform/identity";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { Notice } from "@/components/ui/notice";
import { arPlatformIdentity as words } from "@/i18n/ar-platform-identity";
import { loadStoreFont } from "@/lib/store-theme";

type LookProps = { look: IdentityLook; set: (change: Partial<IdentityLook>) => void };
const colourBox =
  "h-12 w-16 shrink-0 cursor-pointer rounded-xl border border-codiq-field-line " +
  "bg-codiq-surface p-1";

function Colour({ name, look, set }: LookProps & { name: "accent" | "live" }) {
  const reads = !unreadableColours(look).includes(name);
  return (
    <div data-testid={`identity-${name}`}>
      <label className="flex items-center gap-3">
        <input
          type="color"
          value={look[name]}
          onChange={(event) => set({ [name]: event.target.value.toLowerCase() })}
          className={colourBox}
        />
        <span>
          <span className="block text-sm font-bold text-codiq-text">{words[name]}</span>
          <span className="block text-xs text-codiq-text-secondary">{words[`${name}Hint`]}</span>
        </span>
      </label>
      {reads ? null : (
        <Notice tone="danger" className="mt-3" testId={`identity-${name}-unreadable`}>
          <p>{words.unreadable}</p>
          <Button
            size="sm"
            className="mt-2"
            data-testid={`identity-${name}-fix`}
            onClick={() => set({ [name]: readableColours(look)[name] })}
          >
            {words.fix}
          </Button>
        </Notice>
      )}
    </div>
  );
}

export function ColoursCard(props: LookProps) {
  return (
    <Card as="section" look="xl" className="space-y-4">
      <h2 className="text-lg font-bold text-codiq-text">{words.colours}</h2>
      <Colour name="accent" {...props} />
      <Colour name="live" {...props} />
    </Card>
  );
}

export function FontCard({ look, set }: LookProps) {
  useEffect(() => {
    for (const font of IDENTITY_FONTS) if (font !== "pulse") loadStoreFont(font);
  }, []);
  return (
    <Card as="section" look="xl" className="space-y-3">
      <h2 className="text-lg font-bold text-codiq-text">{words.font}</h2>
      <div className="grid grid-cols-2 gap-2 sm:grid-cols-3">
        {IDENTITY_FONTS.map((font) => {
          const family = identityVariables({ ...look, font }, "day", true)["--font-sans"];
          return (
            <button
              key={font}
              type="button"
              aria-pressed={look.font === font}
              data-testid={`identity-font-${font}`}
              onClick={() => set({ font })}
              style={{ fontFamily: family }}
              className={
                "rounded-2xl border border-codiq-field-line p-3 text-start text-codiq-text " +
                "aria-pressed:border-codiq-accent aria-pressed:bg-codiq-accent-soft"
              }
            >
              <span className="block font-bold">{words[`font.${font}`]}</span>
              <span className="block text-xs">{words.sample}</span>
            </button>
          );
        })}
      </div>
    </Card>
  );
}

export function ButtonsCard({ look, set }: LookProps) {
  return (
    <Card as="section" look="xl" className="space-y-3">
      <h2 className="text-lg font-bold text-codiq-text">{words.buttons}</h2>
      <div className="flex flex-wrap gap-2">
        {(Object.keys(BUTTON_SHAPES) as ButtonShape[]).map((shape) => (
          <Chip
            key={shape}
            on={look.buttons === shape}
            data-testid={`identity-buttons-${shape}`}
            onClick={() => set({ buttons: shape })}
          >
            {words[`buttons.${shape}`]}
          </Chip>
        ))}
      </div>
    </Card>
  );
}
