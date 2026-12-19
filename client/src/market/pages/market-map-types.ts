/** Shapes this screen reads from the server, kept beside it so the screen file stays readable. */
import type { MarketStoreCard } from "../market-types";

type RouteStore = MarketStoreCard & { alongKm: number };
export type RouteResult = {
  routeKm: number;
  corridorKm: number;
  stores: RouteStore[];
  truncated: boolean;
};
