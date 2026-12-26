/**
 * ق-428 — a large upload waits on the disk, and a large download leaves at the visitor's own
 * pace: neither is held whole in the memory every shopper's page is served from.
 */
import { rm } from "node:fs/promises";
import { pipeline } from "node:stream/promises";
import type { Request, Response } from "express";
import multer, { type Options } from "multer";
import {
  readWorkFile,
  withWorkFile,
  workFileName,
  workFileSize,
  workFolder,
} from "../services/work/files.js";
import { asyncRoute, uploadLimits } from "./shared.js";

type LargeUpload = { fileSize: number; files: number; fileFilter?: Options["fileFilter"] };

/** multer writing to the work folder; pair it with `uploadedRoute`, which removes the files. */
export function largeUpload({ fileSize, files, fileFilter }: LargeUpload) {
  return multer({
    storage: multer.diskStorage({
      destination: (_request, _file, done) => {
        workFolder().then(
          (folder) => done(null, folder),
          (error: Error) => done(error, "")
        );
      },
      filename: (_request, _file, done) => done(null, workFileName()),
    }),
    limits: uploadLimits({ fileSize, files }),
    ...(fileFilter ? { fileFilter } : {}),
  });
}

function filesOf(request: Request): Express.Multer.File[] {
  const many = request.files ?? [];
  const list = Array.isArray(many) ? many : Object.values(many).flat();
  return request.file ? [request.file, ...list] : list;
}

/** A handler of a `largeUpload`: its files are gone when it ends, whichever way it ends. */
export function uploadedRoute(handler: (request: Request, response: Response) => Promise<void>) {
  return asyncRoute(async (request, response) => {
    try {
      await handler(request, response);
    } finally {
      for (const file of filesOf(request)) if (file.path) await rm(file.path, { force: true });
    }
  });
}

class VisitorLeft extends Error {}

/** Waits until the visitor has taken what was written, or has left. */
function taken(response: Response) {
  return new Promise<void>((resolve) => {
    const done = () => {
      response.off("drain", done);
      response.off("close", done);
      resolve();
    };
    response.on("drain", done);
    response.on("close", done);
  });
}

/**
 * Writes a sheet to the response row by row, waiting whenever the visitor's connection is
 * behind, and stops reading the store when he leaves.
 */
export async function sendRows(
  response: Response,
  fill: (write: (chunk: string) => Promise<void>) => Promise<unknown>
) {
  try {
    await fill(async (chunk) => {
      if (response.destroyed) throw new VisitorLeft();
      if (!response.write(chunk)) await taken(response);
    });
    response.end();
  } catch (error) {
    if (!(error instanceof VisitorLeft)) throw error;
  }
}

/** Sends a file from the disk at the visitor's own pace; a visitor who leaves ends it. */
export async function sendFile(response: Response, path: string) {
  response.setHeader("Content-Length", await workFileSize(path));
  try {
    await pipeline(readWorkFile(path), response);
  } catch (error) {
    if (!response.destroyed) throw error;
  }
}

/** ق-495: a workbook, written to a file of its own and sent at the visitor's pace. */
export const sendWorkbook = (
  response: Response,
  name: string,
  write: (path: string) => Promise<void>
) =>
  withWorkFile(async (path) => {
    await write(path);
    response.setHeader(
      "Content-Type",
      "application/vnd.openxmlformats-officedocument.spreadsheetml.sheet"
    );
    response.setHeader("Cache-Control", "private, no-store");
    response.setHeader("Content-Disposition", `attachment; filename="${name}.xlsx"`);
    await sendFile(response, path);
  });
