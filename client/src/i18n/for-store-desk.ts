/** A store's orders, customers and goods: these words come with the screens that need them. */
import { addWords } from "./index";
import "./for-dashboard";
import { arCatalogList } from "./ar-catalog-list";
import { arDigital } from "./ar-digital";
import { arInvoice } from "./ar-invoice";
import { arManualOrder } from "./ar-manual-order";
import { arPickupMerchant } from "./ar-pickup-merchant";
import { arPrescription } from "./ar-prescription";
import { arReliability } from "./ar-reliability";

addWords(
  arCatalogList,
  arDigital,
  arInvoice,
  arManualOrder,
  arPickupMerchant,
  arPrescription,
  arReliability
);
