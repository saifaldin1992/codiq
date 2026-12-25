/**
 * ق-509 — a store's mail to its customer wears the store's look: its logo and name on its colour,
 * the message, and the link as a button. The words are the ones the plain mail says; the page is
 * drawn from them, so every mail a store sends has it without being written twice.
 */
import { dbForStore } from "../db/tenant-router.js";
import { logger } from "../logging/logger.js";
import { storeSharePath } from "../services/store-pictures.js";
import { drawnAccent } from "../services/storefront-theme.js";
import { FONT, line, mailButton, mailPage, QUIET, safe } from "./mail-layout.js";
import { publicUrl } from "./messaging-compliance.service.js";

interface MailStore {
  slug: string;
  name: string;
  logoObjectKey: string | null;
  themeAccent: string | null;
}

/** «some words: https://…» — the words name the button. Longer ones stay a line above it. */
const LINK_LINE = /^(.*?):?\s*(https?:\/\/\S+)$/;
const LONGEST_LABEL = 40;
/** Below this line a mail says how to stop it, and says it quietly. */
const RULE = "———";

function lineHtml(text: string, colour: string, quiet: boolean) {
  const [, words, url] = LINK_LINE.exec(text) ?? [];
  if (!url) return line(safe(text), quiet ? `font-size:13px;color:${QUIET}` : undefined);
  if (quiet)
    return line(
      `<a href="${safe(url)}" style="color:${QUIET}">${safe(words)}</a>`,
      "font-size:13px"
    );
  if (!words) return mailButton("افتح الرابط", url, colour);
  if (words.length <= LONGEST_LABEL) return mailButton(words, url, colour);
  return line(safe(words)) + mailButton("افتح الرابط", url, colour);
}

function head(store: MailStore, colour: string) {
  const picture = storeSharePath(store);
  const logo = picture && publicUrl(picture);
  const image = logo
    ? `<td width="56" style="padding:14px 20px 14px 0"><img src="${safe(logo)}" width="56" ` +
      `height="56" alt="" style="display:block;border:0;border-radius:12px"></td>`
    : "";
  return (
    `<tr><td style="background:${colour};border-radius:18px 18px 0 0">` +
    `<table role="presentation" cellpadding="0" cellspacing="0" dir="rtl"><tr>${image}` +
    `<td style="padding:22px 14px;font-family:${FONT};font-size:18px;font-weight:700;` +
    `color:#FFFFFF">${safe(store.name)}</td></tr></table></td></tr>`
  );
}

function storeMailHtml(store: MailStore, body: string): string {
  const colour = drawnAccent(store.themeAccent);
  const [message, ...rest] = body.split(RULE);
  const lines = (text: string, quiet: boolean) =>
    text
      .split("\n")
      .filter((row) => row.trim())
      .map((row) => lineHtml(row.trim(), colour, quiet))
      .join("");
  return mailPage(
    head(store, colour) +
      `<tr><td dir="rtl" align="right" style="padding:24px 24px 12px;font-family:${FONT}">` +
      `${lines(message, false)}${lines(rest.join(RULE), true)}</td></tr>`
  );
}

/** The page of a customer's mail. A look that cannot be read never holds the message back. */
export async function customerMailHtml(
  row: { id: string; recipientKind: string; storeId: string | null },
  body: string
): Promise<string | undefined> {
  if (row.recipientKind !== "customer" || !row.storeId) return undefined;
  try {
    const db = await dbForStore(row.storeId);
    const store = await db.store.findUnique({
      where: { id: row.storeId },
      select: { slug: true, name: true, logoObjectKey: true, themeAccent: true },
    });
    return store ? storeMailHtml(store, body) : undefined;
  } catch (error) {
    logger.warn("outbox.store_look_unread", { id: row.id, err: error });
    return undefined;
  }
}
