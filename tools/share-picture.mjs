/**
 * ق-485, ق-504: draws the pictures that go where an SVG cannot, from the official logo files:
 *   client/public/codiq-share.png      a shared Codiq link (1200×630): the logo on the brand's
 *                                      blue, and one line under it;
 *   client/public/codiq-mail-logo.png  the logo at the top of a mail, at twice its 32 pixels.
 * Run after a logo or the line changes: node tools/share-picture.mjs
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const uri = (file, type) =>
  `data:${type};base64,${readFileSync(path.join(root, file)).toString("base64")}`;
const svg = (file) => uri(`docs/brand/${file}`, "image/svg+xml");
const font = uri(
  "node_modules/@fontsource/beiruti/files/beiruti-arabic-800-normal.woff2",
  "font/woff2"
);
const LINE = "منصّة المتاجر الإلكترونيّة في العراق";
const share = `<!doctype html><html lang="ar" dir="rtl"><style>
@font-face{font-family:Beiruti;font-weight:800;src:url(${font})}
body{margin:0;width:1200px;height:630px;display:grid;place-content:center;justify-items:center;
gap:56px;background:#1450ff;color:#fff;font:800 58px/1.3 Beiruti}
img{height:190px}</style><body><img src="${svg("codiq-logo-arabic-on-dark.svg")}">
<p style="margin:0">${LINE}</p>`;
const mail = `<!doctype html><style>body{margin:0;background:#fff}img{height:32px;display:block}
</style><body><img src="${svg("codiq-logo-arabic-small.svg")}">`;

const executablePath = process.env.CODIQ_CHROMIUM_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
/** What `selector` shows of `page`, saved under client/public. */
async function draw(page, file, { selector, deviceScaleFactor }) {
  const viewport = { width: 1200, height: 630 };
  const tab = await browser.newPage({ viewport, deviceScaleFactor });
  await tab.setContent(page);
  await tab.evaluate(() => document.fonts.ready);
  await tab.locator(selector).screenshot({ path: path.join(root, "client/public", file) });
}
await draw(share, "codiq-share.png", { selector: "html", deviceScaleFactor: 1 });
await draw(mail, "codiq-mail-logo.png", { selector: "img", deviceScaleFactor: 2 });
await browser.close();
console.log("share-picture: written");
