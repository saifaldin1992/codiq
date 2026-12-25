import { createRoot } from "react-dom/client";
import type { StoreFont } from "@shared/storefront/theme";
import App from "./App";
import "./fonts";
import "./index.css";
import { showDatesInBaghdad } from "./lib/baghdad-time";
import { startWebVitals } from "./lib/web-vitals";

// Every date the app shows is Baghdad's, whatever the browser's zone (review batch 10).
showDatesInBaghdad();

createRoot(document.getElementById("root")!).render(<App />);

// ق-508: the server names the font the owner published; its faces come only then.
const codiqFont = document.querySelector<HTMLMetaElement>('meta[name="codiq-font"]')?.content;
if (codiqFont)
  void import("./lib/store-theme").then((theme) => theme.loadStoreFont(codiqFont as StoreFont));

// ق-327: anonymous speed numbers from real visitors, after the first paint.
if (document.readyState === "complete") startWebVitals();
else window.addEventListener("load", startWebVitals, { once: true });

// Analytics, injected ONLY when configured. The old static tag in index.html
// shipped the literal «%VITE_ANALYTICS_ENDPOINT%» whenever the variable was
// unset — which was always — so EVERY page load, production included, fired a
// guaranteed 400 plus a strict-MIME refusal in the console. An unset variable
// now means no request at all; the till's console tripwire is what caught it.
const analyticsEndpoint = import.meta.env.VITE_ANALYTICS_ENDPOINT as string | undefined;
const analyticsWebsiteId = import.meta.env.VITE_ANALYTICS_WEBSITE_ID as string | undefined;
if (analyticsEndpoint && analyticsWebsiteId) {
  const script = document.createElement("script");
  script.defer = true;
  script.src = `${analyticsEndpoint}/umami`;
  script.dataset.websiteId = analyticsWebsiteId;
  document.head.appendChild(script);
}
