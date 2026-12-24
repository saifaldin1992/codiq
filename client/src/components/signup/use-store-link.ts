/**
 * ق-501 — the store's link in the sign-up form. It is written from the store's name until the
 * merchant writes his own; one written for him that is taken gives way to a free one like it,
 * while his own stays as he wrote it with that one offered beside it.
 */
import { useEffect, useState } from "react";
import { STORE_SLUG_PATTERN } from "@shared/stores/slug";
import { slugFromName } from "@shared/stores/slug-from-name";
import { useLatestOnly } from "@/hooks/useLatestRequest";
import { usePausedWords } from "@/hooks/usePausedWords";
import { optional } from "@/lib/net";

type Answer = { slug: string; available: boolean; suggestion: string | null };

/** What the server says of the link once the typing pauses. */
function useAnswer(asked: string) {
  const [answer, setAnswer] = useState<Answer | null>(null);
  const latest = useLatestOnly();
  const paused = usePausedWords(asked);
  useEffect(() => {
    if (!STORE_SLUG_PATTERN.test(paused)) return;
    void latest(optional<Answer>(`/api/public/store-links/${encodeURIComponent(paused)}`)).then(
      setAnswer
    );
  }, [latest, paused]);
  return answer?.slug === asked ? answer : null;
}

export function useStoreLink(storeName: string) {
  const [own, setOwn] = useState<string | null>(null);
  const asked = own ?? slugFromName(storeName);
  const answer = useAnswer(asked);
  const givenWay = own === null && answer?.suggestion ? answer.suggestion : null;
  return {
    slug: givenWay ?? asked,
    /** Whether it is still the one written for him. */
    written: own === null,
    /** null until the server has answered for exactly this link. */
    free: answer ? answer.available || givenWay !== null : null,
    likeIt: own === null ? null : (answer?.suggestion ?? null),
    write: (typed: string) => setOwn(typed.trim().toLowerCase().replace(/\s+/g, "-")),
  };
}
export type StoreLink = ReturnType<typeof useStoreLink>;
