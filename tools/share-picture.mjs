/**
 * ق-485, ق-504, ق-566: draws the pictures that go where an SVG cannot, from the official logos:
 *   client/public/codiq-share.png      a shared Codiq link (1200×630): the logo on the brand's
 *                                      blue, and one line under it;
 *   client/public/codiq-mail-logo.png  the logo at the top of a mail, at twice its 32 pixels;
 *   client/public/codiq-app-icon.png   Codiq on a phone's home screen (512×512), edge to edge: the
 *                                      phone cuts the corners itself.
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
const icon = `<!doctype html><style>body{margin:0;background:#1450ff}img{width:512px;display:block}
</style><body><img src="${svg("codiq-icon.svg")}">`;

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
await draw(icon, "codiq-app-icon.png", { selector: "img", deviceScaleFactor: 1 });
await browser.close();
console.log("share-picture: written");
