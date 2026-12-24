/**
 * ق-495 — a workbook of one sheet, written row by row with the ZIP the store's copy is made with.
 * The least of the format Excel, Google Sheets and a phone open, read from right to left. Texts
 * stand in their own cells, so what a customer or a merchant wrote is never run as a formula.
 */
import { writeZip } from "../export/zip.js";

type Cell = string | number;
export type SheetWriter = (cells: readonly Cell[]) => void | Promise<void>;

const HEAD = '<?xml version="1.0" encoding="UTF-8" standalone="yes"?>';
const MAIN = "http://schemas.openxmlformats.org/spreadsheetml/2006/main";
const RELATIONS = "http://schemas.openxmlformats.org/package/2006/relationships";
const OFFICE = "http://schemas.openxmlformats.org/officeDocument/2006/relationships";
const KINDS = "application/vnd.openxmlformats-officedocument.spreadsheetml";

const relation = (type: string, target: string) =>
  `${HEAD}<Relationships xmlns="${RELATIONS}">` +
  `<Relationship Id="rId1" Type="${OFFICE}/${type}" Target="${target}"/></Relationships>`;

const PARTS = {
  "[Content_Types].xml":
    `${HEAD}<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types">` +
    '<Default Extension="rels" ' +
    'ContentType="application/vnd.openxmlformats-package.relationships+xml"/>' +
    `<Override PartName="/xl/workbook.xml" ContentType="${KINDS}.sheet.main+xml"/>` +
    '<Override PartName="/xl/worksheets/sheet1.xml" ' +
    `ContentType="${KINDS}.worksheet+xml"/></Types>`,
  "_rels/.rels": relation("officeDocument", "xl/workbook.xml"),
  "xl/_rels/workbook.xml.rels": relation("worksheet", "worksheets/sheet1.xml"),
};

const ESCAPES: Record<string, string> = { "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;" };

const UNFIT = new RegExp("[\\p{Cc}\\p{Cs}\\ufffe\\uffff]", "gu");

/** Text as XML may carry it: no control letters but a tab and a new line, no half letters. */
const xml = (text: string) =>
  text
    .replace(/\r\n?/g, "\n")
    .replace(UNFIT, (letter) => ("\t\n".includes(letter) ? letter : ""))
    .replace(/[&<>\x22]/g, (letter) => ESCAPES[letter]!);

const cellXml = (cell: Cell) => {
  if (cell === "") return "<c/>";
  if (typeof cell === "number") return `<c><v>${cell}</v></c>`;
  return `<c t="inlineStr"><is><t xml:space="preserve">${xml(cell)}</t></is></c>`;
};

const columnXml = (width: number, index: number) =>
  `<col min="${index + 1}" max="${index + 1}" width="${width}" customWidth="1"/>`;

/** `widths`: each column's, in letters. `fill` writes the rows, the headings first. */
export async function writeXlsx(
  path: string,
  { name, widths }: { name: string; widths: readonly number[] },
  fill: (row: SheetWriter) => Promise<unknown>
) {
  await writeZip(path, async (zip) => {
    for (const [part, text] of Object.entries(PARTS)) await zip.add(part, Buffer.from(text));
    const workbook =
      `${HEAD}<workbook xmlns="${MAIN}" xmlns:r="${OFFICE}"><sheets>` +
      `<sheet name="${xml(name)}" sheetId="1" r:id="rId1"/></sheets></workbook>`;
    await zip.add("xl/workbook.xml", Buffer.from(workbook));
    await zip.rows("xl/worksheets/sheet1.xml", async (write) => {
      await write(
        `${HEAD}<worksheet xmlns="${MAIN}"><sheetViews>` +
          '<sheetView rightToLeft="1" workbookViewId="0"/></sheetViews>' +
          `<cols>${widths.map(columnXml).join("")}</cols><sheetData>`
      );
      await fill((cells) => write(`<row>${cells.map(cellXml).join("")}</row>`));
      await write("</sheetData></worksheet>");
    });
  });
}
