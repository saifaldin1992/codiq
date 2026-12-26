/** Buying in a store: a bundle’s page, the cart and the checkout. */
import { addWords } from "./index";
import { arBundles } from "./ar-bundles";
import { arCheckout } from "./ar-checkout";
import { arDeliveryAreas } from "./ar-delivery-areas";
import { arDigital } from "./ar-digital";
import { arFreeDelivery } from "./ar-free-delivery";
import { arOrderReview } from "./ar-order-review";
import { arOrderTerms } from "./ar-order-terms";
import { arPickup } from "./ar-pickup";

addWords(arBundles, arCheckout, arDeliveryAreas, arDigital);
addWords(arFreeDelivery, arOrderReview, arOrderTerms, arPickup);
