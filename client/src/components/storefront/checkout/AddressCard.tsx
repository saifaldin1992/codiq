import { MapPin, Plus } from "lucide-react";
import { AddressForm } from "@/components/AddressForm";
import { LoadingState } from "@/components/StorefrontStates";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { t } from "@/i18n";
import { governorateLabel } from "@shared/geo/governorates";
import { heading } from "./look";
import type { OrderView } from "./sums";

/** Where the order goes: a saved address, or one typed here. */
export function AddressCard({ order }: { order: OrderView }) {
  const { digitalOnly, customer, guestMode, loadingAddresses, addresses } = order;
  const { showAddressForm, setShowAddressForm, setPageError } = order;
  // Not merely hidden: a field nobody sees would still be required.
  if (digitalOnly) return null;
  return (
    <Card as="section" look="lg line">
      <div className="flex items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <MapPin className="h-5 w-5 text-codiq-accent" />
          <h2 className={heading}>عنوان التسليم</h2>
        </div>
        {customer && addresses.length ? (
          <Button
            type="button"
            variant="ghost"
            size="sm"
            className="font-bold text-codiq-accent"
            onClick={() => {
              setShowAddressForm((visible) => !visible);
              setPageError(null);
            }}
          >
            <Plus className="ml-1 h-4 w-4" />
            {showAddressForm ? "استخدام عنوان محفوظ" : "عنوان جديد"}
          </Button>
        ) : null}
      </div>
      {guestMode || showAddressForm ? (
        <>
          <TypedAddress order={order} />
          {guestMode ? <OtherRecipient order={order} /> : null}
        </>
      ) : loadingAddresses ? (
        <div className="mt-5">
          <LoadingState label="جارٍ تحميل العناوين…" />
        </div>
      ) : addresses.length ? (
        <SavedAddresses order={order} />
      ) : (
        <div className="mt-5 rounded-2xl bg-codiq-surface-sunken p-4 text-sm leading-6 text-codiq-text-secondary">
          لا يوجد عنوان محفوظ. اختر «عنوان جديد» لإضافة عنوان التسليم.
        </div>
      )}
    </Card>
  );
}

function TypedAddress({ order }: { order: OrderView }) {
  const { draft, setDraft, guestMode, otherRecipient } = order;
  return (
    <div className="mt-5">
      <AddressForm
        idPrefix="checkout"
        draft={draft}
        onChange={setDraft}
        where={order}
        recipient={!guestMode ? "buyer" : otherRecipient ? "other" : "none"}
      />
    </div>
  );
}

/** ق-465: the two fields of a recipient who is not the buyer, only when he asks for them. */
function OtherRecipient({ order }: { order: OrderView }) {
  return (
    <label className="mt-4 flex items-center gap-2 text-sm font-bold text-codiq-text-secondary">
      <input
        type="checkbox"
        data-testid="other-recipient"
        checked={order.otherRecipient}
        onChange={(event) => order.setOtherRecipient(event.target.checked)}
        className="h-4 w-4 accent-codiq-accent"
      />
      {t("checkout.recipient.other")}
    </label>
  );
}

function SavedAddresses({
  order: { addresses, selectedAddressId, setSelectedAddressId },
}: {
  order: OrderView;
}) {
  return (
    <fieldset className="mt-5 space-y-3">
      <legend className="sr-only">اختر عنوان التسليم</legend>
      {addresses.map((address) => (
        <label
          key={address.id}
          className={`flex cursor-pointer gap-3 rounded-2xl border p-4 transition ${selectedAddressId === address.id ? "border-codiq-accent bg-codiq-canvas" : "border-codiq-border hover:border-codiq-border-strong"}`}
        >
          <input
            type="radio"
            name="address"
            value={address.id}
            checked={selectedAddressId === address.id}
            onChange={() => setSelectedAddressId(address.id)}
            className="mt-1 h-4 w-4 accent-codiq-accent"
          />
          <span className="min-w-0">
            <span className="flex items-center gap-2 font-black text-codiq-text">
              {address.recipientName}
              {address.isDefault ? (
                <Badge tone="accent" size="sm">
                  افتراضي
                </Badge>
              ) : null}
            </span>
            <span className="mt-1 block text-sm leading-6 text-codiq-text-muted">
              {address.fullAddress}، {address.city}، {governorateLabel(address.governorate)}
              {address.landmark ? ` — ${address.landmark}` : ""}
            </span>
            <span className="mt-1 block text-xs font-bold text-codiq-text-secondary" dir="ltr">
              {address.phoneContactNormalized}
            </span>
          </span>
        </label>
      ))}
    </fieldset>
  );
}
