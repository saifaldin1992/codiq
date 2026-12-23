import { UserRound } from "lucide-react";
import { Link } from "wouter";
import { Card } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { heading, signInHref } from "./look";
import type { OrderView } from "./sums";

/** ق-201: a guest types who he is; no account is asked for. */
export function GuestCard({ order }: { order: OrderView }) {
  return order.guestMode ? (
    <Card as="section" look="lg line" data-testid="guest-checkout">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-2">
          <UserRound className="h-5 w-5 text-codiq-accent" />
          <h2 className={heading}>بياناتك</h2>
        </div>
        <Link
          href={signInHref(order.slug)}
          data-testid="guest-login-link"
          className="text-sm font-bold text-codiq-accent hover:underline"
        >
          لديك حساب؟ سجّل الدخول
        </Link>
      </div>
      <GuestFields order={order} />
      <p className="mt-3 text-xs leading-6 text-codiq-text-muted">
        لا يلزم إنشاء حساب. بعد الطلب يمكنك اختيار كلمة مرور لحفظ طلباتك تحت رقمك.
      </p>
    </Card>
  ) : null;
}

function GuestFields({ order }: { order: OrderView }) {
  const { guestName, setGuestName, guestPhone, setGuestPhone, guestEmail, setGuestEmail } = order;
  return (
    <div className="mt-4 grid gap-4 sm:grid-cols-2">
      <label className="space-y-2 text-sm font-bold text-codiq-text-secondary">
        الاسم الكامل
        <Input
          data-testid="guest-name"
          value={guestName}
          onChange={(event) => setGuestName(event.target.value)}
          autoComplete="name"
          required
          className="h-11 rounded-xl"
        />
      </label>
      <label className="space-y-2 text-sm font-bold text-codiq-text-secondary">
        رقم الهاتف
        <Input
          data-testid="guest-phone"
          value={guestPhone}
          onChange={(event) => setGuestPhone(event.target.value)}
          type="tel"
          inputMode="tel"
          autoComplete="tel"
          dir="ltr"
          placeholder="07XXXXXXXXX"
          required
          className="h-11 rounded-xl text-left"
        />
      </label>
      <label className="space-y-2 text-sm font-bold text-codiq-text-secondary sm:col-span-2">
        البريد الإلكتروني{" "}
        <span className="text-xs font-semibold text-codiq-text-muted">
          (اختياري — لتصلك تأكيدات الطلب)
        </span>
        <Input
          data-testid="guest-email"
          type="email"
          value={guestEmail}
          onChange={(event) => setGuestEmail(event.target.value)}
          autoComplete="email"
          dir="ltr"
          className="h-11 rounded-xl text-left"
        />
      </label>
    </div>
  );
}
