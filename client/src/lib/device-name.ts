/**
 * ق-487 — a signed-in device as a person says it: «كروم على أندرويد». Only what the browser
 * itself states is named; an iPad that calls itself a Mac reads «ماك أو آيباد», and a browser
 * that names no system reads «جهاز غير معروف».
 */
import { t } from "@/i18n";

const SYSTEMS = [
  [/iPhone|iPod/, "device.system.iphone"],
  [/iPad/, "device.system.ipad"],
  [/Android/, "device.system.android"],
  [/Windows/, "device.system.windows"],
  [/Macintosh/, "device.system.mac"],
  [/Linux|X11/, "device.system.linux"],
] as const;

/** Chromium's children first: each of them also says «Chrome», and Chrome says «Safari». */
const BROWSERS = [
  [/Edg(e|A|iOS)?\//, "device.browser.edge"],
  [/OPR\/|Opera/, "device.browser.opera"],
  [/SamsungBrowser\//, "device.browser.samsung"],
  [/Firefox\/|FxiOS\//, "device.browser.firefox"],
  [/Chrome\/|CriOS\//, "device.browser.chrome"],
  [/Safari\//, "device.browser.safari"],
] as const;

export function deviceName(agent: string | null): string {
  const system = SYSTEMS.find(([mark]) => mark.test(agent ?? ""))?.[1];
  if (!agent || !system) return t("device.unknown");
  const browser = BROWSERS.find(([mark]) => mark.test(agent))?.[1] ?? "device.browser.other";
  return t("device.name", { browser: t(browser), system: t(system) });
}
