/** ق-509 — the look a merchant is trying, and the one save that puts it everywhere. */
import { useCallback, useEffect, useState } from "react";
import type { StoreFont } from "@shared/storefront/theme";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import { dashboardApi, dashboardFetch, failureText } from "@/lib/dashboard-api";
import { notifyDone } from "@/lib/notify";

export type LookPicture = "logo" | "icon" | "cover";
const PICTURES: LookPicture[] = ["logo", "icon", "cover"];
/** What is saved: the addresses of the pictures, or null for none. */
type Saved = Record<LookPicture, string | null> & {
  name: string;
  headline: string | null;
  accent: string | null;
  font: StoreFont;
};
/** What is on the screen; `files` holds the pictures not sent yet. */
export type Look = Saved & { files: Partial<Record<LookPicture, File>> };

const draftOf = (saved: Saved): Look => ({ ...saved, files: {} });

function formOf(draft: Look, saved: Saved) {
  const form = new FormData();
  if (draft.accent !== saved.accent) form.append("accent", draft.accent ?? "default");
  if (draft.font !== saved.font) form.append("font", draft.font);
  for (const name of PICTURES) {
    const file = draft.files[name];
    if (file) form.append(name, file);
    else if (draft[name] !== saved[name]) form.append(name, "none");
  }
  return form;
}

const isDirty = (draft: Look, saved: Saved) => !formOf(draft, saved).entries().next().done;

/** Asks before the tab is closed on a look that was not saved. */
function useLeaveQuestion(dirty: boolean) {
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
}

export function useStoreLook(storeSlug: string) {
  const url = `/api/merchant/stores/${encodeURIComponent(storeSlug)}/look`;
  const [saved, setSaved] = useState<Saved | null>(null);
  const [draft, setDraft] = useState<Look | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const accept = (answer: Saved) => {
    setSaved(answer);
    setDraft(draftOf(answer));
  };
  const load = useCallback(async () => {
    setUnread(null);
    try {
      accept(await dashboardApi<Saved>(url));
    } catch (cause) {
      setUnread(failureText(cause));
    }
  }, [url]);
  useEffect(() => void load(), [load]);
  const dirty = Boolean(saved && draft && isDirty(draft, saved));
  useLeaveQuestion(dirty);

  async function save() {
    if (!saved || !draft) return;
    setBusy(true);
    setFailure(null);
    try {
      accept(await dashboardFetch<Saved>(url, { method: "POST", body: formOf(draft, saved) }));
      notifyDone(words.saved);
    } catch (cause) {
      setFailure(failureText(cause));
    } finally {
      setBusy(false);
    }
  }
  const change = (part: Partial<Look>) => setDraft((now) => now && { ...now, ...part });
  /** A file to show at once and send with the save; null takes the picture away. */
  const setPicture = (name: LookPicture, file: File | null) =>
    setDraft((now) => {
      if (!now) return now;
      const files = { ...now.files, [name]: file ?? undefined };
      return { ...now, files, [name]: file && URL.createObjectURL(file) };
    });
  const undo = () => {
    setFailure(null);
    if (saved) setDraft(draftOf(saved));
  };
  return { draft, unread, load, dirty, busy, failure, save, undo, change, setPicture };
}
export type LookEditor = ReturnType<typeof useStoreLook>;
