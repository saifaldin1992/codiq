/** The order form on the product page, whose code comes when a guest opens one (ق-465). */
import { addWords } from "./index";
import { arCheckout } from "./ar-checkout";
import { arDeliveryAreas } from "./ar-delivery-areas";
import { arOrderForm } from "./ar-order-form";
import { arOrderReview } from "./ar-order-review";
import { arOrderTerms } from "./ar-order-terms";

addWords(arCheckout, arDeliveryAreas, arOrderForm, arOrderReview, arOrderTerms);
