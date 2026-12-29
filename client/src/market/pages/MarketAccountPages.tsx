/**
 * حسابي — the account menu (signing in is MarketSignInPages.tsx), «بياناتي» and the
 * delivery addresses; orders, tickets, coupons and favourites join it in their phases.
 */
import { LegalLinks } from "@/components/legal/LegalLinks";
import { PartnerLinkCard } from "./MarketPartnerPages";
import { DeleteMarketAccount } from "./DeleteMarketAccount";
import { useEffect, useState } from "react";
import { Link, useLocation } from "wouter";
import {
  Bell,
  Camera,
  Crown,
  Sparkles,
  Clapperboard,
  Copy,
  Crosshair,
  Heart,
  LifeBuoy,
  LoaderCircle,
  LogOut,
  MapPin,
  MessageCircle,
  Package,
  Plus,
  Star,
  ThumbsUp,
  Ticket,
  UserRound,
} from "lucide-react";
import {
  accountCall,
  displayPhone,
  setShopper,
  signOut,
  useShopper,
  type Shopper,
} from "../market-shopper";
import { loadMarketGeography, marketGet, type MarketGeography } from "../market-api";
import { writeMarketLocation } from "../market-location";
import { LANDMARK_MAX, LANDMARK_MIN } from "@shared/storefront/landmark";
import { EmailConfirmBanner, MarketSignIn } from "./MarketSignInPages";
import { askDelete, askFirst } from "@/components/ui/confirm-dialog";
import { Notice } from "@/components/ui/notice";
import { copyAndNotify } from "@/lib/notify";
import { LoadingLine } from "@/components/ui/loading-line";
import type { Address } from "./market-account-types";
import { Back, MenuLink, Problem } from "./account-parts";
import { IconTile } from "@/components/ui/icon-tile";
import { SelectField, TextField } from "@/components/ui/field";
import { Badge } from "@/components/ui/badge";
import { PendingEmailChange, usePendingEmailChange } from "@/components/PendingEmailChange";
import { Card } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { Chip } from "@/components/ui/chip";
import { DeleteButton } from "@/components/ui/icon-button";

// ── sign-in: phone + password (MarketSignInPages.tsx) ─────────────────────────

export { MarketSignIn };

// ── the account menu ─────────────────────────────────────────────────────────

