/**
 * ق-511 — a store's domain and its plan. `stores.custom_domain` is the name the store answers on
 * and every link is written with; `store_domains` is the merchant's own setting. While his plan
 * does not open domains the first is empty and the second stays, so the links go back to the
 * store's address on Codiq, no other store can take the name, and the plan's return puts it back.
 */
import { dbForPlatformDesk } from "../db/tenant-router.js";
import { featureStopped } from "./entitlement/switches.js";
import { forgetAddress } from "./store-host.service.js";

/** One merchant's stores after his plan changed, or — the worker's tick — every store due. */
export async function settleStoreDomains(merchantId?: string, now = new Date()) {
  const db = dbForPlatformDesk();
  const rows = await db.$queryRaw<
    Array<{ storeId: string; merchantId: string; hostname: string; live: boolean }>
  >`
    SELECT d.store_id AS "storeId", st.merchant_id AS "merchantId", d.hostname,
           st.custom_domain IS NOT NULL AS live
      FROM store_domains d
      JOIN stores st ON st.id = d.store_id
      LEFT JOIN merchant_subscriptions s ON s.merchant_id = st.merchant_id AND s.status = 'active'
     WHERE d.status = 'active'
       AND (st.custom_domain IS NULL
            OR (st.custom_domain = d.hostname AND s.features_stopping ? 'custom_domain'))
       AND (${merchantId ?? null}::uuid IS NULL OR st.merchant_id = ${merchantId ?? null}::uuid)`;
  let [paused, resumed] = [0, 0];
  for (const { storeId, hostname, live, ...row } of rows) {
    const stopped = await featureStopped({ id: row.merchantId }, "custom_domain", { now });
    if (stopped !== live) continue;
    const { count } = await db.store.updateMany({
      where: { id: storeId, customDomain: live ? hostname : null },
      data: { customDomain: live ? null : hostname },
    });
    forgetAddress(hostname);
    if (live) paused += count;
    else resumed += count;
  }
  return { paused, resumed };
}
