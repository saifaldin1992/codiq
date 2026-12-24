import { Check } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { TextField } from "@/components/ui/field";
import { t } from "@/i18n";
import { cn } from "@/lib/utils";
import { FormBox } from "./FormBox";
import type { StoreLink } from "./use-store-link";

/** His link: written for him, marked free or taken as he types, with a free one offered. */
export function LinkBox({ link, problem }: { link: StoreLink; problem?: string }) {
  const { likeIt } = link;
  const taken = link.free === false;
  const free = link.free === true && !problem;
  return (
    <FormBox
      label={t("signup.storeSlug")}
      testId="signup-store-slug"
      hint={link.written && link.slug ? t("signup.hint.slugWritten") : t("signup.hint.slug")}
      problem={
        taken || problem ? (
          <>
            {taken ? t("signup.slug.taken") : problem}
            {likeIt ? (
              <>
                {" "}
                {t("signup.slug.try")}{" "}
                <Button
                  type="button"
                  variant="text"
                  data-testid="signup-slug-try"
                  onClick={() => link.write(likeIt)}
                >
                  <bdi dir="ltr">{likeIt}</bdi>
                </Button>
              </>
            ) : null}
          </>
        ) : undefined
      }
      field={({ className, ...wired }) => (
        <div className="relative">
          <TextField
            {...wired}
            name="storeSlug"
            data-testid="signup-store-slug"
            dir="ltr"
            autoCapitalize="none"
            autoComplete="off"
            spellCheck={false}
            value={link.slug}
            onChange={(event) => link.write(event.target.value)}
            className={cn(className, "pr-20")}
          />
          {free ? (
            <span className="pointer-events-none absolute inset-y-0 right-3 flex items-center">
              <Badge tone="success" data-testid="signup-slug-free">
                {t("signup.slug.free")}
                <Check className="h-3 w-3" strokeWidth={3} aria-hidden="true" />
              </Badge>
            </span>
          ) : null}
        </div>
      )}
    />
  );
}
