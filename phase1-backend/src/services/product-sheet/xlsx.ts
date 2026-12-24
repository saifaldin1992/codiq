/**
 * ق-495 — the first sheet of an Excel workbook (.xlsx) as rows of text. An .xlsx is a ZIP of XML
 * files; `openZip` holds it to its limits and checks it, and this reads the three it needs: which
 * file the first sheet is, the shared texts, and the cells. Values only: a formula gives the
 * result Excel saved with it. The XML is walked tag by tag, in one pass, and nothing in it is
 * expanded or fetched.
 */
import { HttpError } from "../../auth/auth.errors.js";
import { openZip, type ZipReader, type ZipSource } from "../export/unzip.js";

const MB = 1024 * 1024;
const LIMITS = { maxEntries: 500, maxEntryBytes: 24 * MB, maxTotalBytes: 48 * MB };
/** A products file has a dozen columns; past this many the file is something else. */
const MAX_COLUMNS = 200;

/** One row that has something in it, and the number Excel shows beside it. */
export type SheetRow = { at: number; cells: string[] };

const unreadable = () =>
  new HttpError(
    422,
    "SHEET_UNREADABLE",
    "تعذّرت قراءة ملف Excel. افتحه واحفظه من جديد بصيغة xlsx، ثم أعد المحاولة."
  );

type Tag = { name: string; closes: boolean; empty: boolean; attributes: string; text: string };

/**
 * Every tag in order, each with the text that stood before it, until `visit` says it is done.
 * A prefix (`x:row`) is dropped.
 */
function eachTag(xml: string, visit: (tag: Tag) => boolean | void) {
  for (let at = 0; ;) {
    const open = xml.indexOf("<", at);
    if (open < 0) return;
    const end = xml.indexOf(">", open);
    if (end < 0) throw unreadable();
    const body = xml.slice(open + 1, end);
    const closes = body.startsWith("/");
    const empty = body.endsWith("/");
    const inside = body.slice(closes ? 1 : 0, empty ? -1 : undefined);
    const space = inside.search(/\s/);
    const full = space < 0 ? inside : inside.slice(0, space);
    const name = full.slice(full.indexOf(":") + 1);
    const attributes = space < 0 ? "" : inside.slice(space);
    if (visit({ name, closes, empty, attributes, text: xml.slice(at, open) })) return;
    at = end + 1;
  }
}

const NAMED: Record<string, string> = { amp: "&", lt: "<", gt: ">", quot: '"', apos: "'" };

/** `&amp;` and `&#1575;` as the letters they stand for. */
const plain = (text: string) =>
  text.replace(/&(?:#(\d{1,7})|#x([0-9a-fA-F]{1,6})|(\w{2,4}));/g, (whole, ten, hex, name) => {
    if (name) return NAMED[name] ?? whole;
    const code = ten ? Number(ten) : Number.parseInt(hex, 16);
    return code <= 0x10ffff ? String.fromCodePoint(code) : whole;
  });

/** `name="value"` or `name='value'`, the quotes by their codes. */
const ATTRIBUTE = /([\w.-]+)=(?:\x22([^\x22]*)\x22|\x27([^\x27]*)\x27)/g;

function attribute(tag: Tag, name: string): string | null {
  const pairs = Array.from(tag.attributes.matchAll(ATTRIBUTE));
  const found = pairs.find((pair) => pair[1] === name);
  return found ? plain(found[2] ?? found[3] ?? "") : null;
}

async function partOf(zip: ZipReader, name: string): Promise<string | null> {
  const data = await zip.read(name);
  return data ? data.toString("utf8") : null;
}

