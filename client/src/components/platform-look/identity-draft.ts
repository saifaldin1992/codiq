/** ق-508 — what the owner is trying before it is published, and the calls that publish it. */
import { useCallback, useEffect, useState } from "react";
import type { IdentityLook } from "@shared/platform/identity";
import { invalidatePlatformBrand } from "@/hooks/usePlatformBrand";
import { dashboardApi, dashboardFetch, failureText } from "@/lib/dashboard-api";

export type PictureName = "logo" | "icon";
type Picture = { url: string } | null;
export type Published = IdentityLook & { version: number } & Record<PictureName, Picture>;
export type IdentityVersion = IdentityLook & {
  version: number;
  ownLogo: boolean;
  authorLabel: string;
  publishedAt: string;
};
export type IdentityAdmin = { current: Published; versions: IdentityVersion[] };

/** A picture chosen here: a file not sent yet, or Codiq's own again; undefined leaves it. */
type Chosen = { file: File; url: string } | "default" | undefined;
export type Draft = { look: IdentityLook } & Record<PictureName, Chosen>;

const LOOK_FIELDS = ["accent", "live", "font", "buttons"] as const;
const lookOf = ({ accent, live, font, buttons }: IdentityLook): IdentityLook => ({
  ...{ accent, live, font, buttons },
});
export const sameLook = (a: IdentityLook, b: IdentityLook) =>
  LOOK_FIELDS.every((field) => a[field] === b[field]);

/** The picture as it would be seen: the chosen file, the published one, or Codiq's own (null). */
export function shownPicture(name: PictureName, draft: Draft, current: Published) {
  const chosen = draft[name];
  if (chosen === "default") return null;
  return chosen?.url ?? current[name]?.url ?? null;
}

const untouched = (current: Published): Draft => ({
  look: lookOf(current),
  logo: undefined,
  icon: undefined,
});

const changed = (draft: Draft, current: Published) =>
  !sameLook(draft.look, current) || draft.logo !== undefined || draft.icon !== undefined;

function formOf(draft: Draft) {
  const form = new FormData();
  for (const field of LOOK_FIELDS) form.append(field, draft.look[field]);
  for (const name of ["logo", "icon"] as const) {
    const chosen = draft[name];
    if (chosen) form.append(name, chosen === "default" ? chosen : chosen.file);
  }
  return form;
}

export function useIdentity() {
  const [admin, setAdmin] = useState<IdentityAdmin | null>(null);
  const [draft, setDraft] = useState<Draft | null>(null);
  const [unread, setUnread] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      const answer = await dashboardApi<IdentityAdmin>("/api/platform/look");
      setAdmin(answer);
      setDraft(untouched(answer.current));
      setUnread(null);
    } catch (cause) {
      setUnread(failureText(cause));
    }
  }, []);
  useEffect(() => void load(), [load]);
  const dirty = Boolean(admin && draft && changed(draft, admin.current));
  useEffect(() => {
    if (!dirty) return;
    const ask = (event: BeforeUnloadEvent) => event.preventDefault();
    window.addEventListener("beforeunload", ask);
    return () => window.removeEventListener("beforeunload", ask);
  }, [dirty]);
  const undo = () => admin && setDraft(untouched(admin.current));
  return { admin, draft, setDraft, unread, load, dirty, undo };
}

/** Publishes, then loads the page again: its head is what carries the look. */
export function usePublish(load: () => Promise<void>) {
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);
  const [failure, setFailure] = useState<string | null>(null);
  async function send(call: () => Promise<unknown>) {
    setBusy(true);
    setFailure(null);
    try {
      await call();
      setDone(true);
      invalidatePlatformBrand();
      await load(); // nothing is unsaved now, so the reload below asks nothing
      setTimeout(() => window.location.reload(), 900);
    } catch (cause) {
      setFailure(failureText(cause));
    } finally {
      setBusy(false);
    }
  }
  return {
    busy,
    done,
    failure,
    publish: (draft: Draft) =>
      send(() => dashboardFetch("/api/platform/look", { method: "POST", body: formOf(draft) })),
    restore: (version: number) =>
      send(() =>
        dashboardFetch(`/api/platform/look/versions/${version}/restore`, { method: "POST" })
      ),
  };
}
