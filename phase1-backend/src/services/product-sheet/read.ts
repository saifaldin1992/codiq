/**
 * ق-495 — the rows of the products file the merchant chose: an Excel workbook (.xlsx), or a CSV
 * file in UTF-8. Which one it is comes from its first bytes, never from its name.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { csvUnguardField, parseCsv } from "../csv.js";
import { readXlsx, type SheetRow } from "./xlsx.js";

const ZIP = Buffer.from([0x50, 0x4b, 0x03, 0x04]);
/** What Excel wrote before 2007 (.xls), and what it writes for a workbook with a password. */
const OLD_EXCEL = Buffer.from([0xd0, 0xcf, 0x11, 0xe0]);

function decodeUtf8Strict(buffer: Buffer): string {
  try {
    return new TextDecoder("utf-8", { fatal: true }).decode(buffer);
  } catch {
    throw new HttpError(
      422,
      "CSV_INVALID_ENCODING",
      "حروف الملف غير مقروءة. افتحه في Excel واحفظه بصيغة xlsx، ثم أعِد المحاولة."
    );
  }
}

/** Excel in Arabic often saves a CSV with «;»: the mark its headings are divided by. */
function separatorOf(text: string): string {
  const headings = text.slice(0, 2000).split(/[\r\n]/, 1)[0]!;
  const count = (mark: string) => headings.split(mark).length;
  return [";", "\t"].reduce((most, mark) => (count(mark) > count(most) ? mark : most), ",");
}

function readCsv(buffer: Buffer): SheetRow[] {
  const text = decodeUtf8Strict(buffer);
  try {
    // csvUnguardField reverses the export-side formula-injection guard so
    // export → import round-trips are lossless.
    return parseCsv(text, separatorOf(text)).map((cells, index) => ({
      at: index + 1,
      cells: cells.map(csvUnguardField),
    }));
  } catch {
    throw new HttpError(
      422,
      "CSV_PARSE_ERROR",
      "تعذر قراءة الملف: علامة اقتباس مفتوحة لم تُغلق. احفظه من Excel بصيغة xlsx، ثم أعِد المحاولة."
    );
  }
}

/** The rows that have something in them, the headings first. */
export async function readProductSheet(buffer: Buffer, most: number): Promise<SheetRow[]> {
  const starts = (mark: Buffer) => buffer.subarray(0, mark.length).equals(mark);
  if (starts(OLD_EXCEL))
    throw new HttpError(
      422,
      "SHEET_OLD_EXCEL",
      "هذا ملف Excel قديم أو مقفول. احفظه بصيغة xlsx بلا قفل، ثم أعِد المحاولة."
    );
  return starts(ZIP) ? readXlsx(buffer, most) : readCsv(buffer);
}
