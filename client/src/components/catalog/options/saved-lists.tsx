/**
 * ق-531 — the merchant's own lists of sizes and colours, around the picking itself: a press adds
 * one, and what is picked now is kept under a name. The same name again changes that list; the
 * products made from it stay as they are.
 */
import { type ReactNode, useCallback, useEffect, useState } from "react";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { askConfirm } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { t } from "@/i18n";
import { dashboardApi, failureText } from "@/lib/dashboard-api";
import { useMay } from "@/lib/may";
import { notifyDone } from "@/lib/notify";
import { Input } from "../shared";
import { type Colour, type Options, rowsOf } from "./combinations";

type List = { id: string; name: string; sizes: string[]; colours: Colour[] };
type Props = { base: string; options: Options; onChange: (options: Options) => void };

function withList(options: Options, list: List): Options {
  const has = new Set(options.colours.map(({ name }) => name));
  return {
    ...options,
    sizes: Array.from(new Set([...options.sizes, ...list.sizes])),
    colours: [...options.colours, ...list.colours.filter(({ name }) => !has.has(name))],
  };
}

function useLists(url: string) {
  const [lists, setLists] = useState<List[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setLists((await dashboardApi<{ lists: List[] }>(url)).lists);
    } catch (error) {
      setFailure(failureText(error));
    }
  }, [url]);
  useEffect(() => {
    void load();
  }, [load]);
  /** True once it is done and the lists are read again. */
  const send = async (to: string, init: RequestInit) => {
    setFailure(null);
    try {
      await dashboardApi(to, init);
      await load();
      return true;
    } catch (error) {
      setFailure(failureText(error));
      return false;
    }
  };
  return { lists, failure, send };
}

function KeepList(props: { first: string; onKeep: (name: string) => Promise<boolean> }) {
  const [name, setName] = useState<string | null>(null);
  if (name === null)
    return (
      <Button type="button" variant="outline" onClick={() => setName(props.first)}>
        {t("lists.keep")}
      </Button>
    );
  const keep = async () => {
    if (await props.onKeep(name.trim())) setName(null);
  };
  return (
    <div className="flex items-end gap-2">
      <div className="min-w-0 flex-1">
        <Input
          label={t("lists.name")}
          maxLength={40}
          value={name}
          onChange={(event) => setName(event.target.value)}
        />
      </div>
      <Button type="button" disabled={!name.trim()} onClick={() => void keep()}>
        {t("lists.save")}
      </Button>
    </div>
  );
}

export function SavedLists({ base, options, onChange, children }: Props & { children: ReactNode }) {
  const { lists, failure, send } = useLists(`${base}/option-lists`);
  const [last, setLast] = useState<string | null>(null);
  const mayKeep = useMay()("catalog.products.update");
  const picked = lists.find(({ id }) => id === last);
  const add = (list: List) => {
    setLast(list.id);
    onChange(withList(options, list));
  };
  const keep = async (name: string) => {
    if (lists.some((list) => list.name === name)) {
      const detail = t("lists.changeDetail");
      if (!(await askConfirm(t("lists.changeAsk", { name }), { detail }))) return false;
    }
    const { sizes, colours } = options;
    const body = JSON.stringify({ name, sizes, colours });
    const done = await send(`${base}/option-lists`, { method: "PUT", body });
    if (done) notifyDone(t("lists.kept"));
    return done;
  };
  const remove = async ({ id, name }: List) => {
    const detail = t("lists.removeDetail");
    if (await askConfirm(t("lists.removeAsk", { name }), { detail }))
      await send(`${base}/option-lists/${id}`, { method: "DELETE" });
  };
  return (
    <div className="space-y-4">
      {lists.length ? (
        <div role="group" aria-label={t("lists.title")} className="space-y-2">
          <p className="text-sm font-bold text-codiq-text">{t("lists.title")}</p>
          <div className="flex flex-wrap gap-2">
            {lists.map((list) => (
              <Chip
                key={list.id}
                on={list.id === last}
                className="min-h-10 px-4 text-sm"
                onClick={() => add(list)}
              >
                {list.name}
              </Chip>
            ))}
          </div>
        </div>
      ) : null}
      {children}
      <Notice tone="danger">{failure}</Notice>
      {mayKeep && rowsOf(options).length ? (
        <KeepList key={last} first={picked?.name ?? ""} onKeep={keep} />
      ) : null}
      {mayKeep && picked ? (
        <Button type="button" variant="ghost" onClick={() => void remove(picked)}>
          {t("lists.remove", { name: picked.name })}
        </Button>
      ) : null}
    </div>
  );
}
