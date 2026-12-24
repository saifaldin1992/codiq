/**
 * MD-4 — the drawing of a ready-to-post product image: the photo, the product's name, its price,
 * the store's name and the link. 1080×1350 is the 4:5 that Instagram and WhatsApp status both
 * accept without cutting it. ق-494: each line has its own place from the foot up, and the photo
 * takes what is left above them, so nothing stands on anything else however long the name is.
 */
import { fetchFile } from "@/lib/net";

export const WIDTH = 1080;
export const HEIGHT = 1350;
const FONT = '"Vazirmatn", "Noto Sans Arabic", system-ui, sans-serif';
const FONT_BIG = `"Beiruti", ${FONT}`;
const FACES = {
  name: `700 62px ${FONT}`,
  price: `800 92px ${FONT_BIG}`,
  store: `600 38px ${FONT}`,
  link: `600 30px ${FONT}`,
};
const SIDE = 80;
const ROOM = WIDTH - SIDE * 2;
const TOP = 64;
/** The baselines, from the foot of the image up. */
const LINK_AT = HEIGHT - 64;
const STORE_AT = LINK_AT - 56;
const PRICE_AT = STORE_AT - 84;
const NAME_AT = PRICE_AT - 120;
const NAME_STEP = 92;
/** From a name's baseline to the foot of the photo above it. */
const NAME_HEIGHT = 92;
const CORNER = 48;

/** The brand's fixed colours (index.css, never redefined per theme): a canvas takes no class. */
const brand = (name: "deep" | "coin" | "well" | "ink") =>
  getComputedStyle(document.documentElement).getPropertyValue(`--codiq-brand-${name}`).trim();

type Card = { name: string; price: string; store: string; link: string; imageUrl?: string | null };
type Box = { x: number; y: number; size: number };

/**
 * Wraps right-to-left text by measuring words: `ctx.direction = "rtl"` shapes each line; the
 * breaking is ours, because a canvas has no line box.
 */
function wrap(ctx: CanvasRenderingContext2D, text: string, maxLines: number): string[] {
  const words = text.split(/\s+/).filter(Boolean);
  const lines: string[] = [];
  let line = "";
  for (const word of words) {
    const candidate = line ? `${line} ${word}` : word;
    if (ctx.measureText(candidate).width <= ROOM || !line) line = candidate;
    else {
      lines.push(line);
      line = word;
    }
    if (lines.length === maxLines) break;
  }
  if (lines.length < maxLines && line) lines.push(line);
  // A name that does not fit says so with an ellipsis rather than being cut
  // mid-word, which reads as a broken card rather than a long name.
  if (lines.length === maxLines) {
    const consumed = lines.join(" ").split(/\s+/).length;
    if (consumed < words.length) lines[maxLines - 1] = `${lines[maxLines - 1]}…`;
  }
  return lines;
}

function paintGround(ctx: CanvasRenderingContext2D) {
  ctx.clearRect(0, 0, WIDTH, HEIGHT);
  const ground = ctx.createLinearGradient(0, 0, 0, HEIGHT);
  ground.addColorStop(0, brand("deep"));
  ground.addColorStop(1, brand("coin"));
  ctx.fillStyle = ground;
  ctx.fillRect(0, 0, WIDTH, HEIGHT);
}

/**
 * The photo, or null. A missing photo must not lose the whole post, so every way it can fail ends
 * here: a refused or rejected fetch (offline, an image of another origin) and a file that is not
 * a picture all leave the card with a blank photo box.
 */
async function photoOf(url: string | null | undefined): Promise<ImageBitmap | null> {
  if (!url) return null;
  try {
    const file = await fetchFile(url, { background: true });
    return file ? await createImageBitmap(file) : null;
  } catch {
    return null;
  }
}

/** The photo, filling its rounded square. */
function paintPhoto(ctx: CanvasRenderingContext2D, photo: ImageBitmap | null, box: Box) {
  ctx.save();
  ctx.beginPath();
  const [left, top, right, bottom] = [box.x, box.y, box.x + box.size, box.y + box.size];
  ctx.moveTo(left + CORNER, top);
  ctx.arcTo(right, top, right, bottom, CORNER);
  ctx.arcTo(right, bottom, left, bottom, CORNER);
  ctx.arcTo(left, bottom, left, top, CORNER);
  ctx.arcTo(left, top, right, top, CORNER);
  ctx.closePath();
  ctx.clip();
  ctx.fillStyle = brand("well");
  ctx.fillRect(box.x, box.y, box.size, box.size);
  if (photo) {
    const scale = Math.max(box.size / photo.width, box.size / photo.height);
    const [width, height] = [photo.width * scale, photo.height * scale];
    const [x, y] = [box.x + (box.size - width) / 2, box.y + (box.size - height) / 2];
    ctx.drawImage(photo, x, y, width, height);
    photo.close();
  }
  ctx.restore();
}

/** The lines under the photo; answers where the photo may stand. */
function paintWords(ctx: CanvasRenderingContext2D, card: Card): Box {
  const right = WIDTH - SIDE;
  ctx.fillStyle = brand("ink");
  ctx.direction = "rtl";
  ctx.textAlign = "right";
  ctx.font = FACES.name;
  const names = wrap(ctx, card.name, 2);
  const firstName = NAME_AT - NAME_STEP * (names.length - 1);
  names.forEach((line, index) => ctx.fillText(line, right, firstName + NAME_STEP * index, ROOM));
  ctx.font = FACES.price;
  ctx.fillText(card.price, right, PRICE_AT, ROOM);
  ctx.globalAlpha = 0.85;
  ctx.font = FACES.store;
  ctx.fillText(card.store, right, STORE_AT, ROOM);
  ctx.direction = "ltr";
  ctx.font = FACES.link;
  ctx.fillText(card.link, right, LINK_AT, ROOM);
  ctx.globalAlpha = 1;
  const size = Math.min(ROOM, firstName - NAME_HEIGHT - TOP);
  return { x: (WIDTH - size) / 2, y: TOP, size };
}

export async function drawShareImage(ctx: CanvasRenderingContext2D, card: Card) {
  // A canvas asks for no font by itself: without this the first card comes out in a fallback
  // face. The words are named, since each font file holds only its own letters.
  const words = `${card.name}${card.price}${card.store}${card.link}`;
  await Promise.allSettled(Object.values(FACES).map((face) => document.fonts.load(face, words)));
  const photo = await photoOf(card.imageUrl);
  paintGround(ctx);
  paintPhoto(ctx, photo, paintWords(ctx, card));
}
