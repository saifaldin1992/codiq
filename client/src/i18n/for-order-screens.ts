/** The orders list and an order's page, in every dashboard: their words come with their code. */
import { addWords } from "./index";
import { arOrderContact } from "./ar-order-contact";
import { arOrderList } from "./ar-order-list";
import { arOrderPage } from "./ar-order-page";

addWords(arOrderContact, arOrderList, arOrderPage);
