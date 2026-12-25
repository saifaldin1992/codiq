/** ق-509 — the three pictures: the logo, the phone's icon and the cover. */
import { useRef } from "react";
import { Upload } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Chip } from "@/components/ui/chip";
import { arStoreLook as words } from "@/i18n/ar-store-look";
import { LogoTile } from "./LogoTile";
import type { Look, LookEditor, LookPicture } from "./look-draft";

type Props = { look: Look; setPicture: LookEditor["setPicture"] };

/** The button that opens the file picker; the field itself is out of sight. */
function Pick({ name, look, setPicture }: Props & { name: LookPicture }) {
  const field = useRef<HTMLInputElement>(null);
  return (
    <>
      <Button size="sm" onClick={() => field.current?.click()}>
        <Upload className="h-4 w-4" />
        {words[`${name}.${look[name] ? "change" : "add"}`]}
      </Button>
      <input
        ref={field}
        type="file"
        tabIndex={-1}
        aria-label={words[name]}
        accept="image/png,image/jpeg,image/webp"
        data-testid={`look-${name}-file`}
        className="sr-only"
        onChange={(event) => {
          const file = event.target.files?.[0];
          if (file) setPicture(name, file);
          event.target.value = "";
        }}
      />
    </>
  );
}

function Take({ name, look, setPicture }: Props & { name: "logo" | "cover" }) {
  if (!look[name]) return null;
  return (
    <Button
      size="sm"
      variant="outline"
      data-testid={`look-${name}-none`}
      onClick={() => setPicture(name, null)}
    >
      {words[`${name}.none`]}
    </Button>
  );
}

const Title = ({ name }: { name: LookPicture }) => (
  <div>
    <h2 className="text-lg font-bold text-codiq-text">{words[name]}</h2>
    <p className="text-sm leading-7 text-codiq-text-secondary">{words[`${name}Hint`]}</p>
  </div>
);

export function LogoCard(props: Props) {
  return (
    <Card as="section" look="xl" className="space-y-3" data-testid="look-logo">
      <Title name="logo" />
      <div className="flex flex-wrap items-center gap-3">
        {props.look.logo ? (
          <img
            src={props.look.logo}
            alt=""
            loading="eager"
            className="h-20 w-20 rounded-2xl border border-codiq-border bg-codiq-on-fill object-contain"
          />
        ) : (
          <LogoTile look={props.look} className="h-20 w-20 rounded-2xl text-3xl" />
        )}
        <Pick name="logo" {...props} />
        <Take name="logo" {...props} />
      </div>
      <p className="text-xs leading-6 text-codiq-text-secondary">{words.logoRule}</p>
    </Card>
  );
}

/** The merchant's own icon, or the one made from the logo and the colour. */
export function AppIcon({ look, className }: { look: Look; className: string }) {
  if (!look.icon) return <LogoTile look={look} className={className} />;
  return <img src={look.icon} alt="" loading="eager" className={`${className} object-contain`} />;
}

export function IconCard(props: Props) {
  return (
    <Card as="section" look="xl" className="space-y-3" data-testid="look-icon">
      <Title name="icon" />
      <div className="flex flex-wrap items-center gap-3">
        <AppIcon look={props.look} className="h-16 w-16 rounded-2xl text-2xl" />
        <Chip
          on={!props.look.icon}
          data-testid="look-icon-made"
          onClick={() => props.setPicture("icon", null)}
        >
          {words["icon.made"]}
        </Chip>
        <Pick name="icon" {...props} />
      </div>
    </Card>
  );
}

export function CoverCard(props: Props) {
  return (
    <Card as="section" look="xl" className="space-y-3" data-testid="look-cover">
      <Title name="cover" />
      <div className="grid h-32 place-items-center overflow-hidden rounded-2xl bg-codiq-canvas">
        {props.look.cover ? (
          <img
            src={props.look.cover}
            alt=""
            loading="eager"
            className="h-full w-full object-cover"
          />
        ) : (
          <span className="text-sm text-codiq-text-secondary">{words["cover.none"]}</span>
        )}
      </div>
      <div className="flex flex-wrap gap-2">
        <Pick name="cover" {...props} />
        <Take name="cover" {...props} />
      </div>
      <p className="text-xs leading-6 text-codiq-text-secondary">{words.coverSlides}</p>
    </Card>
  );
}
