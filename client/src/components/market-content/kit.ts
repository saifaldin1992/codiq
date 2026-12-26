/** What the tabs of «محتوى السوق» share: how an act is reported, and removing a row. */
import { dashboardCall as call } from "@/lib/dashboard-api";

export const removeRow = (path: string, done: string, report: Report, load: () => unknown) =>
  call(`/api/platform/market/${path}`, { method: "DELETE" })
    .then(() => {
      report.ok(done);
      return load();
    })
    .catch((error: Error) => report.fail(error.message));

export type Report = { ok: (message: string) => void; fail: (message: string) => void };

/** The list with the row at `at` moved by `by` places. */
export function moved<T>(rows: T[], at: number, by: number): T[] {
  const next = [...rows];
  const [row] = next.splice(at, 1);
  next.splice(at + by, 0, row);
  return next;
}
