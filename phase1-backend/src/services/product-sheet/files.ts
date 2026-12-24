/**
 * ق-495 — the two workbooks the merchant downloads: his products as they are, and the ready file
 * he fills. Both carry the columns by their Arabic names, and both read back as they are.
 */
import {
  PRODUCT_SHEET_COLUMNS,
  productSheetColumns,
  type ProductSheetColumn,
} from "../../../../shared/merchant/product-sheet.js";
import { eachProductRow } from "../csv-transfer.service.js";
import { booleanCell, optionsCell } from "./cells.js";
import { writeXlsx, type SheetWriter } from "./write-xlsx.js";

const WIDTHS: Record<ProductSheetColumn, number> = {
  product_sku: 16,
  product_name: 28,
  description: 36,
  category_path: 28,
  requires_prescription: 16,
  variant_sku: 16,
  variant_name: 22,
  price_iqd: 12,
  stock_quantity: 10,
  low_stock_threshold: 12,
  is_active: 10,
  options_json: 32,
};
const SHEET = { name: "المنتجات", widths: productSheetColumns.map((column) => WIDTHS[column]) };

type Cells = Partial<Record<ProductSheetColumn, string | number>>;
const inOrder = (cells: Cells) => productSheetColumns.map((column) => cells[column] ?? "");
const headings = (row: SheetWriter) => row(inOrder(PRODUCT_SHEET_COLUMNS));

export const writeProductsFile = (storeId: string, path: string) =>
  writeXlsx(path, SHEET, async (row) => {
    await headings(row);
    await eachProductRow(storeId, (cells) =>
      row(
        inOrder({
          ...cells,
          requires_prescription: booleanCell(cells.requires_prescription === true),
          is_active: booleanCell(cells.is_active === true),
          options_json: optionsCell(cells.options),
        } as Cells)
      )
    );
  });

/** One product with two options, to write over. */
const EXAMPLE: Cells[] = [
  {
    product_sku: "SHIRT-1",
    product_name: "قميص قطن",
    description: "قميص صيفي خفيف",
    category_path: "ملابس > رجالي > قمصان",
    requires_prescription: "لا",
    variant_sku: "SHIRT-1-R",
    variant_name: "أحمر كبير",
    price_iqd: 25_000,
    stock_quantity: 10,
    low_stock_threshold: 2,
    is_active: "نعم",
    options_json: "اللون: أحمر، القياس: كبير",
  },
  {
    product_sku: "SHIRT-1",
    variant_sku: "SHIRT-1-B",
    variant_name: "أزرق وسط",
    price_iqd: 25_000,
    stock_quantity: 5,
    low_stock_threshold: 2,
    is_active: "نعم",
    options_json: "اللون: أزرق، القياس: وسط",
  },
];

export const writeReadyFile = (path: string) =>
  writeXlsx(path, SHEET, async (row) => {
    await headings(row);
    for (const cells of EXAMPLE) await row(inOrder(cells));
  });
