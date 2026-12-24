/** ق-501 — the sign-up form's words, its checks, and what happens when it is sent. */
import { useRef, useState } from "react";
import { useLocation } from "wouter";
import { useAct } from "@/hooks/useAct";
import { dashboardApi } from "@/lib/dashboard-api";
import type { Offer } from "@/lib/offer";
import {
  countWords,
  type Field,
  FIELDS,
  plainPhone,
  type Problems,
  problemsFrom,
  problemsIn,
  type Values,
} from "./checks";
import { useStoreLink } from "./use-store-link";

type Registered = { approvalStatus: string; store: { slug: string } };
const EMPTY = { storeName: "", ownerName: "", phone: "", email: "", password: "" };

/** A plan he chose on the home page, unless it is one he starts with anyway. */
export function planToAsk(offer: Offer, code: string | null) {
  const plan = offer.plans.find((one) => one.code === code);
  return !plan || plan.isDefault || plan.code === offer.trial?.planCode ? null : plan;
}

/** Asked in his own name, now that he is inside. Whether it arrived is told on the next page. */
async function askForPlan(planCode: string): Promise<boolean> {
  try {
    await dashboardApi("/api/merchant/subscription/upgrade-request", {
      method: "POST",
      body: JSON.stringify({ planCode }),
    });
    return true;
  } catch {
    return false;
  }
}

const register = (values: Values) =>
  dashboardApi<Registered>("/api/public/merchants/register", {
    method: "POST",
    body: JSON.stringify({
      ...values,
      phone: plainPhone(values.phone),
      email: values.email.trim(),
    }),
  });

export function useSignup(planCode: string | null) {
  const [typed, setTyped] = useState(EMPTY);
  const [problems, setProblems] = useState<Problems>({});
  const [failure, setFailure] = useState<string | null>(null);
  const [waiting, setWaiting] = useState<string | null>(null);
  const form = useRef<HTMLFormElement>(null);
  const link = useStoreLink(typed.storeName);
  const { busy, act } = useAct(setFailure);
  const [, navigate] = useLocation();
  const values: Values = { ...typed, storeSlug: link.slug };

  function type(field: Exclude<Field, "storeSlug">, words: string) {
    setTyped((now) => ({ ...now, [field]: words }));
    clear(field);
  }
  /** What was wrong with a box is forgotten once he writes in it again. */
  function clear(field: Field) {
    setProblems(({ [field]: _gone, ...rest }) => rest);
  }
  function refuse(found: Problems) {
    setProblems(found);
    const first = FIELDS.find((field) => found[field]);
    form.current?.querySelector<HTMLInputElement>(`[name="${first}"]`)?.focus();
  }

  async function send() {
    setFailure(null);
    const found = problemsIn(values, link.free === false);
    refuse(found);
    if (Object.keys(found).length > 0) return;
    await act(async () => {
      const made = await register(values).catch((error: unknown) => {
        const said = problemsFrom(error);
        if (!said) throw error;
        refuse(said);
        return null;
      });
      if (!made) return false;
      if (made.approvalStatus !== "approved") return setWaiting(made.store.slug);
      const asked = planCode ? `?plan=${planCode}&asked=${await askForPlan(planCode)}` : "";
      navigate(`/signup/ready/${encodeURIComponent(made.store.slug)}${asked}`, { replace: true });
    });
  }

  return {
    form,
    typed,
    type,
    link: { ...link, write: (words: string) => (link.write(words), clear("storeSlug")) },
    problems,
    notice: failure ?? countWords(problems),
    waiting,
    busy,
    send,
  };
}
