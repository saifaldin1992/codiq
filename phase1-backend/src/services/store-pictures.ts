/**
 * The public addresses of a store's own pictures. Each changes with its picture, so what it
 * answers may be kept for good; an address drawn on the store's colour carries the colour too.
 */
type Key = string | null;

/** The stored name without its folder and ending. */
const versionOf = (objectKey: string) =>
  encodeURIComponent(objectKey.split("/").pop()?.split(".")[0] ?? "0");
const of = (slug: string) => `/api/store/${encodeURIComponent(slug)}`;

export const storeLogoPath = (slug: string, objectKey: Key) =>
  objectKey ? `${of(slug)}/logo?v=${versionOf(objectKey)}` : null;

export const storeCoverPath = (slug: string, objectKey: Key) =>
  objectKey ? `${of(slug)}/cover?v=${versionOf(objectKey)}` : null;

export const storeCategoryPicturePath = (slug: string, categoryId: string, objectKey: Key) =>
  objectKey ? `${of(slug)}/categories/${categoryId}/picture?v=${versionOf(objectKey)}` : null;

type Look = { slug: string; logoObjectKey: Key; themeAccent: Key };
const onColour = (look: Look, objectKey: string) =>
  `v=${versionOf(objectKey)}${(look.themeAccent ?? "").replace("#", "-")}`;

/** The logo on the store's colour, as a shared link and a mail show it; null without a logo. */
export const storeSharePath = (look: Look) =>
  look.logoObjectKey
    ? `${of(look.slug)}/logo/share.jpg?${onColour(look, look.logoObjectKey)}`
    : null;

/** The phone's icon: the merchant's own, or the logo on the store's colour; null with neither. */
export function storeAppIconPath(look: Look & { appIconObjectKey: Key }) {
  const key = look.appIconObjectKey ?? look.logoObjectKey;
  return key ? `${of(look.slug)}/icon.png?${onColour(look, key)}` : null;
}
