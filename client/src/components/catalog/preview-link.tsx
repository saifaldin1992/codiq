/**
 * ق-281 — «رابط معاينة»: a 24-hour link to a product shoppers cannot see yet. The merchant
 * sends it to whoever should look first; the page it opens shows the product in the store's
 * own frame, with no way to buy. The token is shown once — asking again mints a new link.
 */
import { t } from "@/i18n";
import { useState } from "react";
import { Copy, Eye } from "lucide-react";
import { Button } from "@/components/ui/button";
import { type Product, api } from "./shared";
import { LOCALE } from "@/lib/locale";
import { copyAndNotify } from "@/lib/notify";
import { TextField } from "@/components/ui/field";

type MintedLink = { path: string; expiresAt: string };

const until = new Intl.DateTimeFormat(LOCALE, {
  weekday: "long",
  hour: "numeric",
  minute: "2-digit",
});

function MintedLinkBox(props: {
  url: string;
  expiresAt: string;
  sku: string;
  onCopy: () => Promise<void>;
}) {
  const { url, expiresAt, sku, onCopy } = props;
  return (
    <div className="rounded-xl bg-codiq-accent-soft p-3 text-xs">
      <p className="text-codiq-text-muted">
        يرى من يفتحه المنتج كما سيراه الزبائن، دون أن يستطيع شراءه. يعمل حتّى{" "}
        {until.format(new Date(expiresAt))}.
      </p>
      <div className="mt-2 flex items-center gap-2">
        <TextField
          aria-label={t("fieldName.previewUrl")}
          readOnly
          dir="ltr"
          value={url}
          data-testid={`product-preview-url-${sku}`}
          onFocus={(event) => event.currentTarget.select()}
          fieldSize="sm"
          className="min-w-0 flex-1"
        />
        <Button type="button" variant="outline" size="sm" onClick={() => void onCopy()}>
          <Copy className="ml-1 h-3.5 w-3.5" />
          نسخ
        </Button>
      </div>
    </div>
  );
}

export function PreviewLink({ base, product }: { base: string; product: Product }) {
  const [link, setLink] = useState<MintedLink | null>(null);
  const [notice, setNotice] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  async function mint() {
    setBusy(true);
    setNotice(null);
    try {
      setLink(
        await api<MintedLink>(`${base}/products/${product.id}/preview-links`, { method: "POST" })
      );
    } catch (error) {
      setNotice(error instanceof Error ? error.message : "تعذّر إنشاء رابط المعاينة.");
    } finally {
      setBusy(false);
    }
  }
  const url = link ? `${window.location.origin}${link.path}` : "";
  // Absent over plain http, and a browser may refuse it: the link stays on screen to copy.
  const copy = async () => void (await copyAndNotify(url));
  return (
    <div className="mt-3 space-y-2">
      <Button
        type="button"
        variant="outline"
        size="sm"
        data-testid={`product-preview-${product.sku}`}
        disabled={busy}
        onClick={() => void mint()}
      >
        <Eye className="ml-1 h-3.5 w-3.5" />
        {link ? "رابط معاينة جديد" : "رابط معاينة"}
      </Button>
      {link ? (
        <MintedLinkBox url={url} expiresAt={link.expiresAt} sku={product.sku} onCopy={copy} />
      ) : null}
      {notice ? <p className="text-xs text-codiq-text-muted">{notice}</p> : null}
    </div>
  );
}
