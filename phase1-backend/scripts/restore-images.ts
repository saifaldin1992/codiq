/**
 * ق-431 — `pnpm restore:images`: says which pictures the database points to and the bucket lacks,
 * and how many of them have a copy. Writes nothing without `--write`.
 *
 *   --write            put them back
 *   --key <address>    this one picture only
 */
import { restorePictures } from "../src/backup/picture-restore.js";
import { prisma } from "../src/db/prisma.js";

function options(argv: readonly string[]) {
  const chosen: { only?: string; write: boolean } = { write: false };
  for (let at = 0; at < argv.length; at += 1) {
    if (argv[at] === "--") continue;
    if (argv[at] === "--write") chosen.write = true;
    else if (argv[at] === "--key" && argv[at + 1] && !argv[at + 1]!.startsWith("--")) {
      at += 1;
      chosen.only = argv[at];
    } else throw new Error(`[pictures] unknown argument «${argv[at]}».`);
  }
  return chosen;
}

try {
  const chosen = options(process.argv.slice(2));
  const run = await restorePictures(chosen);
  console.log(JSON.stringify({ pictureRestore: { ...run, wrote: chosen.write } }));
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
} finally {
  await prisma.$disconnect();
}
