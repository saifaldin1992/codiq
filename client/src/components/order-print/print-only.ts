/**
 * A sheet printed from a page prints alone: while it is open it marks <body>, and the print rule
 * in index.css hides everything under <body> except the element carrying `data-print-root`. The
 * sheet is rendered straight under <body> (a portal) so nothing else holds it.
 *
 * Without this the merchant's printed invoice carried the orders list and the sidebar behind it,
 * page after page (found while adding the customer's invoice, B-21).
 */
import { useEffect } from "react";

export function usePrintOnly() {
  useEffect(() => {
    document.body.dataset.printOnly = "true";
    return () => {
      delete document.body.dataset.printOnly;
    };
  }, []);
}
