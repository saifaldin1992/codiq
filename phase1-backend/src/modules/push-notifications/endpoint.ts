/**
 * ق-322 — the server POSTs to whatever address a browser hands it, so the address is checked
 * first: https, and a host that belongs to a browser's push service. Anything else would turn
 * «subscribe» into «make the platform call this URL for me».
 */
const PUSH_SERVICE_HOSTS = [
  "fcm.googleapis.com", // Chrome, Edge on Android, Samsung Internet, Opera
  "updates.push.services.mozilla.com", // Firefox
  "web.push.apple.com", // Safari (macOS and iOS home-screen apps)
];
/** Hosts that end with one of these (Windows' WNS gives each region its own). */
const PUSH_SERVICE_SUFFIXES = [".notify.windows.com", ".push.apple.com"];

/** The suite's local push service — honoured outside production only. */
function testHost(environment: NodeJS.ProcessEnv) {
  if (environment.NODE_ENV === "production") return null;
  return environment.CODIQ_PUSH_TEST_HOST?.trim() || null;
}

export function isPushServiceEndpoint(endpoint: string, environment = process.env) {
  let url: URL;
  try {
    url = new URL(endpoint);
  } catch {
    return false;
  }
  if (url.protocol !== "https:" || url.username || url.password) return false;
  if (url.host === testHost(environment)) return true;
  if (url.port) return false;
  const host = url.hostname.toLowerCase();
  return (
    PUSH_SERVICE_HOSTS.includes(host) || PUSH_SERVICE_SUFFIXES.some((end) => host.endsWith(end))
  );
}