export function MarketAccountPage() {
  const { status, shopper } = useShopper();
  if (status === "loading")
    return (
      <LoadingLine className="py-10 text-center" />
    );
  if (!shopper)
    return (
      <div className="space-y-4" data-testid="market-account">
        <MarketSignIn />
      </div>
    );
  const copy = () => copyAndNotify(shopper.publicId, "نُسخ رقم الحساب.");
  return (
    <div className="space-y-4" data-testid="market-account">
      <Card as="section" look="md" className="flex items-center gap-3">
        {shopper.avatarUrl ? (
          <img
            loading="eager"
            src={shopper.avatarUrl}
            alt=""
            className="h-14 w-14 rounded-full object-cover"
          />
        ) : (
          <IconTile icon={UserRound} size="lg" className="rounded-full" />
        )}
        <div className="min-w-0 flex-1">
          <p
            className="truncate text-base font-black text-codiq-text"
            data-testid="market-account-name"
          >
            {shopper.fullName ?? "أهلاً بك"}
          </p>
          <p className="text-xs text-codiq-text-muted" dir="ltr">
            {displayPhone(shopper.phone)}
          </p>
        </div>
        <Button
          variant="tertiary"
          size="xs"
          type="button"
          onClick={() => void copy()}
          aria-label="نسخ رقم الحساب"
        >
          <Copy className="h-3 w-3" /> {shopper.publicId}
        </Button>
      </Card>
      <EmailConfirmBanner />
      <PartnerLinkCard />
      <nav className="divide-y divide-codiq-border overflow-hidden rounded-[26px] bg-codiq-surface shadow-sm">
        <MenuLink
          href="/orders"
          icon={Package}
          label="طلباتي"
          testId="market-account-orders-link"
        />
        <MenuLink
          href="/ratings"
          icon={Star}
          label="تقييماتي"
          testId="market-account-ratings-link"
        />
        <MenuLink
          href="/favourites"
          icon={Heart}
          label="المفضلة"
          testId="market-account-favourites-link"
        />
        <MenuLink
          href="/coupons?tab=active"
          icon={Ticket}
          label="كوبوناتي"
          testId="market-account-coupons-link"
        />
        <MenuLink href="/points" icon={Crown} label="نقاطي" testId="market-account-points-link" />
        <MenuLink
          href="/wheel"
          icon={Sparkles}
          label="عجلة الجوائز"
          testId="market-account-wheel-link"
        />
        <MenuLink
          href="/reels"
          icon={Clapperboard}
          label="ريلز"
          testId="market-account-reels-link"
        />
        <MenuLink
          href="/notifications"
          icon={Bell}
          label="الإشعارات"
          testId="market-account-notifications-link"
        />
        <MenuLink
          href="/account/info"
          icon={UserRound}
          label="بياناتي"
          testId="market-account-info-link"
        />
        <MenuLink
          href="/account/addresses"
          icon={MapPin}
          label="العناوين"
          testId="market-account-addresses-link"
        />
      </nav>
      <nav className="divide-y divide-codiq-border overflow-hidden rounded-[26px] bg-codiq-surface shadow-sm">
        <MenuLink
          href="/tickets"
          icon={Ticket}
          label="تذاكر الدعم"
          testId="market-account-tickets-link"
        />
        <MenuLink
          href="/help"
          icon={LifeBuoy}
          label="المساعدة والأسئلة الشائعة"
          testId="market-account-help-link"
        />
        <MenuLink
          href="/help/contact"
          icon={MessageCircle}
          label="تواصل معنا"
          testId="market-account-contact-link"
        />
        <MenuLink
          href="/feedback"
          icon={ThumbsUp}
          label="قيّم التطبيق"
          testId="market-account-feedback-link"
        />
      </nav>
      <LegalLinks className="justify-center text-xs text-codiq-text-muted" />
      <Button
        variant="outline"
        size="lg"
        type="button"
        onClick={() => void signOut()}
        className="w-full text-codiq-danger"
        data-testid="market-sign-out"
      >
        <LogOut className="h-4 w-4" /> تسجيل الخروج
      </Button>
    </div>
  );
}

const useSignedIn = useShopper;

// ── بياناتي ──────────────────────────────────────────────────────────────────

export function MarketAccountInfoPage() {
  const { status, shopper } = useSignedIn();
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  return (
    <div className="space-y-4">
      <AccountInfoForm key={shopper.id} shopper={shopper} />
      <DeleteMarketAccount hasPassword={shopper.hasPassword} />
    </div>
  );
}

type CategoryNode = { id: number; slug: string; name: string; children: CategoryNode[] };

/**
 * The draft starts FROM the account, in the first render — never filled in afterwards by an
 * effect: an edit made before such an effect ran spread an empty copy, so the save went out
 * with no email and was refused (CI on 47aaf9d). Every edit also updates the latest draft.
 */
