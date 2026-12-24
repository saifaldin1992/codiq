/**
 * ق-485: draws `client/public/codiq-share.png`, the picture of a shared Codiq link (1200×630):
 * the official logo on the brand's blue, and one line under it. Run after either changes.
 * Run: node tools/share-picture.mjs
 */
import { readFileSync } from "node:fs";
import path from "node:path";
import { chromium } from "playwright";

const root = path.resolve(import.meta.dirname, "..");
const uri = (file, type) =>
  `data:${type};base64,${readFileSync(path.join(root, file)).toString("base64")}`;
const logo = uri("docs/brand/codiq-logo-arabic-on-dark.svg", "image/svg+xml");
const font = uri(
  "node_modules/@fontsource/beiruti/files/beiruti-arabic-800-normal.woff2",
  "font/woff2"
);
const LINE = "منصّة المتاجر الإلكترونيّة في العراق";
const page = `<!doctype html><html lang="ar" dir="rtl"><style>
@font-face{font-family:Beiruti;font-weight:800;src:url(${font})}
body{margin:0;width:1200px;height:630px;display:grid;place-content:center;justify-items:center;
gap:56px;background:#1450ff;color:#fff;font:800 58px/1.3 Beiruti}
img{height:190px}</style><body><img src="${logo}"><p style="margin:0">${LINE}</p>`;

const executablePath = process.env.CODIQ_CHROMIUM_PATH;
const browser = await chromium.launch(executablePath ? { executablePath } : {});
const tab = await browser.newPage({ viewport: { width: 1200, height: 630 } });
await tab.setContent(page);
await tab.evaluate(() => document.fonts.ready);
await tab.screenshot({ path: path.join(root, "client/public/codiq-share.png") });
await browser.close();
console.log("share-picture: written");
