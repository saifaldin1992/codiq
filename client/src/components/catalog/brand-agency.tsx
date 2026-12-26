/**
 * ق-538 — under each of the store's brands: whether «وكيل معتمد» shows and until when, what became
 * of the last paper, and the form that sends one.
 */
import { useState, type FormEvent } from "react";
import { Stamp } from "lucide-react";
import { Button } from "@/components/ui/button";
import { DateField } from "@/components/ui/date-field";
import { FileField } from "@/components/ui/file-field";
import { Notice } from "@/components/ui/notice";
import { useAct } from "@/hooks/useAct";
import { arBrandAgency as words } from "@/i18n/ar-brand-agency";
import { baghdadToday, dayForDisplay } from "@/lib/baghdad-time";
import { day } from "@/lib/locale";
import { notifyDone } from "@/lib/notify";
import { sendAgencyPaper, type StoreBrand } from "@/lib/store-brands";

const LABEL = "grid gap-1 text-xs font-bold text-codiq-text-muted";

/** What there is to say of the last paper, when the badge itself does not say it. */
function lastPaper({ badge, lastPaper: paper }: StoreBrand["agency"]) {
  if (!paper) return null;
  if (paper.status === "pending") return words.waiting.replace("{date}", day(paper.sentAt));
  if (paper.status !== "approved") return words[paper.status].replace("{note}", paper.note ?? "");
  if (badge) return null;
  return paper.endsOn < baghdadToday()
    ? words.ended.replace("{date}", day(dayForDisplay(paper.endsOn)))
    : words.renamed.replace("{name}", paper.brandName);
}

type FormProps = { storeBase: string; brandId: string; onSent: () => void; onClose: () => void };

function PaperForm({ storeBase, brandId, onSent, onClose }: FormProps) {
  const [image, setImage] = useState<File | null>(null);
  const [endsOn, setEndsOn] = useState("");
  const [failure, setFailure] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const send = async (event: FormEvent) => {
    event.preventDefault();
    if (!image) return;
    if (await act(() => sendAgencyPaper(storeBase, brandId, { image, endsOn }))) onSent();
  };
  return (
    <form className="mt-2 grid gap-3 sm:grid-cols-2" onSubmit={(event) => void send(event)}>
      <label className={LABEL}>
        {words.image}
        <FileField
          data-testid="agency-image"
          accept="image/jpeg,image/png,image/webp"
          onChange={(event) => setImage(event.target.files?.[0] ?? null)}
        />
      </label>
      <label className={LABEL}>
        {words.endsOn}
        <DateField
          type="date"
          required
          min={baghdadToday()}
          data-testid="agency-ends"
          value={endsOn}
          onChange={(event) => setEndsOn(event.target.value)}
        />
      </label>
      <p className="text-xs leading-6 text-codiq-text-muted sm:col-span-2">{words.privacy}</p>
      <Notice tone="danger">{failure}</Notice>
      <div className="flex gap-2 sm:col-span-2">
        <Button type="submit" size="sm" data-testid="agency-send" disabled={!image || busy}>
          {words.send}
        </Button>
        <Button type="button" size="sm" variant="ghost" onClick={onClose}>
          {words.cancel}
        </Button>
      </div>
    </form>
  );
}

type Props = { brand: StoreBrand; storeBase: string; onSent: () => void };

export function BrandAgency({ brand, storeBase, onSent }: Props) {
  const [open, setOpen] = useState(false);
  const { badge, lastPaper: paper } = brand.agency;
  const said = lastPaper(brand.agency);
  return (
    <div className="mt-1 space-y-1 text-xs" data-testid="brand-agency">
      {badge ? (
        <p className="flex items-center gap-1 text-codiq-success">
          <Stamp className="h-4 w-4 shrink-0" aria-hidden />
          {words.shows.replace("{date}", day(dayForDisplay(badge.endsOn)))}
        </p>
      ) : null}
      {said ? <p className="text-codiq-text-secondary">{said}</p> : null}
      {open ? (
        <PaperForm
          storeBase={storeBase}
          brandId={brand.id}
          onClose={() => setOpen(false)}
          onSent={() => {
            setOpen(false);
            notifyDone(words.sent);
            onSent();
          }}
        />
      ) : paper?.status === "pending" ? null : (
        <Button
          variant="text"
          type="button"
          data-testid="agency-open"
          onClick={() => setOpen(true)}
        >
          {paper ? words.again : words.ask}
        </Button>
      )}
    </div>
  );
}
