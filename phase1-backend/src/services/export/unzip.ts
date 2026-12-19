/**
 * Ideas study ح-6 — reading back the ZIP `zipFiles` writes, so the owner can restore from his own
 * copy. Only what that writer emits (and what every desktop zip tool emits for such a folder):
 * stored or deflated entries, no encryption, no ZIP64. The archive is the merchant's upload, so
 * every count and size is capped before a byte is inflated, the inflate itself is bounded by the
 * size the directory declares, and every entry's CRC must match — a ZIP bomb or a doctored file
 * is refused, never half-read.
 */
import { crc32, inflateRawSync } from "node:zlib";
import { HttpError } from "../../auth/auth.errors.js";

type Limits = { maxEntries: number; maxTotalBytes: number };
type Entry = { name: string; data: Buffer };

const STORED = 0;
const DEFLATE = 8;
const ENCRYPTED = 0x0001;

const broken = () =>
  new HttpError(422, "RESTORE_BAD_ZIP", "الملف ليس ZIP سليماً. ارفع النسخة كما نزّلتها.");

/** The end-of-central-directory record: within the last 64 KiB + 22 bytes of the file. */
function endRecord(zip: Buffer) {
  const floor = Math.max(0, zip.length - 0xffff - 22);
  for (let at = zip.length - 22; at >= floor; at -= 1)
    if (zip.readUInt32LE(at) === 0x06054b50)
      return { count: zip.readUInt16LE(at + 10), start: zip.readUInt32LE(at + 16) };
  throw broken();
}

function entryAt(zip: Buffer, at: number) {
  if (at + 46 > zip.length || zip.readUInt32LE(at) !== 0x02014b50) throw broken();
  const nameLength = zip.readUInt16LE(at + 28);
  const skip = nameLength + zip.readUInt16LE(at + 30) + zip.readUInt16LE(at + 32);
  return {
    flags: zip.readUInt16LE(at + 8),
    method: zip.readUInt16LE(at + 10),
    crc: zip.readUInt32LE(at + 16),
    packed: zip.readUInt32LE(at + 20),
    size: zip.readUInt32LE(at + 24),
    local: zip.readUInt32LE(at + 42),
    name: zip.subarray(at + 46, at + 46 + nameLength).toString("utf8"),
    next: at + 46 + skip,
  };
}

function bodyOf(zip: Buffer, entry: ReturnType<typeof entryAt>) {
  const at = entry.local;
  if (at + 30 > zip.length || zip.readUInt32LE(at) !== 0x04034b50) throw broken();
  const start = at + 30 + zip.readUInt16LE(at + 26) + zip.readUInt16LE(at + 28);
  if (start + entry.packed > zip.length) throw broken();
  const packed = zip.subarray(start, start + entry.packed);
  if (entry.method === STORED) return packed;
  try {
    return inflateRawSync(packed, { maxOutputLength: Math.max(1, entry.size) });
  } catch {
    throw broken();
  }
}

export function readZip(zip: Buffer, limits: Limits): Entry[] {
  const { count, start } = endRecord(zip);
  if (count > limits.maxEntries)
    throw new HttpError(422, "RESTORE_TOO_LARGE", "النسخة أكبر ممّا تقبله الاستعادة.");
  const entries: Entry[] = [];
  let total = 0;
  for (let at = start, index = 0; index < count; index += 1) {
    const entry = entryAt(zip, at);
    at = entry.next;
    if (entry.name.endsWith("/")) continue; // a folder record carries nothing
    if (entry.flags & ENCRYPTED || (entry.method !== STORED && entry.method !== DEFLATE))
      throw broken();
    total += entry.size;
    if (total > limits.maxTotalBytes)
      throw new HttpError(422, "RESTORE_TOO_LARGE", "النسخة أكبر ممّا تقبله الاستعادة.");
    const data = bodyOf(zip, entry);
    if (data.length !== entry.size || crc32(data) !== entry.crc) throw broken();
    entries.push({ name: entry.name, data });
  }
  return entries;
}
