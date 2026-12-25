/**
 * ق-509 — a store's logo on the store's colour: the icon on a phone's home screen, the picture of
 * a shared link, the head of a mail. The logo sits on a white tile, so a dark one can be seen on a
 * dark colour. Made when it is asked for, and the last few are kept.
 */
import { withSharp } from "./image-engine.js";

const KEPT = 40;
const made = new Map<string, Buffer>();
type Drawing = { side: number; format: "png" | "jpeg" };

async function kept(key: string, draw: () => Promise<Buffer>) {
  const ready = made.get(key);
  if (ready) return ready;
  const picture = await draw();
  made.set(key, picture);
  if (made.size > KEPT) made.delete(made.keys().next().value!);
  return picture;
}

type Logo = { objectKey: string; read: () => Promise<Buffer> };

export function logoOnColour({ objectKey, read }: Logo, colour: string, to: Drawing) {
  const { side, format } = to;
  return kept(`${objectKey} ${colour} ${side} ${format}`, async () => {
    const source = await read();
    const [tile, inner] = [Math.round(side * 0.7), Math.round(side * 0.58)];
    const white = Buffer.from(
      `<svg xmlns="http://www.w3.org/2000/svg" width="${tile}" height="${tile}">` +
        `<rect width="${tile}" height="${tile}" rx="${Math.round(tile * 0.2)}" fill="#ffffff"/></svg>`
    );
    return withSharp(async (sharp) => {
      const logo = await sharp(source)
        .rotate()
        .resize({ width: inner, height: inner, fit: "contain", background: "#ffffff" })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer();
      const ground = Buffer.from(
        `<svg xmlns="http://www.w3.org/2000/svg" width="${side}" height="${side}">` +
          `<rect width="${side}" height="${side}" fill="${colour}"/></svg>`
      );
      const drawn = sharp(ground)
        .composite([{ input: white }, { input: logo }])
        .flatten({ background: colour });
      return format === "png"
        ? drawn.png().toBuffer()
        : drawn.jpeg({ quality: 80, mozjpeg: true }).toBuffer();
    });
  });
}

/** A picture the merchant drew as an icon: square, as a phone wants it. */
export function squareIcon({ objectKey, read }: Logo, side: number) {
  return kept(`${objectKey} ${side}`, async () => {
    const source = await read();
    return withSharp((sharp) =>
      sharp(source)
        .rotate()
        .resize({ width: side, height: side, fit: "contain", background: "#ffffff" })
        .flatten({ background: "#ffffff" })
        .png()
        .toBuffer()
    );
  });
}
