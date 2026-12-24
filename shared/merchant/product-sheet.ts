/**
 * ق-495 — the columns of the products file, one row for each option of a product. The merchant sees
 * and writes the Arabic names; the codes stay the names in the API and in files made before.
 */
export const PRODUCT_SHEET_COLUMNS = {
  product_sku: "رمز المنتج",
  product_name: "اسم المنتج",
  description: "الوصف",
  category_path: "التصنيف",
  requires_prescription: "يحتاج وصفة طبية",
  variant_sku: "رمز الخيار",
  variant_name: "اسم الخيار",
  price_iqd: "السعر",
  stock_quantity: "الكمية",
  low_stock_threshold: "حد التنبيه",
  is_active: "منشور",
  options_json: "صفات الخيار",
} as const;

export type ProductSheetColumn = keyof typeof PRODUCT_SHEET_COLUMNS;

export const productSheetColumns = Object.keys(PRODUCT_SHEET_COLUMNS) as ProductSheetColumn[];

/** The column a heading names: its Arabic name, or its code. */
export function productSheetColumn(heading: string): ProductSheetColumn | null {
  const name = heading.trim();
  return (
    productSheetColumns.find((code) => code === name || PRODUCT_SHEET_COLUMNS[code] === name) ??
    null
  );
}

/** What the screens call a column: its Arabic name, or the heading as the file wrote it. */
export function productSheetColumnName(column: string): string {
  return Object.prototype.hasOwnProperty.call(PRODUCT_SHEET_COLUMNS, column)
    ? PRODUCT_SHEET_COLUMNS[column as ProductSheetColumn]
    : column;
}