function AccountInfoForm({ shopper }: { shopper: Shopper }) {
  const [draft, setDraft] = useState(() => ({
    fullName: shopper.fullName ?? "",
    email: shopper.email ?? "",
    gender: (shopper.gender ?? "") as "" | "male" | "female",
    interests: shopper.interests,
  }));
  const [categories, setCategories] = useState<CategoryNode[]>([]);
  const [failure, setFailure] = useState<string | null>(null);
  const [saved, setSaved] = useState(false);
  const [busy, setBusy] = useState(false);
  const change = usePendingEmailChange(accountCall, "/api/market/me/email-change");
  useEffect(() => {
    marketGet<{ categories: CategoryNode[] }>("/api/market/categories")
      .then((body) => setCategories(body.categories))
      .catch(() => undefined);
  }, []);
  const save = async () => {
    setBusy(true);
    setFailure(null);
    setSaved(false);
    try {
      const result = await accountCall<{ shopper: Shopper }>("/api/market/me", {
        method: "PUT",
        body: JSON.stringify({
          fullName: draft.fullName.trim() || null,
          email: draft.email.trim() || null,
          gender: draft.gender || null,
          interests: draft.interests,
        }),
      });
      setShopper(result.shopper);
      // A confirmed address stays until both mailboxes agree: the field says what he has now.
      setDraft((now) => ({ ...now, email: result.shopper.email ?? "" }));
      await change.reload();
      setSaved(true);
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const upload = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setFailure("حجم الصورة كبير، الحدّ الأقصى ٥ ميغابايت");
      return;
    }
    const form = new FormData();
    form.append("image", file);
    try {
      setShopper(
        (
          await accountCall<{ shopper: Shopper }>("/api/market/me/avatar", {
            method: "POST",
            body: form,
          })
        ).shopper
      );
    } catch (error) {
      setFailure((error as Error).message);
    }
  };
  const removePicture = async () => {
    try {
      setShopper(
        (await accountCall<{ shopper: Shopper }>("/api/market/me/avatar", { method: "DELETE" }))
          .shopper
      );
    } catch (error) {
      setFailure((error as Error).message);
    }
  };
  const toggle = (id: number) =>
    setDraft((now) => ({
      ...now,
      interests: now.interests.includes(id)
        ? now.interests.filter((other) => other !== id)
        : [...now.interests, id],
    }));

  return (
    <div className="space-y-4" data-testid="market-account-info">
      <Back href="/account" label="حسابي" />
      <h1 className="text-xl font-black text-codiq-text">بياناتي</h1>
      <Card as="section" look="md" className="flex items-center gap-4">
        {shopper.avatarUrl ? (
          <img
            loading="lazy"
            src={shopper.avatarUrl}
            alt=""
            className="h-16 w-16 rounded-full object-cover"
          />
        ) : (
          <IconTile icon={UserRound} size="lg" className="rounded-full" />
        )}
        <div className="flex flex-wrap gap-2">
          <label className="inline-flex cursor-pointer items-center gap-1 rounded-full border border-codiq-border px-3 py-1.5 text-xs font-bold text-codiq-text">
            <Camera className="h-4 w-4" /> {shopper.avatarUrl ? "تغيير الصورة" : "إضافة صورة"}
            <input
              type="file"
              accept="image/png,image/jpeg,image/webp"
              className="hidden"
              onChange={(event) => void upload(event.target.files?.[0])}
            />
          </label>
          {shopper.avatarUrl ? (
            <Button
              variant="text"
              type="button"
              onClick={async () => (await askFirst("myPhoto")) && removePicture()}
              className="text-codiq-danger"
            >
              حذف
            </Button>
          ) : null}
        </div>
      </Card>
      <Card as="section" look="md" className="space-y-3">
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          الاسم
          <TextField
            value={draft.fullName}
            onChange={(event) => setDraft((now) => ({ ...now, fullName: event.target.value }))}
            maxLength={80}
            data-testid="market-info-name"
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          البريد الإلكترونيّ (اختياريّ)
          <TextField
            value={draft.email}
            onChange={(event) => setDraft((now) => ({ ...now, email: event.target.value }))}
            type="email"
            dir="ltr"
            data-testid="market-info-email"
          />
        </label>
        <PendingEmailChange {...change} />
        <div className="space-y-1 text-xs font-bold text-codiq-text-secondary">
          الجنس
          <div className="flex gap-2">
            {(
              [
                ["male", "ذكر"],
                ["female", "أنثى"],
              ] as const
            ).map(([value, label]) => (
              <Chip
                on={draft.gender === value}
                key={value}
                onClick={() =>
                  setDraft((now) => ({ ...now, gender: now.gender === value ? "" : value }))
                }
                className="flex-1"
              >
                {label}
              </Chip>
            ))}
          </div>
        </div>
        <p className="text-xs text-codiq-text-muted">
          رقم الهاتف: <span dir="ltr">{displayPhone(shopper.phone)}</span> — رقم الدخول لا يتغيّر من
          هنا.
        </p>
      </Card>
      <Card as="section" look="md" className="space-y-2" data-testid="market-info-interests">
        <p className="text-sm font-black text-codiq-text">اهتماماتي</p>
        <p className="text-xs text-codiq-text-muted">
          اختر الفئات التي تهمّك لتصلك عروض ومنتجات أنسب لك.
        </p>
        <div className="flex flex-wrap gap-2">
          {categories.map((category) => (
            <Chip
              on={draft.interests.includes(category.id)}
              key={category.id}
              onClick={() => toggle(category.id)}
            >
              {category.name}
            </Chip>
          ))}
        </div>
        {draft.interests.length ? (
          <Button
            variant="text"
            type="button"
            onClick={() => setDraft((now) => ({ ...now, interests: [] }))}
          >
            مسح التفضيلات
          </Button>
        ) : null}
      </Card>
      <Problem text={failure} />
      {saved ? (
        <Notice tone="success" size="sm" testId="market-info-saved">
          حُفظت بياناتك.
        </Notice>
      ) : null}
      <Button
        size="lg"
        type="button"
        onClick={() => void save()}
        disabled={busy}
        className="w-full"
        data-testid="market-info-save"
      >
        {busy ? <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> : null} حفظ
      </Button>
    </div>
  );
}

