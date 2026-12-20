/**
 * Ideas study ع-13 — «شهادات التجّار», the owner's list for the landing page. Each one is a
 * merchant's name, his store and what he said; it shows on the page only once published, and
 * with none published the page has no testimonials section at all. Twelve at most.
 */
import { useCallback, useEffect, useState } from "react";
import { MessageSquareQuote, Pencil, Trash2 } from "lucide-react";
import { Button } from "@/components/ui/button";
import { askDelete } from "@/components/ui/confirm-dialog";
import { t } from "@/i18n";
import { notifyDone } from "@/lib/notify";
import {
  deleteTestimonial,
  fetchTestimonials,
  saveTestimonial,
  type OwnerTestimonial,
  type TestimonialInput,
} from "@/lib/landing";

const INPUT =
  "w-full rounded-xl border border-codiq-border-strong bg-codiq-surface px-3 py-2 text-sm " +
  "text-codiq-text outline-none focus:border-codiq-accent";
const EMPTY: TestimonialInput = {
  authorName: "",
  storeName: "",
  quote: "",
  isPublished: false,
  sortOrder: 0,
};
const failed = (error: unknown) =>
  error instanceof Error ? error.message : t("testimonials.failed");

function useTestimonials() {
  const [list, setList] = useState<{ testimonials: OwnerTestimonial[]; max: number } | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setList(await fetchTestimonials());
    } catch (error) {
      setFailure(failed(error));
    }
  }, []);
  useEffect(() => {
    void load();
  }, [load]);
  const act = async (change: () => Promise<unknown>, done: string) => {
    setFailure(null);
    try {
      await change();
      notifyDone(done);
      await load();
      return true;
    } catch (error) {
      setFailure(failed(error));
      return false;
    }
  };
  return { list, failure, act };
}

function FormActions({
  published,
  onPublished,
  busy,
  onCancel,
}: {
  published: boolean;
  onPublished: (published: boolean) => void;
  busy: boolean;
  onCancel?: () => void;
}) {
  return (
    <div className="flex flex-wrap items-center gap-3">
      <label className="flex items-center gap-2 text-xs font-bold text-codiq-text">
        <input
          type="checkbox"
          data-testid="testimonial-published"
          checked={published}
          onChange={(event) => onPublished(event.target.checked)}
        />
        {t("testimonials.published")}
      </label>
      <Button type="submit" disabled={busy} data-testid="testimonial-save" className="ms-auto">
        {t("testimonials.save")}
      </Button>
      {onCancel ? (
        <Button type="button" variant="ghost" onClick={onCancel}>
          {t("testimonials.cancel")}
        </Button>
      ) : null}
    </div>
  );
}

function TestimonialForm({
  initial,
  onSave,
  onCancel,
}: {
  initial: TestimonialInput;
  onSave: (input: TestimonialInput) => Promise<boolean>;
  onCancel?: () => void;
}) {
  const [draft, setDraft] = useState(initial);
  const [busy, setBusy] = useState(false);
  const field = (key: "authorName" | "storeName", max: number) => (
    <input
      data-testid={`testimonial-${key}`}
      aria-label={t(`testimonials.${key}`)}
      placeholder={t(`testimonials.${key}`)}
      maxLength={max}
      required
      value={draft[key]}
      onChange={(event) => setDraft({ ...draft, [key]: event.target.value })}
      className={INPUT}
    />
  );
  return (
    <form
      className="grid gap-2 rounded-2xl bg-codiq-surface-sunken p-4"
      onSubmit={async (event) => {
        event.preventDefault();
        setBusy(true);
        if ((await onSave(draft)) && !onCancel) setDraft(EMPTY);
        setBusy(false);
      }}
    >
      <div className="grid gap-2 sm:grid-cols-2">
        {field("authorName", 60)}
        {field("storeName", 60)}
      </div>
      <textarea
        data-testid="testimonial-quote"
        aria-label={t("testimonials.quote")}
        placeholder={t("testimonials.quote")}
        minLength={10}
        maxLength={400}
        required
        rows={3}
        value={draft.quote}
        onChange={(event) => setDraft({ ...draft, quote: event.target.value })}
        className={INPUT}
      />
      <FormActions
        published={draft.isPublished}
        onPublished={(isPublished) => setDraft({ ...draft, isPublished })}
        busy={busy}
        onCancel={onCancel}
      />
    </form>
  );
}

type Act = ReturnType<typeof useTestimonials>["act"];

function TestimonialRow({ row, act }: { row: OwnerTestimonial; act: Act }) {
  const [editing, setEditing] = useState(false);
  if (editing)
    return (
      <li className="py-3">
        <TestimonialForm
          initial={row}
          onCancel={() => setEditing(false)}
          onSave={async (input) => {
            const done = await act(() => saveTestimonial(input, row.id), t("testimonials.saved"));
            if (done) setEditing(false);
            return done;
          }}
        />
      </li>
    );
  return (
    <li data-testid="testimonial-row" className="flex flex-wrap items-start gap-3 py-3">
      <div className="min-w-0 flex-1">
        <p className="text-sm text-codiq-text">«{row.quote}»</p>
        <p className="mt-1 text-xs text-codiq-text-muted">
          {row.authorName} · {row.storeName} ·{" "}
          {row.isPublished ? t("testimonials.isPublished") : t("testimonials.isDraft")}
        </p>
      </div>
      <Button size="sm" variant="outline" className="rounded-xl" onClick={() => setEditing(true)}>
        <Pencil className="ml-1 h-3.5 w-3.5" />
        {t("testimonials.edit")}
      </Button>
      <Button aria-label={t("fieldName.delete")}
        size="sm"
        variant="outline"
        className="rounded-xl text-codiq-danger"
        onClick={async () => {
          if (await askDelete(t("testimonials.confirmDelete")))
            void act(() => deleteTestimonial(row.id), t("testimonials.deleted"));
        }}
      >
        <Trash2 className="h-3.5 w-3.5" />
      </Button>
    </li>
  );
}

export function TestimonialsPanel() {
  const { list, failure, act } = useTestimonials();
  const full = list ? list.testimonials.length >= list.max : false;
  return (
    <section
      data-testid="platform-testimonials"
      className="space-y-4 rounded-[26px] border border-codiq-border bg-codiq-surface p-5 sm:p-6"
    >
      <header className="flex items-start gap-3">
        <MessageSquareQuote className="mt-1 h-5 w-5 text-codiq-accent" />
        <div>
          <h2 className="text-lg font-bold text-codiq-text">{t("testimonials.title")}</h2>
          <p className="text-sm text-codiq-text-secondary">{t("testimonials.intro")}</p>
        </div>
      </header>
      {failure ? (
        <p role="alert" className="text-sm font-bold text-codiq-danger">
          {failure}
        </p>
      ) : null}
      {full ? (
        <p className="text-xs text-codiq-text-muted">{t("testimonials.full")}</p>
      ) : (
        <TestimonialForm
          initial={EMPTY}
          onSave={(input) => act(() => saveTestimonial(input), t("testimonials.added"))}
        />
      )}
      {list && !list.testimonials.length ? (
        <p className="text-sm text-codiq-text-muted">{t("testimonials.empty")}</p>
      ) : null}
      <ul className="divide-y divide-codiq-border">
        {(list?.testimonials ?? []).map((row) => (
          <TestimonialRow key={row.id} row={row} act={act} />
        ))}
      </ul>
    </section>
  );
}
