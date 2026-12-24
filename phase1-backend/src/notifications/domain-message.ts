/** ق-419 — the mails about a store's own domain: a record went missing, and the name was let go. */
import { baghdadDay } from "../services/store-traffic.service.js";

export const DOMAIN_EVENTS: readonly string[] = ["store.domain_failing", "store.domain_released"];

type LinkLine = (prefix: string, path: unknown) => string;
type DnsRecord = { type?: string; name?: string; value?: string };

export function domainMessage(
  eventType: string,
  storeName: string,
  payload: Record<string, unknown>,
  linkLine: LinkLine
) {
  const hostname = String(payload.hostname ?? "");
  const settings = linkLine("شاشة «دومينك الخاصّ»:", payload.settingsPath);
  if (eventType === "store.domain_failing") {
    const record = (payload.record ?? {}) as DnsRecord;
    const until = baghdadDay(new Date(String(payload.until)));
    return {
      subject: `سجلّ ناقص في دومين متجرك ${hostname}`,
      body:
        `لم نجد سجلّ ${record.type} الذي يربط ${hostname} بمتجر ${storeName}.` +
        `\n\nأضفه عند مزوّد دومينك كما هو:` +
        `\nالنوع: ${record.type}\nالاسم: ${record.name}\nالقيمة: ${record.value}` +
        `\n\nإن لم يرجع قبل ${until}، ينفصل الدومين عن متجرك.` +
        " متجرك يبقى مفتوحاً على عنوانه في المنصّة." +
        settings,
    };
  }
  const why =
    payload.why === "moved"
      ? `أثبت متجر آخر في المنصّة أن ${hostname} له، ولم نعد نجد سجلّك فيه.`
      : `بقي سجلّ من سجلّي ${hostname} ناقصاً أسبوعاً.`;
  return {
    subject: `انفصل ${hostname} عن متجرك`,
    body:
      `${why} لذلك لم يعد ${hostname} يفتح ${storeName}.` +
      linkLine("متجرك مفتوح على عنوانه في المنصّة:", payload.storePath) +
      `\n\nلتربطه من جديد، احذفه من الشاشة ثم أضفه وضع السجلّين.` +
      settings,
  };
}
