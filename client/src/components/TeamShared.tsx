/**
 * What the store team screen and the platform team screen share: the request
 * helper, its error type, and the per-permission override editor. They grew as
 * copies (StoreTeamManager first, PlatformTeamManager "mirroring its structure")
 * and the duplicates guard measured them drifting; phase 21 needed them apart
 * from their colours to convert either, so the common part lives here once.
 */
import { useState } from "react";
import { ShieldCheck } from "lucide-react";
import { Button } from "@/components/ui/button";

export type PermissionOverride = { permissionCode: string; effect: "allow" | "deny" };

export class TeamApiError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
    message: string
  ) {
    super(message);
  }
}

export async function teamApi<T>(url: string, init?: RequestInit): Promise<T> {
  const response = await fetch(url, {
    credentials: "same-origin",
    ...init,
    headers: { "content-type": "application/json", ...(init?.headers ?? {}) },
  });
  if (response.status === 204) return undefined as T;
  const body = await response.json().catch(() => null);
  if (!response.ok)
    throw new TeamApiError(
      response.status,
      body?.error?.code ?? "REQUEST_FAILED",
      body?.error?.message ?? "تعذر تنفيذ الطلب."
    );
  return body as T;
}

/** The message for an error, with a screen's own wording for the codes it knows. */
export function teamErrorText(error: unknown, known: Record<string, string>): string {
  if (error instanceof TeamApiError) {
    const own = Object.prototype.hasOwnProperty.call(known, error.code)
      ? known[error.code]
      : undefined;
    return own ?? `${error.message} (${error.code})`;
  }
  return error instanceof Error ? error.message : "خطأ غير متوقع.";
}

type Effect = "allow" | "deny";

export function PermissionOverridesEditor<Code extends string>({
  codes,
  labels,
  overrides,
  onSave,
  busy,
  testIdPrefix,
  saveClassName,
}: {
  codes: readonly Code[];
  labels: Record<Code, string>;
  overrides: readonly PermissionOverride[];
  onSave: (overrides: PermissionOverride[]) => Promise<void>;
  busy: boolean;
  /** "" for the store screen, "platform-" for the platform one — the tests' names. */
  testIdPrefix: string;
  saveClassName: string;
}) {
  // A plain record, not a Map: the root tsconfig targets ES5 and this stays
  // clear of iteration-protocol downleveling entirely.
  const initial: Record<string, Effect> = {};
  for (let index = 0; index < overrides.length; index += 1)
    initial[overrides[index].permissionCode] = overrides[index].effect;
  const [draft, setDraft] = useState<Record<string, Effect>>(initial);

  return (
    <div className="mt-3 rounded-2xl bg-codiq-surface-sunken p-4">
      <p className="mb-3 flex items-center gap-2 text-xs font-bold text-codiq-text-secondary">
        <ShieldCheck className="h-4 w-4 text-codiq-accent" /> استثناءات الصلاحيات (سماح/منع
        فوق الدور)
      </p>
      <div className="grid gap-2 sm:grid-cols-2">
        {codes.map((code) => (
          <label
            key={code}
            className="flex items-center justify-between gap-2 rounded-xl bg-codiq-surface px-3 py-2 text-xs font-semibold text-codiq-text-secondary shadow-sm"
          >
            <span>{labels[code]}</span>
            <select
              data-testid={`${testIdPrefix}override-${code}`}
              className="rounded-lg border border-codiq-border-strong bg-codiq-surface px-2 py-1 text-xs"
              value={draft[code] ?? "default"}
              onChange={(event) => {
                const next: Record<string, Effect> = { ...draft };
                if (event.target.value === "default") delete next[code];
                else next[code] = event.target.value as Effect;
                setDraft(next);
              }}
            >
              <option value="default">حسب الدور</option>
              <option value="allow">سماح</option>
              <option value="deny">منع</option>
            </select>
          </label>
        ))}
      </div>
      <Button
        size="sm"
        disabled={busy}
        data-testid={`${testIdPrefix}save-overrides`}
        className={saveClassName}
        onClick={() => {
          const chosen: PermissionOverride[] = [];
          for (let index = 0; index < codes.length; index += 1) {
            const effect = draft[codes[index]];
            if (effect) chosen.push({ permissionCode: codes[index], effect });
          }
          void onSave(chosen);
        }}
      >
        حفظ الاستثناءات
      </Button>
    </div>
  );
}
