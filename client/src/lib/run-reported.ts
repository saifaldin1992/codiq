/**
 * One action of a screen that says how it went, then reads its list again. True once it was done,
 * so a form is emptied only for what was saved (ق-480).
 */
export type Report = { ok: (words: string) => void; fail: (words: string) => void };

export async function runReported(
  report: Report,
  reload: () => Promise<unknown>,
  action: () => Promise<unknown>,
  done: string
): Promise<boolean> {
  try {
    await action();
  } catch (error) {
    report.fail((error as Error).message);
    return false;
  }
  report.ok(done);
  await reload();
  return true;
}
