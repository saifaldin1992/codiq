/** Phase 20B-1 — the prescription an order needs, uploaded after checkout (moved verbatim). */
import { useState } from "react";
import { FileHeart, UploadCloud } from "lucide-react";
import { FileField } from "@/components/ui/file-field";
import { Button } from "@/components/ui/button";
import { PrescriptionPicture } from "@/components/PrescriptionPicture";
import { t } from "@/i18n";
import { CustomerOrder, errorMessage, storefrontApi } from "@/lib/storefront-api";

// Phase 21-أ: theme tokens, so the night palette carries them too.
const prescriptionTones: Record<string, string> = {
  pending_upload: "border-codiq-border bg-codiq-warning-soft text-codiq-text",
  pending_review: "border-codiq-border bg-codiq-accent-soft text-codiq-text",
  approved: "border-codiq-border bg-codiq-success-soft text-codiq-text",
  rejected: "border-codiq-border bg-codiq-danger-soft text-codiq-text",
};
type PrescriptionState = "pending_upload" | "pending_review" | "approved" | "rejected";
const stateOf = (status: string): PrescriptionState =>
  status in prescriptionTones ? (status as PrescriptionState) : "pending_upload";

function UploadControls(props: {
  busy: boolean;
  file: File | null;
  onFile: (file: File | null) => void;
  onUpload: () => void;
}) {
  return (
    <div className="mt-4 flex flex-wrap items-center gap-3">
      <FileField
        aria-label={t("prescription.upload")}
        accept="image/jpeg,image/png,image/webp"
        data-testid="prescription-file-input"
        onChange={(event) => props.onFile(event.target.files?.[0] ?? null)}
      />
      <Button
        type="button"
        disabled={!props.file || props.busy}
        data-testid="prescription-upload-button"
        onClick={props.onUpload}
      >
        <UploadCloud className="ml-2 h-4 w-4" />
        {props.busy ? t("prescription.uploading") : t("prescription.upload")}
      </Button>
    </div>
  );
}

/** Phase 20B-1: post-order prescription upload — the checkout itself never touches files. */
export function PrescriptionSection({
  slug,
  order,
  onChanged,
}: {
  slug: string;
  order: CustomerOrder;
  onChanged: () => Promise<void>;
}) {
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  if (!order.prescriptionStatus) return null;
  const state = stateOf(order.prescriptionStatus);
  const canUpload =
    order.prescriptionStatus === "pending_upload" || order.prescriptionStatus === "rejected";
  const hasFile =
    order.prescriptionStatus === "pending_review" ||
    order.prescriptionStatus === "approved" ||
    order.prescriptionStatus === "rejected";
  async function upload() {
    if (!file || busy) return;
    setBusy(true);
    setError(null);
    try {
      await storefrontApi.uploadPrescription(slug, order.id, file);
      setFile(null);
      await onChanged();
    } catch (caught) {
      setError(errorMessage(caught));
    } finally {
      setBusy(false);
    }
  }
  return (
    <section
      data-testid="prescription-section"
      className={`rounded-[26px] border p-5 sm:p-6 ${prescriptionTones[state]}`}
    >
      <div className="flex items-center gap-2">
        <FileHeart className="h-5 w-5" />
        <h2 className="font-black">{t(`prescription.${state}.title`)}</h2>
      </div>
      <p className="mt-2 text-sm leading-6">{t(`prescription.${state}.detail`)}</p>
      {hasFile ? (
        <PrescriptionPicture
          src={storefrontApi.prescriptionUrl(slug, order.id)}
          alt={t("prescription.uploaded")}
          className="mt-4 max-h-64 rounded-2xl border border-white/60 object-contain"
        />
      ) : null}
      {canUpload ? (
        <UploadControls busy={busy} file={file} onFile={setFile} onUpload={() => void upload()} />
      ) : null}
      {error ? (
        <p role="alert" className="mt-3 text-xs font-bold">
          {error}
        </p>
      ) : null}
    </section>
  );
}
