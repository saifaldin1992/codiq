/**
 * ق-504 — the one layout of the platform's own mail to a merchant: Codiq's logo, the lines, a bar
 * and a button, in the colours of the brand guide. A mail is written once, as parts; the page and
 * the plain words that go with it are made from the same parts, so no reader is told less.
 *
 * Mail programs read tables and inline styles, no stylesheet and no SVG: the logo is the brand
 * file drawn at twice its size (client/public/codiq-mail-logo.png), and a program that shows no
 * pictures shows its name.
 */
import { publicUrl } from "./messaging-compliance.service.js";

export type MailPart =
  /** `strong` is the piece of the line worth reading first. */
  | { kind: "line"; text: string; strong?: string }
  | { kind: "bar"; percent: number; full: boolean }
  | { kind: "button"; label: string; path: string }
  | { kind: "foot"; text: string };

const LOGO = { path: "/codiq-mail-logo.png", height: 32 };
const INK = "#0B1338";
export const QUIET = "#626B8F";
export const FONT = "Vazirmatn,Tahoma,Arial,sans-serif";
const ESCAPED: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

export const safe = (text: string) => text.replace(/[&<>"]/g, (mark) => ESCAPED[mark]);

export const line = (html: string, style = `font-size:16px;color:${INK}`) =>
  `<p style="margin:0 0 16px;line-height:1.8;${style}">${html}</p>`;

function bar(percent: number, full: boolean) {
  const filled = Math.min(100, Math.max(2, percent));
  const cell = (width: number, colour: string) =>
    `<td width="${width}%" style="height:10px;background:${colour};border-radius:99px"></td>`;
  return (
    `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
    `style="margin:0 0 16px;background:#DDE2F2;border-radius:99px"><tr>` +
    cell(filled, full ? "#C8322B" : "#E08A00") +
    (filled < 100 ? `<td width="${100 - filled}%"></td>` : "") +
    `</tr></table>`
  );
}

/** ق-509: a store's mail draws it in the store's colour. */
export function mailButton(label: string, url: string, colour = "#1450FF") {
  return (
    `<a href="${safe(url)}" style="display:block;margin:0 0 16px;padding:14px 20px;` +
    `border-radius:12px;background:${colour};color:#FFFFFF;font-weight:700;font-size:16px;` +
    `text-align:center;text-decoration:none">${safe(label)}</a>`
  );
}

function partHtml(part: MailPart): string {
  if (part.kind === "bar") return bar(part.percent, part.full);
  if (part.kind === "button") {
    const url = publicUrl(part.path);
    return url ? mailButton(part.label, url) : "";
  }
  if (part.kind === "foot") return line(safe(part.text), `font-size:13px;color:${QUIET}`);
  const strong = part.strong ? safe(part.strong) : "";
  return line(safe(part.text).replace(strong, () => (strong ? `<b>${strong}</b>` : "")));
}

function partText(part: MailPart): string | null {
  if (part.kind === "bar") return null;
  if (part.kind !== "button") return part.text;
  const url = publicUrl(part.path);
  return url && `${part.label}: ${url}`;
}

/** The page around a mail: the card in the middle, on a quiet ground. */
export const mailPage = (card: string) =>
  `<!doctype html><html lang="ar" dir="rtl"><head><meta charset="utf-8">` +
  `<meta name="viewport" content="width=device-width"><meta name="color-scheme" ` +
  `content="light"></head><body style="margin:0;background:#F0F2FA">` +
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
  `style="background:#F0F2FA"><tr><td align="center" style="padding:24px 12px">` +
  `<table role="presentation" width="100%" cellpadding="0" cellspacing="0" ` +
  `style="max-width:520px;background:#FFFFFF;border-radius:18px">${card}</table>` +
  `</td></tr></table></body></html>`;

/** The mail's two bodies. A link needs the platform's public address; without it, its part goes. */
export function mailLayout(parts: MailPart[]): { body: string; html: string } {
  const logo = publicUrl(LOGO.path);
  const head = logo
    ? `<img src="${safe(logo)}" height="${LOGO.height}" alt="كودك" ` +
      `style="display:block;margin:0 0 20px;border:0;height:${LOGO.height}px">`
    : line("<b>كودك</b>");
  return {
    body: parts
      .map(partText)
      .filter((text) => text)
      .join("\n\n"),
    html: mailPage(
      `<tr><td dir="rtl" align="right" style="padding:28px 24px 12px;font-family:${FONT}">` +
        head +
        parts.map(partHtml).join("") +
        `</td></tr>`
    ),
  };
}
