/** The shopper’s orders in a store: the list, one order and «أين طلبي؟». */
import { addWords } from "./index";
import { arCancelOrder } from "./ar-cancel-order";
import { arDigital } from "./ar-digital";
import { arInvoice } from "./ar-invoice";
import { arOrders } from "./ar-orders";
import { arPrescription } from "./ar-prescription";
import { arReturns } from "./ar-returns";

addWords(arCancelOrder, arDigital, arInvoice, arOrders, arPrescription, arReturns);
