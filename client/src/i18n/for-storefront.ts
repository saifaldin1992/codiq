/** A store’s own shop: the pages a shopper lands on. The others bring their own words. */
import { addWords } from "./index";
import { arBrands } from "./ar-brands";
import { arCampaign } from "./ar-campaign";
import { arLanding } from "./ar-landing";
import { arSale } from "./ar-sale";
import { arStoreHelp } from "./ar-store-help";
import { arStorefront } from "./ar-storefront";
import { arTrust } from "./ar-trust";
import { arVariants } from "./ar-variants";

addWords(arBrands, arCampaign, arLanding, arSale, arStoreHelp, arStorefront, arTrust, arVariants);
