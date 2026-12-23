/** What every dashboard uses: the merchant’s, the staff’s, the owner’s and the platform team’s. */
import { addWords } from "./index";
import { arDashboard } from "./ar-dashboard";
import { arCatalogList } from "./ar-catalog-list";
import { arDigital } from "./ar-digital";
import { arEmpty } from "./ar-empty";
import { arFieldNames } from "./ar-field-names";
import { arInvoice } from "./ar-invoice";
import { arList } from "./ar-list";
import { arManualForms } from "./ar-manual-forms";
import { arManualOrder } from "./ar-manual-order";
import { arOrderPage } from "./ar-order-page";
import { arOrders } from "./ar-orders";
import { arPlanGate } from "./ar-plan-gate";
import { arPrescription } from "./ar-prescription";
import { arReliability } from "./ar-reliability";
import { arSecretOnce } from "./ar-secret-once";
import { arShell } from "./ar-shell";

addWords(
  arDashboard,
  arCatalogList,
  arDigital,
  arEmpty,
  arFieldNames,
  arInvoice,
  arList,
  arManualForms,
  arManualOrder,
  arOrderPage,
  arOrders,
  arPlanGate,
  arPrescription,
  arReliability,
  arSecretOnce,
  arShell
);