// ── العناوين ─────────────────────────────────────────────────────────────────

export function MarketAddressesPage() {
  const { status, shopper } = useSignedIn();
  const [addresses, setAddresses] = useState<Address[] | null>(null);
  const [failure, setFailure] = useState<string | null>(null);
  const [, navigate] = useLocation();
  useEffect(() => {
    if (shopper)
      accountCall<{ addresses: Address[] }>("/api/market/me/addresses")
        .then((body) => setAddresses(body.addresses))
        .catch((error: Error) => setFailure(error.message));
  }, [shopper]);
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;
  const act = async (work: Promise<{ addresses: Address[] }>) => {
    try {
      setAddresses((await work).addresses);
    } catch (error) {
      setFailure((error as Error).message);
    }
  };
  return (
    <div className="space-y-4" data-testid="market-addresses">
      <Back href="/account" label="حسابي" />
      <div className="flex items-center justify-between">
        <h1 className="text-xl font-black text-codiq-text">العناوين</h1>
        <Button
          size="xs"
          type="button"
          onClick={() => navigate("/account/addresses/new")}
          data-testid="market-address-add"
        >
          <Plus className="h-4 w-4" /> عنوان جديد
        </Button>
      </div>
      <Problem text={failure} />
      {addresses?.length === 0 ? (
        <Card look="xl" className="text-center">
          <MapPin className="mx-auto h-8 w-8 text-codiq-accent" />
          <p className="mt-2 text-sm font-bold text-codiq-text">لا توجد عناوين محفوظة</p>
          <p className="text-xs text-codiq-text-muted">أضف عنواناً لتسريع عملية الطلب.</p>
        </Card>
      ) : null}
      <ul className="space-y-3">
        {addresses?.map((address) => (
          <Card
            as="li"
            look="md"
            key={address.id}
            className="space-y-2"
            data-testid={`market-address-${address.id}`}
          >
            <div className="flex items-center justify-between">
              <p className="flex items-center gap-2 text-sm font-black text-codiq-text">
                {address.label}
                {address.isDefault ? (
                  <Badge tone="accent" size="sm">الافتراضي</Badge>
                ) : null}
              </p>
              <div className="flex items-center gap-3">
                <Link
                  href={`/account/addresses/${address.id}`}
                  className="text-xs font-bold text-codiq-accent"
                >
                  تعديل
                </Link>
                <DeleteButton
                  label="حذف"
                  onClick={async () => {
                    if (await askDelete(`حذف «${address.label}»؟ لا يمكن التراجع.`))
                      void act(
                        accountCall(`/api/market/me/addresses/${address.id}`, { method: "DELETE" })
                      );
                  }}
                />
              </div>
            </div>
            <p className="text-xs text-codiq-text-secondary">
              {address.recipientName} · <span dir="ltr">{displayPhone(address.phone)}</span>
            </p>
            <p className="text-xs text-codiq-text-secondary">
              {address.governorate.name} · {address.district.name} — {address.addressLine}
            </p>
            {!address.isDefault ? (
              <Button
                variant="text"
                type="button"
                onClick={() =>
                  void act(
                    accountCall(`/api/market/me/addresses/${address.id}/default`, {
                      method: "POST",
                    })
                  )
                }
              >
                <Star className="h-3 w-3" /> اجعله الافتراضي
              </Button>
            ) : null}
          </Card>
        ))}
      </ul>
    </div>
  );
}

