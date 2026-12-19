/**
 * Ideas study ح-6 — a ZIP archive from a few named files, with Node's own zlib (deflate and
 * crc32) and no dependency. Enough of the format (PKWARE APPNOTE 4.3) for what every unzip on a
 * phone or a desktop opens: one local header per file, the central directory, its end record.
 * UTF-8 names (flag bit 11), so an Arabic file name stays Arabic. No ZIP64: a store's export is
 * nowhere near 4 GB, and `zipFiles` refuses rather than writing a broken archive.
 */
import { crc32, deflateRawSync } from "node:zlib";

/** `stored`: kept as is — a WebP picture is already compressed, deflating it only costs time. */
type Entry = { name: string; data: Buffer; stored?: boolean };

const LIMIT = 0xffff_fff0;
const UTF8 = 0x0800;
const DEFLATE = 8;
const STORED = 0;

/** DOS date/time, the only clock the format knows. */
function dosStamp(at: Date) {
  const time = (at.getHours() << 11) | (at.getMinutes() << 5) | Math.floor(at.getSeconds() / 2);
  const date = ((at.getFullYear() - 1980) << 9) | ((at.getMonth() + 1) << 5) | at.getDate();
  return { time, date };
}

export function zipFiles(entries: readonly Entry[], at = new Date()): Buffer {
  const { time, date } = dosStamp(at);
  const locals: Buffer[] = [];
  const centrals: Buffer[] = [];
  let offset = 0;
  for (const entry of entries) {
    const name = Buffer.from(entry.name, "utf8");
    const method = entry.stored ? STORED : DEFLATE;
    const packed = entry.stored ? entry.data : deflateRawSync(entry.data);
    const crc = crc32(entry.data);
    if (entry.data.length > LIMIT || offset > LIMIT) throw new Error("ZIP_TOO_LARGE");
    const local = Buffer.alloc(30);
    local.writeUInt32LE(0x04034b50, 0);
    local.writeUInt16LE(20, 4); // version needed: 2.0 (deflate)
    local.writeUInt16LE(UTF8, 6);
    local.writeUInt16LE(method, 8);
    local.writeUInt16LE(time, 10);
    local.writeUInt16LE(date, 12);
    local.writeUInt32LE(crc, 14);
    local.writeUInt32LE(packed.length, 18);
    local.writeUInt32LE(entry.data.length, 22);
    local.writeUInt16LE(name.length, 26);
    const central = Buffer.alloc(46);
    central.writeUInt32LE(0x02014b50, 0);
    central.writeUInt16LE(20, 4); // made by
    central.writeUInt16LE(20, 6); // needed
    central.writeUInt16LE(UTF8, 8);
    central.writeUInt16LE(method, 10);
    central.writeUInt16LE(time, 12);
    central.writeUInt16LE(date, 14);
    central.writeUInt32LE(crc, 16);
    central.writeUInt32LE(packed.length, 20);
    central.writeUInt32LE(entry.data.length, 24);
    central.writeUInt16LE(name.length, 28);
    central.writeUInt32LE(offset, 42);
    locals.push(local, name, packed);
    centrals.push(central, name);
    offset += local.length + name.length + packed.length;
  }
  const directory = Buffer.concat(centrals);
  const end = Buffer.alloc(22);
  end.writeUInt32LE(0x06054b50, 0);
  end.writeUInt16LE(entries.length, 8);
  end.writeUInt16LE(entries.length, 10);
  end.writeUInt32LE(directory.length, 12);
  end.writeUInt32LE(offset, 16);
  return Buffer.concat([...locals, directory, end]);
}
