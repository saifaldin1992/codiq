import { dashboardApi } from "@/lib/dashboard-api";
import { copyAndNotify } from "@/lib/notify";

/** Fired once the server has the share, so the first-path card can tick its step. */
export const STORE_SHARED_EVENT = "codiq:store-shared";

/** The storefront's own address on this host. */
function storeLink(storeSlug: string) {
  return `${window.location.origin}/store/${storeSlug}`;
}

/**
 * Ideas study ع-8 — the phone's share sheet where there is one, otherwise the copied link.
 * Only a share that happened is reported: a closed sheet or a refused clipboard leaves the
 * step open, because the merchant did not share anything.
 */
export async function shareStoreLink(storeSlug: string, title: string): Promise<void> {
  const url = storeLink(storeSlug);
  try {
    if (navigator.share) await navigator.share({ title, url });
    else if (!(await copyAndNotify(url))) return;
  } catch {
    return; // he closed the sheet
  }
  try {
    const slug = encodeURIComponent(storeSlug);
    await dashboardApi(`/api/merchant/stores/${slug}/onboarding/shared`, { method: "POST" });
    window.dispatchEvent(new Event(STORE_SHARED_EVENT));
  } catch {
    // The link went out all the same; only the tick on the card waits for the next share.
  }
}
