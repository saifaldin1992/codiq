/**
 * ق-431 — `pnpm backup:images`: the pictures' second copy, from backup.yml every six hours.
 * Prints one JSON line. Exits 1 when a picture could not be copied, or when so many are gone that
 * a person must look (docs/DISASTER_RECOVERY.md says what to do). With `--offsite` the copies go
 * to the other company's store, once a week (ق-579).
 */
import { copyPictures } from "../src/backup/picture-copies.js";

try {
  const said = process.argv.slice(2).filter((word) => word !== "--");
  const unknown = said.find((word) => word !== "--offsite");
  if (unknown) throw new Error(`[pictures] unknown argument «${unknown}».`);
  const run = await copyPictures(new Date(), said.includes("--offsite"));
  console.log(JSON.stringify({ pictureCopies: run }));
  if (run.askAPerson)
    console.error(
      `[pictures] ${run.gone} pictures are gone, ${run.newlyGone} of them new. Not meant? ` +
        "Run `pnpm restore:images` now: it says what is missing, and `--write` puts it back."
    );
  if (run.failed) console.error(`[pictures] ${run.failed} failed; the first: ${run.firstFailure}`);
  process.exitCode = run.askAPerson || run.failed ? 1 : 0;
} catch (error) {
  console.error(error instanceof Error ? error.message : String(error));
  process.exitCode = 1;
}
