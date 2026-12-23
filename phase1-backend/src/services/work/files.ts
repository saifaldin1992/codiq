/* eslint-disable security/detect-non-literal-fs-filename --
 * The one door to these files. Every path that comes in was named by this server (a random name in
 * its own folder, or a temporary file it made); nothing a visitor sends is ever part of a path. */
/**
 * ق-428 — what is too big for memory waits on the disk: an uploaded picture, video or store copy,
 * and the copy being packed. One private folder (0700) in the system's temporary directory, one
 * random name per file, and whoever made a file removes it when its request ends. A process that
 * died mid-way cannot, so files older than a day go when a new one is made.
 */
import { randomUUID } from "node:crypto";
import { closeSync, createReadStream, openSync, readSync } from "node:fs";
import { mkdir, open, readdir, rm, stat } from "node:fs/promises";
import { tmpdir } from "node:os";
import path from "node:path";

const LEFT_BEHIND_MS = 24 * 60 * 60 * 1000;
const folder = () => path.join(tmpdir(), "codiq-work");

async function removeLeftBehind(directory: string) {
  for (const name of await readdir(directory)) {
    const file = path.join(directory, name);
    const age = await stat(file).then(
      (found) => Date.now() - found.mtimeMs,
      () => 0 // removed meanwhile by its own request
    );
    if (age > LEFT_BEHIND_MS) await rm(file, { force: true });
  }
}

/** The folder, made on first use. */
export async function workFolder() {
  const directory = folder();
  await mkdir(directory, { recursive: true, mode: 0o700 });
  await removeLeftBehind(directory);
  return directory;
}

export const workFileName = () => randomUUID();

/** Runs `work` with the path of a file that is gone when it ends, whichever way it ends. */
export async function withWorkFile<T>(work: (file: string) => Promise<T>): Promise<T> {
  const file = path.join(await workFolder(), workFileName());
  try {
    return await work(file);
  } finally {
    await rm(file, { force: true });
  }
}

/** Reads a file from the disk, a piece at a time. */
export const readWorkFile = (file: string) => createReadStream(file);

export const workFileSize = async (file: string) => (await stat(file)).size;

/** Opens a file to read any part of it, or a new one to write: never one that already exists. */
export const openWorkFile = (file: string, how: "read" | "create") =>
  how === "read" ? open(file, "r") : open(file, "wx", 0o600);

/** Where an upload's bytes are: on the disk, or in memory for the small ones. */
export function uploadSource(file: Express.Multer.File): Buffer | string {
  return file.path ?? file.buffer;
}

/** The first bytes of an upload — what says which kind of file it really is. */
export function uploadHead(file: Express.Multer.File, length = 64): Buffer {
  const source = uploadSource(file);
  if (typeof source !== "string") return source.subarray(0, length);
  const head = Buffer.alloc(length);
  const handle = openSync(source, "r");
  try {
    return head.subarray(0, readSync(handle, head, 0, length, 0));
  } finally {
    closeSync(handle);
  }
}
