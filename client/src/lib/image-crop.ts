/**
 * Ideas study ك-8 — a square crop chosen before upload. The picture fills a square window
 * (`view` px) at `zoom` ≥ 1 over «cover», and the merchant drags it; `offset` is the picture's
 * top-left corner inside the window. These helpers keep it covering the window and turn what
 * shows into a square of the original pixels.
 */
export type Size = { w: number; h: number };
export type Offset = { x: number; y: number };

/** Displayed pixels per original pixel. */
export const cropScale = (natural: Size, view: number, zoom: number) =>
  (view / Math.min(natural.w, natural.h)) * zoom;

/** The picture never leaves an empty edge inside the window. */
export function clampOffset(natural: Size, view: number, zoom: number, offset: Offset): Offset {
  const scale = cropScale(natural, view, zoom);
  const clamp = (value: number, size: number) => Math.min(0, Math.max(view - size * scale, value));
  return { x: clamp(offset.x, natural.w), y: clamp(offset.y, natural.h) };
}

export const centredOffset = (natural: Size, view: number, zoom: number): Offset => {
  const scale = cropScale(natural, view, zoom);
  return { x: (view - natural.w * scale) / 2, y: (view - natural.h * scale) / 2 };
};

/** The square of original pixels the window shows. */
export function cropSource(natural: Size, view: number, zoom: number, offset: Offset) {
  const scale = cropScale(natural, view, zoom);
  return { x: -offset.x / scale, y: -offset.y / scale, size: view / scale };
}

/** The server makes its own 1600/800/200 copies, so more than this is bytes for nothing. */
const MAX_OUTPUT = 2000;

/** Draws the chosen square and returns it as a file of the same type and name. */
export async function cropToFile(
  file: File,
  image: HTMLImageElement,
  source: { x: number; y: number; size: number }
): Promise<File> {
  const side = Math.round(Math.min(source.size, MAX_OUTPUT));
  const canvas = document.createElement("canvas");
  canvas.width = side;
  canvas.height = side;
  const context = canvas.getContext("2d");
  if (!context) return file;
  context.drawImage(image, source.x, source.y, source.size, source.size, 0, 0, side, side);
  const blob = await new Promise<Blob | null>((done) => canvas.toBlob(done, file.type, 0.92));
  return blob ? new File([blob], file.name, { type: blob.type || file.type }) : file;
}
