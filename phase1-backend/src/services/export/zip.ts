/**
 * Ideas study ح-6 — a ZIP archive with Node's own zlib (deflate and crc32) and no dependency.
 * Enough of the format (PKWARE APPNOTE 4.3) for what every unzip on a phone or a desktop opens:
 * one local header per file, the central directory, its end record. UTF-8 names (flag bit 11), so
 * an Arabic file name stays Arabic. No ZIP64: a store's export is nowhere near 4 GB, and the
 * writer refuses rather than writing a broken archive.
 *
 * ق-428 — written to a file on the disk as it is made, one entry at a time, a piece at a time.
 * Each entry's header is written first with its sizes blank and filled in once they are known.
 */
import { once } from "node:events";
import type { FileHandle } from "node:fs/promises";
import { crc32, createDeflateRaw, deflateRaw } from "node:zlib";
import { promisify } from "node:util";
import type { RowWriter } from "../csv.js";
import { openWorkFile } from "../work/files.js";

export type ZipWriter = {
  /** A whole small file. `stored`: kept as is — a WebP picture is already compressed. */
  add: (name: string, data: Buffer, options?: { stored?: boolean }) => Promise<void>;
  /** A sheet, row by row. */
  rows: (name: string, fill: (write: RowWriter) => Promise<unknown>) => Promise<void>;
};

const LIMIT = 0xffff_fff0;
const UTF8 = 0x0800;
const DEFLATE = 8;
const STORED = 0;
const PIECE = 64 * 1024;
const deflated = promisify<Buffer, Buffer>(deflateRaw);

/** DOS date/time, the only clock the format knows. */
function dosStamp(at: Date) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  return { time, date };
}

type Entry = {
  name: Buffer;
  method: number;
  crc: number;
  packed: number;
  size: number;
  at: number;
};
type Stamp = ReturnType<typeof dosStamp>;

function localHeader(entry: Entry, { time, date }: Stamp) {
  const local = Buffer.alloc(30);
  local.writeUInt32LE(0x04034b50, 0);
  local.writeUInt16LE(20, 4); // version needed: 2.0 (deflate)
  local.writeUInt16LE(UTF8, 6);
  local.writeUInt16LE(entry.method, 8);
  local.writeUInt16LE(time, 10);
  local.writeUInt16LE(date, 12);
  local.writeUInt32LE(entry.crc, 14);
  local.writeUInt32LE(entry.packed, 18);
  local.writeUInt32LE(entry.size, 22);
  local.writeUInt16LE(entry.name.length, 26);
  return local;
}

function centralHeader(entry: Entry, { time, date }: Stamp) {
  const central = Buffer.alloc(46);
  central.writeUInt32LE(0x02014b50, 0);
  central.writeUInt16LE(20, 4); // made by
  central.writeUInt16LE(20, 6); // needed
  central.writeUInt16LE(UTF8, 8);
  central.writeUInt16LE(entry.method, 10);
  central.writeUInt16LE(time, 12);
  central.writeUInt16LE(date, 14);
  central.writeUInt32LE(entry.crc, 16);
  central.writeUInt32LE(entry.packed, 20);
  central.writeUInt32LE(entry.size, 24);
  central.writeUInt16LE(entry.name.length, 28);
  central.writeUInt32LE(entry.at, 42);
  return central;
}

function endRecord(count: number, directoryLength: number, directoryAt: number) {
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(count, 8);
  end.writeUInt16LE(count, 10);
  end.writeUInt32LE(directoryLength, 12);
  end.writeUInt32LE(directoryAt, 16);
  return end;
}

/** Appends to `file`, one writer at a time, knowing where it is. */
function appender(file: FileHandle) {
  let at = 0;
  return {
    where: () => at,
    append: async (data: Buffer) => {
      if (at + data.length > LIMIT) throw new Error("ZIP_TOO_LARGE");
      for (let done = 0; done < data.length;)
        done += (await file.write(data, done, data.length - done, at + done)).bytesWritten;
      at += data.length;
    },
  };
}

/** Compresses what `fill` writes, a piece at a time, straight to `append`. */
async function packRows(
  entry: Entry,
  append: (data: Buffer) => Promise<void>,
  fill: (write: RowWriter) => Promise<unknown>
) {
  const deflate = createDeflateRaw();
  const packed = (async () => {
    for await (const part of deflate as AsyncIterable<Buffer>) {
      await append(part);
      entry.packed += part.length;
    }
  })();
  // Its failure is thrown below, by `await packed`; until then nobody is listening for it.
  packed.catch(() => undefined);
  let pending = "";
  const push = async () => {
    const data = Buffer.from(pending, "utf8");
    pending = "";
    entry.crc = crc32(data, entry.crc);
    entry.size += data.length;
    // A failed append destroys the stream, and nothing drains after that.
    if (!deflate.write(data) && !deflate.destroyed)
      await Promise.race([once(deflate, "drain"), packed]);
  };
  try {
    await fill((chunk) => {
      pending += chunk;
      return pending.length >= PIECE ? push() : undefined;
    });
    await push();
    deflate.end();
    await packed;
  } finally {
    deflate.destroy();
  }
}

/** Writes a new archive at `path`: `fill` adds its entries, in the order they will be listed. */
export async function writeZip(
  path: string,
  fill: (zip: ZipWriter) => Promise<void>,
  at = new Date()
) {
  const stamp = dosStamp(at);
  const file = await openWorkFile(path, "create");
  try {
    const { append, where } = appender(file);
    const entries: Entry[] = [];
    const entryOf = async (name: string, method: number, body: (entry: Entry) => Promise<void>) => {
      const bytes = Buffer.from(name, "utf8");
      const entry: Entry = { name: bytes, method, crc: 0, packed: 0, size: 0, at: where() };
      await append(Buffer.concat([localHeader(entry, stamp), bytes]));
      await body(entry);
      await file.write(localHeader(entry, stamp), 0, 30, entry.at);
      entries.push(entry);
    };
    await fill({
      add: (name, data, { stored = false } = {}) =>
        entryOf(name, stored ? STORED : DEFLATE, async (entry) => {
          const packed = stored ? data : await deflated(data);
          Object.assign(entry, { crc: crc32(data), packed: packed.length, size: data.length });
          await append(packed);
        }),
      rows: (name, rows) => entryOf(name, DEFLATE, (entry) => packRows(entry, append, rows)),
    });
    const directoryAt = where();
    for (const entry of entries)
      await append(Buffer.concat([centralHeader(entry, stamp), entry.name]));
    await append(endRecord(entries.length, where() - directoryAt, directoryAt));
  } finally {
    await file.close();
  }
}
