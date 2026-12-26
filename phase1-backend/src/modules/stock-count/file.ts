/** ق-534 — the report of a count as a workbook: every counted line, and what became of it. */
import type { CountDifference, CountReason } from "../../../../shared/merchant/stock-count.js";
import { writeXlsx } from "../../services/product-sheet/write-xlsx.js";

const WHY: Record<CountReason, string> = {
  unknown: "لا أعرف",
  damaged: "تالف",
  lost: "ضائع",
  entry: "خطأ في الإدخال",
};
const HEADS = ["المنتج", "القياس واللون", "الرمز", "في كودك", "عددته", "الفرق", "السبب", "صُحّح"];
const SHEET = { name: "الجرد", widths: [30, 22, 18, 10, 10, 10, 18, 10] };

export const writeCountFile = (lines: AsyncIterable<CountDifference>, path: string) =>
  writeXlsx(path, SHEET, async (row) => {
    await row(HEADS);
    for await (const one of lines) {
      const gap = one.counted - one.onShelf;
      await row([
        ...[one.name, one.option ?? "", one.sku, one.onShelf, one.counted, gap],
        ...(gap ? [WHY[one.reason], one.corrected ? "نعم" : "لا"] : ["", ""]),
      ]);
    }
  });
