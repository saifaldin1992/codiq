/**
 * ق-562 — the mail of a week before a free store nobody uses goes out of sight: which store, since
 * when, the day it goes, what keeps it, and that nothing in it is lost.
 */
import { IDLE_STORE } from "../../../shared/plans/idle-store.js";
import { mailLayout } from "./mail-layout.js";
import { LOCALE } from "../../../shared/text/locale.js";

const day = new Intl.DateTimeFormat(LOCALE, { dateStyle: "long", timeZone: "UTC" });

export function idleStoreMessage(payload: Record<string, unknown>) {
  const { storeName, since, on } = payload as { storeName: string; since: string; on: string };
  const [from, until] = [since, on].map((one) => day.format(new Date(`${one}T00:00:00Z`)));
  return {
    subject: `متجرك «${storeName}» يختفي عن الزبائن يوم ${until}`,
    ...mailLayout([
      {
        kind: "line",
        text: `منذ ${from} لم يدخل أحد إلى لوحة متجرك «${storeName}»، ولم يصله طلب ولا بيعة كاشير.`,
      },
      {
        kind: "line",
        text: `إذا بقي كذلك فهو يختفي عن الزبائن يوم ${until}. دخول واحد منك أو من موظفك يبقيه ظاهراً.`,
        strong: `يوم ${until}`,
      },
      {
        kind: "line",
        text: "لا يُحذف منه شيء. وإذا اختفى يعود لحظة تدخل إليه، وكل ما فيه كما تركته.",
      },
      { kind: "button", label: "ادخل إلى متجرك", path: "/merchant/dashboard" },
      {
        kind: "foot",
        text: `هذا في الباقة المجانية وحدها، بعد ${IDLE_STORE.days} يوماً بلا دخول ولا طلب ولا بيعة.`,
      },
    ]),
  };
}