export function MarketAddressFormPage({ params }: { params: { id?: string } }) {
  const { status, shopper } = useSignedIn();
  const [, navigate] = useLocation();
  const editing = params.id && params.id !== "new" ? params.id : null;
  const [geo, setGeo] = useState<MarketGeography | null>(null);
  const [draft, setDraft] = useState({
    label: "البيت",
    recipientName: "",
    phone: "",
    altPhone: "",
    governorateKey: "",
    districtId: "",
    addressLine: "",
    latitude: null as number | null,
    longitude: null as number | null,
    isDefault: false,
  });
  const [failure, setFailure] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    loadMarketGeography()
      .then(setGeo)
      .catch(() => undefined);
  }, []);
  useEffect(() => {
    if (!shopper) return;
    if (!editing) {
      setDraft((current) => ({
        ...current,
        recipientName: current.recipientName || shopper.fullName || "",
        phone: current.phone || `0${shopper.phone.slice(4)}`,
      }));
      return;
    }
    accountCall<{ addresses: Address[] }>("/api/market/me/addresses")
      .then((body) => {
        const found = body.addresses.find((row) => row.id === editing);
        if (!found) {
          navigate("/account/addresses");
          return;
        }
        setDraft({
          label: found.label,
          recipientName: found.recipientName,
          phone: `0${found.phone.slice(4)}`,
          altPhone: found.altPhone ? `0${found.altPhone.slice(4)}` : "",
          governorateKey: found.governorate.key,
          districtId: String(found.district.id),
          addressLine: found.addressLine,
          latitude: found.location?.latitude ?? null,
          longitude: found.location?.longitude ?? null,
          isDefault: found.isDefault,
        });
      })
      .catch((error: Error) => setFailure(error.message));
  }, [shopper, editing, navigate]);
  if (status === "loading") return null;
  if (!shopper) return <MarketSignIn />;

  const districts =
    geo?.governorates.find((row) => row.key === draft.governorateKey)?.districts ?? [];
  const set = (patch: Partial<typeof draft>) => setDraft((now) => ({ ...now, ...patch }));

  const locate = () =>
    navigator.geolocation?.getCurrentPosition(
      (position) =>
        set({
          latitude: Number(position.coords.latitude.toFixed(6)),
          longitude: Number(position.coords.longitude.toFixed(6)),
        }),
      () => setFailure("تعذّر تحديد موقعك. فعّل صلاحيّة الموقع أو تجاوز هذه الخطوة.")
    );
  const save = async () => {
    setBusy(true);
    setFailure(null);
    try {
      const body = {
        label: draft.label,
        recipientName: draft.recipientName,
        phone: draft.phone,
        altPhone: draft.altPhone.trim() || null,
        governorateKey: draft.governorateKey,
        districtId: Number(draft.districtId),
        addressLine: draft.addressLine,
        latitude: draft.latitude,
        longitude: draft.longitude,
        isDefault: draft.isDefault,
      };
      const result = await accountCall<{ address: Address }>(
        editing ? `/api/market/me/addresses/${editing}` : "/api/market/me/addresses",
        { method: editing ? "PUT" : "POST", body: JSON.stringify(body) }
      );
      // The default address is where the shopper wants things: the header's «التوصيل إلى» follows it.
      if (result.address.isDefault)
        writeMarketLocation({
          governorateKey: result.address.governorate.key,
          governorateName: result.address.governorate.name,
          districtId: result.address.district.id,
          districtName: result.address.district.name,
        });
      navigate("/account/addresses");
    } catch (error) {
      setFailure((error as Error).message);
    } finally {
      setBusy(false);
    }
  };
  const ready =
    draft.recipientName.trim().length >= 2 &&
    draft.phone.trim() &&
    draft.governorateKey &&
    draft.districtId &&
    draft.addressLine.trim().length >= LANDMARK_MIN;

  return (
    <div className="space-y-4" data-testid="market-address-form">
      <Back href="/account/addresses" label="العناوين" />
      <h1 className="text-xl font-black text-codiq-text">
        {editing ? "تعديل العنوان" : "عنوان جديد"}
      </h1>
      <Card as="section" look="md" className="space-y-3">
        <div className="flex gap-2">
          {["البيت", "العمل", "بيت أهلي"].map((label) => (
            <Chip on={draft.label === label} key={label} onClick={() => set({ label })}>
              {label}
            </Chip>
          ))}
        </div>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          اسم العنوان
          <TextField
            value={draft.label}
            onChange={(event) => set({ label: event.target.value })}
            maxLength={40}
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          اسم المستلم
          <TextField
            value={draft.recipientName}
            onChange={(event) => set({ recipientName: event.target.value })}
            maxLength={80}
            data-testid="market-address-recipient"
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          رقم الهاتف
          <TextField
            value={draft.phone}
            onChange={(event) => set({ phone: event.target.value })}
            inputMode="tel"
            dir="ltr"
            data-testid="market-address-phone"
          />
        </label>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          رقم هاتف بديل (اختياريّ)
          <TextField
            value={draft.altPhone}
            onChange={(event) => set({ altPhone: event.target.value })}
            inputMode="tel"
            dir="ltr"
            placeholder="يتصل به المندوب إذا تعذّر الوصول إلى رقمك"
          />
        </label>
        <div className="grid grid-cols-2 gap-2">
          <label className="space-y-1 text-xs font-bold text-codiq-text-secondary">
            المحافظة
            <SelectField
              value={draft.governorateKey}
              onChange={(event) => set({ governorateKey: event.target.value, districtId: "" })}
              data-testid="market-address-governorate"
            >
              <option value="">اختر المحافظة</option>
              {geo?.governorates.map((row) => (
                <option key={row.key} value={row.key}>
                  {row.name}
                </option>
              ))}
            </SelectField>
          </label>
          <label className="space-y-1 text-xs font-bold text-codiq-text-secondary">
            القضاء / المنطقة
            <SelectField
              value={draft.districtId}
              onChange={(event) => set({ districtId: event.target.value })}
              disabled={!draft.governorateKey}
              data-testid="market-address-district"
            >
              <option value="">
                {draft.governorateKey ? "اختر المنطقة" : "اختر المحافظة أولاً"}
              </option>
              {districts.map((row) => (
                <option key={row.id} value={row.id}>
                  {row.name}
                </option>
              ))}
            </SelectField>
          </label>
        </div>
        <label className="block space-y-1 text-xs font-bold text-codiq-text-secondary">
          أقرب نقطة دالة
          <TextField
            value={draft.addressLine}
            onChange={(event) => set({ addressLine: event.target.value })}
            maxLength={LANDMARK_MAX}
            placeholder="مثلاً: مقابل جامع الرحمن، خلف الصيدلية"
            data-testid="market-address-line"
          />
        </label>
        <div className="flex flex-wrap items-center gap-2">
          <Button variant="outline" size="xs" type="button" onClick={locate}>
            <Crosshair className="h-4 w-4" /> حدّد موقعي على الخريطة
          </Button>
          {draft.latitude !== null ? (
            <>
              <a
                href={`https://www.openstreetmap.org/?mlat=${draft.latitude}&mlon=${draft.longitude}#map=17/${draft.latitude}/${draft.longitude}`}
                target="_blank"
                rel="noopener noreferrer"
                className="text-xs font-bold text-codiq-accent"
              >
                عرض الموقع
              </a>
              <Button
                variant="text"
                type="button"
                onClick={() => set({ latitude: null, longitude: null })}
                className="text-codiq-text-muted"
              >
                إزالة
              </Button>
            </>
          ) : (
            <span className="text-[11px] text-codiq-text-muted">اختياريّ، يساعد المندوب.</span>
          )}
        </div>
        <label className="flex items-center gap-2 text-sm text-codiq-text">
          <input
            type="checkbox"
            checked={draft.isDefault}
            onChange={(event) => set({ isDefault: event.target.checked })}
          />{" "}
          العنوان الافتراضيّ
        </label>
      </Card>
      <Problem text={failure} />
      <Button
        size="lg"
        type="button"
        onClick={() => void save()}
        disabled={busy || !ready}
        className="w-full"
        data-testid="market-address-save"
      >
        {busy ? <LoaderCircle className="ml-1 inline h-4 w-4 animate-spin" /> : null}{" "}
        {editing ? "حفظ التعديل" : "حفظ العنوان"}
      </Button>
    </div>
  );
}
