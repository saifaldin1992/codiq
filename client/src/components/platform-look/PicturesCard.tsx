/** ق-508 — Codiq's logo and the browser's icon: a file of the owner's, or Codiq's own again. */
import { useEffect } from "react";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { FileField } from "@/components/ui/file-field";
import { arPlatformIdentity as words } from "@/i18n/ar-platform-identity";
import { shownPicture, type Draft, type PictureName, type Published } from "./identity-draft";

type Props = { draft: Draft; current: Published; setDraft: (draft: Draft) => void };

function Picture({ name, draft, current, setDraft }: Props & { name: PictureName }) {
  const shown = shownPicture(name, draft, current);
  const chosen = draft[name];
  const url = typeof chosen === "object" ? chosen.url : null;
  useEffect(() => () => void (url && URL.revokeObjectURL(url)), [url]);
  return (
    <div className="space-y-2" data-testid={`identity-${name}`}>
      <p className="text-sm font-bold text-codiq-text">{words[name]}</p>
      <div className="flex flex-wrap items-center gap-3">
        {shown ? (
          <img
            loading="eager"
            src={shown}
            alt=""
            className="h-12 max-w-32 rounded-lg object-contain"
          />
        ) : (
          <span className="text-sm text-codiq-text-secondary">{words.original}</span>
        )}
        <FileField
          accept="image/png,image/svg+xml"
          aria-label={`${words.upload}: ${words[name]}`}
          data-testid={`identity-${name}-file`}
          className="min-w-40 flex-1"
          onChange={(event) => {
            const file = event.target.files?.[0];
            if (file) setDraft({ ...draft, [name]: { file, url: URL.createObjectURL(file) } });
          }}
        />
        {shown ? (
          <Button
            variant="outline"
            size="sm"
            data-testid={`identity-${name}-original`}
            onClick={() => setDraft({ ...draft, [name]: current[name] ? "default" : undefined })}
          >
            {words.original}
          </Button>
        ) : null}
      </div>
    </div>
  );
}

export function PicturesCard(props: Props) {
  return (
    <Card as="section" look="xl" className="space-y-4">
      <h2 className="text-lg font-bold text-codiq-text">{words.pictures}</h2>
      <Picture name="logo" {...props} />
      <Picture name="icon" {...props} />
      <p className="text-xs leading-6 text-codiq-text-secondary">{words.picturesHint}</p>
    </Card>
  );
}
