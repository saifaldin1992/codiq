/**
 * ق-544 — the least amount sold in instalments: the owner's number, from his settings. A lender's
 * own minimum holds beside it, whichever is higher.
 */
import { resolveSetting } from "../../../services/config.service.js";

export async function instalmentMinimum(): Promise<number> {
  return Number((await resolveSetting("instalments.minimum_iqd", {})).value);
}
