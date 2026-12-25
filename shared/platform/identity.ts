/**
 * ق-508 (الشغلة 108) — Codiq's own look as the owner sets it: two colours, a font and the shape of
 * the buttons. The default is the brand guide's «نبض» and writes nothing: index.css already is it.
 * Any other choice becomes the CSS below, written into the page by the server and into the owner's
 * preview by the client, from this one rule. A store's page keeps the stores' own look (ق-482).
 */
import { contrastOf, FONT_FAMILIES, HEX_COLOUR, shadeOf } from "../storefront/theme.js";

export const IDENTITY_FONTS = ["pulse", "rubik", "cairo", "tajawal", "almarai"] as const;
type IdentityFont = (typeof IDENTITY_FONTS)[number];
export const BUTTON_SHAPES = { pill: "9999px", rounded: "0.9rem", square: "0.35rem" } as const;
export type ButtonShape = keyof typeof BUTTON_SHAPES;

/** `accent` is the main colour; `live` is the bright one, of the add button. */
export type IdentityLook = {
  accent: string;
  live: string;
  font: IdentityFont;
  buttons: ButtonShape;
};
export const DEFAULT_LOOK: IdentityLook = {
  accent: "#1450ff",
  live: "#12c76a",
  font: "pulse",
  buttons: "pill",
};

/** What the colours are read against: index.css by day, GUIDE_NIGHT by night. */
const PAGE = "#f0f2fa";
const NIGHT_CARD = "#121a3b";
const ON_LIVE = "#06210f";
const READS = 4.5;

const accentReads = (hex: string) => contrastOf(hex, PAGE) >= READS;
const liveReads = (hex: string) => contrastOf(hex, ON_LIVE) >= READS;

/** The colours whose words could not be read; publishing waits for this to be empty. */
export function unreadableColours(look: Pick<IdentityLook, "accent" | "live">) {
  const colours: ("accent" | "live")[] = [];
  if (!accentReads(look.accent)) colours.push("accent");
  if (!liveReads(look.live)) colours.push("live");
  return colours;
}

/** Walks a colour's lightness by `step` until it reads; the hue stays. */
function until(hex: string, step: number, reads: (hex: string) => boolean) {
  let next = hex;
  for (let moved = step; !reads(next) && Math.abs(moved) <= 1; moved += step)
    next = shadeOf(hex, (l) => Math.min(1, Math.max(0, l + moved)));
  return next;
}

/** The nearest colours that read: the main one deeper, the live one lighter. */
export const readableColours = ({ accent, live }: Pick<IdentityLook, "accent" | "live">) => ({
  accent: until(accent, -0.01, accentReads),
  live: until(live, 0.01, liveReads),
});

type Variables = Record<string, string>;

function accentByDay(accent: string): Variables {
  const soft = shadeOf(accent, () => 0.95, 0.03);
  const pressed = shadeOf(accent, (l) => Math.max(0, l - 0.06));
  const strong = shadeOf(accent, () => 0.24, 0.08);
  return {
    "--codiq-accent": accent,
    "--codiq-accent-hover": pressed,
    "--codiq-accent-strong": strong,
    "--codiq-accent-soft": soft,
    "--codiq-accent-on-soft": until(accent, -0.01, (hex) => contrastOf(hex, soft) >= READS),
    "--codiq-accent-tint": shadeOf(accent, () => 0.86, 0.07),
    "--codiq-phone-head": accent,
    "--codiq-accent-fill": accent,
    "--codiq-accent-hover-fill": pressed,
    "--codiq-accent-strong-fill": strong,
    "--codiq-brand-coin": accent,
    "--codiq-brand-deep": strong,
  };
}

function accentByNight(accent: string): Variables {
  const soft = shadeOf(accent, () => 0.31, 0.1);
  // Behind white words: as light as they allow, so that a deep colour still shows on a dark card.
  const fill = until(
    shadeOf(accent, (l) => Math.max(l, 0.6)),
    -0.01,
    accentReads
  );
  const words = until(
    shadeOf(accent, () => 0.8, 0.12),
    0.01,
    (hex) => contrastOf(hex, soft) >= READS && contrastOf(hex, NIGHT_CARD) >= READS
  );
  return {
    "--codiq-accent": words,
    "--codiq-accent-hover": shadeOf(words, (l) => Math.min(1, l + 0.07)),
    "--codiq-accent-strong": "#ffffff",
    "--codiq-accent-soft": soft,
    "--codiq-accent-on-soft": words,
    "--codiq-accent-tint": shadeOf(accent, () => 0.4, 0.1),
    "--codiq-phone-head": shadeOf(fill, (l) => l - 0.08),
    "--codiq-accent-fill": fill,
    "--codiq-accent-hover-fill": shadeOf(fill, (l) => l - 0.06),
    "--codiq-accent-strong-fill": soft,
    "--codiq-brand-coin": accent,
    "--codiq-brand-deep": shadeOf(accent, () => 0.24, 0.08),
  };
}

/** index.css's own two families, for a preview drawn over a page that already wears another. */
const PULSE = {
  "--font-sans": '"Vazirmatn", sans-serif',
  "--font-display": '"Beiruti", sans-serif',
};

function fontVariables(font: IdentityFont): Variables {
  if (font === "pulse") return PULSE;
  const family = `${FONT_FAMILIES[font].family}, sans-serif`;
  return { "--font-sans": family, "--font-display": family };
}

/**
 * The variables a look sets above index.css. A choice left at the default sets none, unless the
 * caller wants them `all`: the preview, which stands on a page wearing the published look.
 */
export function identityVariables(
  look: IdentityLook,
  time: "day" | "night",
  all = false
): Variables {
  const set = (field: keyof IdentityLook) => all || look[field] !== DEFAULT_LOOK[field];
  const accent = time === "day" ? accentByDay : accentByNight;
  return {
    ...(set("accent") ? accent(look.accent) : {}),
    ...(set("live") ? { "--codiq-vivid": look.live, "--codiq-on-vivid": ON_LIVE } : {}),
    ...(set("font") ? fontVariables(look.font) : {}),
    ...(set("buttons") ? { "--codiq-button-radius": BUTTON_SHAPES[look.buttons] } : {}),
  };
}

/** The page's <style>: never on a store's page, which carries `store-colours`. "" by default. */
export function identityStylesheet(look: IdentityLook) {
  const block = (night: string, time: "day" | "night") => {
    const lines = Object.entries(identityVariables(look, time));
    const body = lines.map(([name, value]) => `${name}:${value}`).join(";");
    return body && `html:root:not(.store-colours)${night}{${body}}`;
  };
  return block(":not(.dark)", "day") + block(".dark", "night");
}

export const isHexColour = (value: string) => HEX_COLOUR.test(value);
