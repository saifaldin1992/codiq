/** The reasons and tags an order's cancel, rating and return offer: read once, for every order. */
import { accountCall } from "../market-shopper";
import type { AfterSalesOptions } from "./order-after-sales-types";

let optionsRequest: Promise<AfterSalesOptions> | null = null;
export function loadAfterSalesOptions() {
  optionsRequest ??= accountCall<AfterSalesOptions>("/api/market/after-sales/options").catch(
    (error) => {
      optionsRequest = null;
      throw error;
    }
  );
  return optionsRequest;
}
