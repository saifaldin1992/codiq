/** ق-530 — picking a product's sizes and colours: the usual ones at a press, and any other. */
import { type ReactNode, useId, useState } from "react";
import { SwatchDot } from "@/components/variants/swatch";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { type Colour, colours, type Options, SIZES } from "./combinations";

type Props = { options: Options; onChange: (options: Options) => void };

function Another(props: { label: string; testId: string; onAdd: (name: string) => void }) {
  const [name, setName] = useState("");
  const id = useId();
  const add = () => {
    if (!name.trim()) return;
    props.onAdd(name.trim());
    setName("");
  };
  return (
    <div className="flex items-end gap-2">
      <label htmlFor={id} className="min-w-0 flex-1 text-xs font-bold text-codiq-text-secondary">
        <span className="mb-1.5 block">{props.label}</span>
        <TextField
          id={id}
          value={name}
          maxLength={40}
          data-testid={props.testId}
          onChange={(event) => setName(event.target.value)}
          onKeyDown={(event) => {
            if (event.key !== "Enter") return;
            event.preventDefault(); // Enter adds it; it never saves the product
            add();
          }}
        />
      </label>
      <Button type="button" variant="outline" disabled={!name.trim()} onClick={add}>
        {t("options.add")}
      </Button>
    </div>
  );
}

function Group({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div role="group" aria-label={title} className="space-y-2">
      <p className="text-sm font-bold text-codiq-text">{title}</p>
      <div className="flex flex-wrap gap-2">{children}</div>
    </div>
  );
}

const CHIP = "min-h-10 px-4 text-sm";
const unique = (names: string[]) => Array.from(new Set(names));

function Sizes({ options, onChange }: Props) {
  const { sizes } = options;
  const put = (next: string[]) => onChange({ ...options, sizes: unique(next) });
  return (
    <>
      <Group title={t("options.sizes")}>
        {unique([...SIZES, ...sizes]).map((size) => {
          const on = sizes.includes(size);
          const next = on ? sizes.filter((other) => other !== size) : [...sizes, size];
          return (
            <Chip key={size} on={on} className={CHIP} onClick={() => put(next)}>
              {size}
            </Chip>
          );
        })}
      </Group>
      <Another
        label={t("options.otherSize")}
        testId="option-other-size"
        onAdd={(size) => put([...sizes, size])}
      />
    </>
  );
}

function Colours({ options, onChange }: Props) {
  const picked = options.colours;
  const has = (name: string) => picked.some((colour) => colour.name === name);
  const put = (next: Colour[]) => onChange({ ...options, colours: next });
  const usual = colours();
  const own = picked.filter(({ name }) => !usual.some((colour) => colour.name === name));
  const add = (name: string) => {
    if (has(name)) return;
    put([...picked, usual.find((colour) => colour.name === name) ?? { name, swatch: null }]);
  };
  return (
    <>
      <Group title={t("options.colours")}>
        {[...usual, ...own].map((colour) => (
          <Chip
            key={colour.name}
            on={has(colour.name)}
            className={CHIP}
            onClick={() =>
              has(colour.name)
                ? put(picked.filter(({ name }) => name !== colour.name))
                : put([...picked, colour])
            }
          >
            <SwatchDot color={colour.swatch} />
            {colour.name}
          </Chip>
        ))}
      </Group>
      <Another label={t("options.otherColour")} testId="option-other-colour" onAdd={add} />
    </>
  );
}

export function PickOptions(props: Props) {
  return (
    <div className="space-y-4">
      <Sizes {...props} />
      <Colours {...props} />
    </div>
  );
}
