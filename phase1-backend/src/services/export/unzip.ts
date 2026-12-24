/**
 * Ideas study ح-6 — reading back the ZIP `writeZip` writes, so the owner can restore from his own
 * copy. Only what that writer emits (and what every desktop zip tool emits for such a folder):
 * stored or deflated entries, no encryption, no ZIP64. The archive is the merchant's upload, so
 * every count and size is capped before a byte is inflated, the inflate itself is bounded by the
 * size the directory declares, and every entry's CRC must match — a ZIP bomb or a doctored file
 * is refused, never half-read.
 *
 * ق-428 — read from the disk, one entry at a time: `openZip` checks every entry first and then
 * hands each one over when it is asked for.
 */
import { pipeline } from "node:stream/promises";
import { promisify } from "node:util";
import { crc32, createInflateRaw, inflateRaw, type InputType, type ZlibOptions } from "node:zlib";
import { HttpError } from "../../auth/auth.errors.js";

/** What a ZIP is read from: an open file, or bytes already in memory (ق-495). */
export type ZipSource = {
  stat: () => Promise<{ size: number }>;
  read: (
    into: Buffer,
    offset: number,
    length: number,
    position: number
  ) => Promise<{ bytesRead: number }>;
};

type Limits = { maxEntries: number; maxEntryBytes: number; maxTotalBytes: number };
/** An entry's bytes by name, or undefined when the archive has none of that name. */
export type ZipReader = {
  has: (name: string) => boolean;
  read: (name: string) => Promise<Buffer | undefined>;
};

const STORED = 0;
const DEFLATE = 8;
const ENCRYPTED = 0x0001;
const TAIL = 0xffff + 22;
const PIECE = 64 * 1024;
const inflated = promisify<InputType, ZlibOptions, Buffer>(inflateRaw);

const broken = () =>
  new HttpError(422, "RESTORE_BAD_ZIP", "الملف ليس ZIP سليماً. ارفع النسخة كما نزّلتها.");
const tooLarge = () => new HttpError(422, "RESTORE_TOO_LARGE", "النسخة أكبر ممّا تقبله الاستعادة.");

/** `length` bytes at `at`, all of them or the file is broken. */
async function bytesAt(file: ZipSource, at: number, length: number) {
  const data = Buffer.alloc(length);
  for (let done = 0; done < length;) {
    const { bytesRead } = await file.read(data, done, length - done, at + done);
    if (!bytesRead) throw broken();
    done += bytesRead;
  }
  return data;
}

/** The end-of-central-directory record: within the last 64 KiB + 22 bytes of the file. */
async function endRecord(file: ZipSource, size: number) {
  const tail = await bytesAt(file, Math.max(0, size - TAIL), Math.min(size, TAIL));
  for (let at = tail.length - 22; at >= 0; at -= 1)
    if (tail.readUInt32LE(at) === 0x06054b50)
      return {
        count: tail.readUInt16LE(at + 10),
        length: tail.readUInt32LE(at + 12),
        start: tail.readUInt32LE(at + 16),
      };
  throw broken();
}

function entryAt(directory: Buffer, at: number) {
  if (at + 46 > directory.length || directory.readUInt32LE(at) !== 0x02014b50) throw broken();
  const nameLength = directory.readUInt16LE(at + 28);
  const skip = nameLength + directory.readUInt16LE(at + 30) + directory.readUInt16LE(at + 32);
  return {
    flags: directory.readUInt16LE(at + 8),
    method: directory.readUInt16LE(at + 10),
    crc: directory.readUInt32LE(at + 16),
    packed: directory.readUInt32LE(at + 20),
    size: directory.readUInt32LE(at + 24),
    local: directory.readUInt32LE(at + 42),
    name: directory.subarray(at + 46, at + 46 + nameLength).toString("utf8"),
    next: at + 46 + skip,
  };
}
type Entry = ReturnType<typeof entryAt>;

/** Where the entry's packed bytes begin. */
async function bodyStart(file: ZipSource, entry: Entry) {
  const local = await bytesAt(file, entry.local, 30);
  if (local.readUInt32LE(0) !== 0x04034b50) throw broken();
  return entry.local + 30 + local.readUInt16LE(26) + local.readUInt16LE(28);
}

async function* packedPieces(file: ZipSource, entry: Entry) {
  const start = await bodyStart(file, entry);
  for (let at = 0; at < entry.packed; at += PIECE)
    yield await bytesAt(file, start + at, Math.min(PIECE, entry.packed - at));
}

/** Unpacks the entry a piece at a time and holds it to the size and CRC its directory names. */
async function check(file: ZipSource, entry: Entry) {
  let size = 0;
  let crc = 0;
  const count = async (pieces: AsyncIterable<Buffer>) => {
    for await (const piece of pieces) {
      size += piece.length;
      if (size > entry.size) throw broken();
      crc = crc32(piece, crc);
    }
  };
  try {
    if (entry.method === STORED) await count(packedPieces(file, entry));
    else await pipeline(packedPieces(file, entry), createInflateRaw(), count);
  } catch (error) {
    // zlib's own complaint about bytes that are not deflate, or this file's refusal.
    if (error instanceof HttpError || /^Z_/.test((error as { code?: string }).code ?? ""))
      throw broken();
    throw error;
  }
  if (size !== entry.size || crc !== entry.crc) throw broken();
}

/** The entry whole, for the ones a restore reads. `check` has already passed on it. */
async function bodyOf(file: ZipSource, entry: Entry) {
  const packed = await bytesAt(file, await bodyStart(file, entry), entry.packed);
  if (entry.method === STORED) return packed;
  return inflated(packed, { maxOutputLength: Math.max(1, entry.size) });
}

/** The directory, with every count and size held to `limits` before anything is unpacked. */
async function entriesOf(file: ZipSource, limits: Limits) {
  const { size } = await file.stat();
  const { count, length, start } = await endRecord(file, size);
  if (count > limits.maxEntries) throw tooLarge();
  if (start + length > size) throw broken();
  const directory = await bytesAt(file, start, length);
  const entries: Entry[] = [];
  let total = 0;
  for (let at = 0, index = 0; index < count; index += 1) {
    const entry = entryAt(directory, at);
    at = entry.next;
    if (entry.name.endsWith("/")) continue; // a folder record carries nothing
    if (entry.flags & ENCRYPTED || (entry.method !== STORED && entry.method !== DEFLATE))
      throw broken();
    if (entry.packed > size) throw broken();
    total += entry.size;
    if (total > limits.maxTotalBytes) throw tooLarge();
    entries.push(entry);
  }
  return entries;
}

export async function openZip(file: ZipSource, limits: Limits): Promise<ZipReader> {
  const entries = await entriesOf(file, limits);
  for (const entry of entries) await check(file, entry); // intact or refused, before any is used
  const byName = new Map(entries.map((entry) => [entry.name, entry]));
  return {
    has: (name) => byName.has(name),
    read: async (name) => {
      const entry = byName.get(name);
      if (entry && entry.size > limits.maxEntryBytes) throw tooLarge();
      return entry && bodyOf(file, entry);
    },
  };
}
