/**
 * ق-508 — the published look, put on the page before any script runs: a <style> in the head, the
 * font's name, the phone's bar and the tab's icon. Nothing published, nothing written. A store's
 * page takes the <style> alone: it is drawn only once the visitor walks out of the store into
 * Codiq's own pages, since its selector refuses `store-colours`.
 */
import { DEFAULT_LOOK, identityStylesheet } from "../../../../shared/platform/identity.js";
import { currentIdentity, pictureUrl, type Identity } from "./service.js";

const ICON_LINK = /<link rel="icon" type="image\/svg\+xml" href="\/codiq-icon-small\.svg" \/>/;
const THEME_COLOUR = /(<meta name="theme-color" content=")[^"]*/;

/** The icon's link: the owner's own file, or Codiq's in the published colours. */
function iconLink({ icon, version }: Identity) {
  return icon
    ? `<link rel="icon" type="${icon.contentType}" href="${pictureUrl(icon)}" />`
    : `<link rel="icon" type="image/svg+xml" href="/codiq-icon-small.svg?v=${version}" />`;
}

export async function dressShell(html: string, storePage: boolean): Promise<string> {
  // The look must never cost the visitor his page: unread, the page wears the default one.
  const identity = await currentIdentity().catch(() => null);
  if (!identity || identity.version === 0) return html;
  const css = identityStylesheet(identity);
  const head = [
    css && `<style id="codiq-identity">${css}</style>`,
    identity.font !== DEFAULT_LOOK.font && `<meta name="codiq-font" content="${identity.font}" />`,
  ].filter(Boolean);
  const dressed = head.length
    ? html.replace("</head>", () => `  ${head.join("\n    ")}\n  </head>`)
    : html;
  if (storePage) return dressed;
  return dressed
    .replace(ICON_LINK, () => iconLink(identity))
    .replace(THEME_COLOUR, (_all, open: string) => open + identity.accent);
}

/** The built files that carry Codiq's colours by value, and what each is served as. */
const ASSET_TYPES: Record<string, string> = {
  "/codiq-icon-small.svg": "image/svg+xml",
  "/market-icon.svg": "image/svg+xml",
  "/market.webmanifest": "application/manifest+json",
  "/merchant.webmanifest": "application/manifest+json",
};
export const IDENTITY_ASSETS = Object.keys(ASSET_TYPES);
const BUILT_ACCENT = /#1450ff/gi;
const BUILT_LIVE = /#3df08f/gi;

/** One of those files in the published colours; null when the built one is already right. */
export async function identityAsset(asked: string, built: (name: string) => Promise<string>) {
  const type = ASSET_TYPES[asked];
  const identity = type ? await currentIdentity().catch(() => null) : null;
  if (!identity || identity.version === 0) return null;
  const { accent, live, version, icon } = identity;
  let body = (await built(asked)).replace(BUILT_ACCENT, accent);
  if (live !== DEFAULT_LOOK.live) body = body.replace(BUILT_LIVE, live);
  if (asked.endsWith(".webmanifest")) {
    const manifest = JSON.parse(body) as { icons: { src: string; type: string }[] };
    // The published colours are drawn into the SVG; a PNG would keep the built ones.
    const drawn = manifest.icons.filter((one) => one.type === "image/svg+xml");
    manifest.icons = drawn.map((one) => ({
      ...one,
      ...(icon
        ? { src: pictureUrl(icon), type: icon.contentType }
        : { src: `${one.src}?v=${version}` }),
    }));
    body = JSON.stringify(manifest);
  }
  return { type, body };
}
