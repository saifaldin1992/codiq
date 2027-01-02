import { useState } from "react";
import { useAct } from "@/hooks/useAct";

/** One act at a time on a card, and what came of it said on that card. */
export function usePlanActs() {
  const [failure, setFailure] = useState<string | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const { busy, act } = useAct(setFailure);
  const run = (work: () => Promise<string | false>) =>
    act(async () => {
      setFailure(null);
      setNotice(null);
      const done = await work();
      if (done) setNotice(done);
      return Boolean(done);
    });
  return { busy, failure, notice, run };
}