/** The first sheet's file: the workbook names the sheet, its relations name the file. */
async function firstSheet(zip: ZipReader): Promise<string> {
  const [workbook, relations] = await Promise.all([
    partOf(zip, "xl/workbook.xml"),
    partOf(zip, "xl/_rels/workbook.xml.rels"),
  ]);
  if (!workbook || !relations) throw unreadable();
  let id: string | null = null;
  eachTag(workbook, (tag) => {
    if (tag.name === "sheet") id = attribute(tag, "id");
    return id !== null;
  });
  let target = "";
  eachTag(relations, (tag) => {
    if (tag.name === "Relationship" && attribute(tag, "Id") === id)
      target = attribute(tag, "Target") ?? "";
    return target !== "";
  });
  if (!target) throw unreadable();
  return target.startsWith("/") ? target.slice(1) : `xl/${target}`;
}

/** The texts the cells point at by number. A reading aid beside a word (`rPh`) is not the word. */
function sharedTexts(xml: string | null): string[] {
  if (!xml) return [];
  const texts: string[] = [];
  let whole = "";
  let aside = false;
  eachTag(xml, (tag) => {
    if (tag.name === "si" && !tag.closes) whole = "";
    if (tag.name === "rPh") aside = !tag.closes;
    if (tag.name === "t" && tag.closes && !aside) whole += plain(tag.text);
    if (tag.name === "si" && (tag.closes || tag.empty)) texts.push(whole);
  });
  return texts;
}

/** «AB12» is column 27, counted from zero. */
function columnOf(reference: string | null): number | null {
  const letters = /^[A-Z]{1,3}/.exec(reference ?? "")?.[0];
  if (!letters) return null;
  return Array.from(letters).reduce((sum, letter) => sum * 26 + letter.charCodeAt(0) - 64, 0) - 1;
}

/** Excel may write a long number as 9.64780123456E+12; a code or a price is its digits. */
function digitsOf(value: string): string {
  const number = Number(value);
  return /e/i.test(value) && Number.isSafeInteger(number) ? String(number) : value;
}

function cellText(kind: string | null, value: string, texts: string[]): string {
  if (kind === "s") return texts[Number(value)] ?? "";
  if (kind === null || kind === "n") return digitsOf(value.trim());
  return value;
}

/** The rows with something in them, up to `most`. */
function rowsOf(xml: string, texts: string[], most: number): SheetRow[] {
  const rows: SheetRow[] = [];
  let row: SheetRow = { at: 0, cells: [] };
  let cell = { column: 0, kind: null as string | null, text: "" };
  eachTag(xml, (tag) => {
    if (tag.name === "row" && !tag.closes) {
      row = { at: Number(attribute(tag, "r")) || row.at + 1, cells: [] };
      cell = { column: -1, kind: null, text: "" };
    } else if (tag.name === "c" && !tag.closes) {
      const column = columnOf(attribute(tag, "r")) ?? cell.column + 1;
      if (column >= MAX_COLUMNS) throw unreadable();
      cell = { column, kind: attribute(tag, "t"), text: "" };
    } else if ((tag.name === "v" || tag.name === "t") && tag.closes) cell.text += plain(tag.text);
    else if (tag.name === "c") {
      while (row.cells.length < cell.column) row.cells.push("");
      row.cells[cell.column] = cellText(cell.kind, cell.text, texts);
    } else if (tag.name === "row" && row.cells.some((text) => text.trim())) rows.push(row);
    return rows.length >= most;
  });
  return rows;
}

const inMemory = (data: Buffer): ZipSource => ({
  stat: async () => ({ size: data.length }),
  read: async (into, offset, length, position) => ({
    bytesRead: data.copy(into, offset, position, position + length),
  }),
});

export async function readXlsx(data: Buffer, most: number): Promise<SheetRow[]> {
  let zip: ZipReader;
  try {
    zip = await openZip(inMemory(data), LIMITS);
  } catch (error) {
    throw error instanceof HttpError ? unreadable() : error;
  }
  const sheet = await partOf(zip, await firstSheet(zip));
  if (!sheet) throw unreadable();
  return rowsOf(sheet, sharedTexts(await partOf(zip, "xl/sharedStrings.xml")), most);
}
