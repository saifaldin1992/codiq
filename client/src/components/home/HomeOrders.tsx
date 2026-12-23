import { ArrowLeft, Clock3 } from "lucide-react";
import { Badge } from "@/components/ui/badge";
import { Button } from "@/components/ui/button";
import { Card } from "@/components/ui/card";
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { iqd, LOCALE, numberFormat as number } from "@/lib/locale";
import { paymentStatusLabel } from "@/lib/payment-status";
import { orderStatusWord } from "@/i18n/ar-order-status";
import { PAYMENT_LABEL } from "./kit";
import type { HomeView } from "./merchant-home";

/** The latest orders, and what the days sold. */
export function HomeOrders({ view }: { view: HomeView }) {
  const { navigate, dashboard } = view;
  return (
    <Card as="section" data-testid="home-orders">
      <Tabs defaultValue="orders">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <TabsList className="rounded-xl bg-codiq-neutral-soft">
            <TabsTrigger value="orders" className="rounded-lg">
              الطلبات
            </TabsTrigger>
            <TabsTrigger value="sales" className="rounded-lg">
              المبيعات
            </TabsTrigger>
          </TabsList>
          <Button variant="text" type="button" onClick={() => navigate(dashboard("/orders"))}>
            قائمة إدارة الطلبات
            <ArrowLeft className="h-3.5 w-3.5" />
          </Button>
        </div>
        <LatestOrders view={view} />
        <DaysSales view={view} />
      </Tabs>
    </Card>
  );
}

function LatestOrders({ view }: { view: HomeView }) {
  const { home, navigate, dashboard } = view;
  return (
    <TabsContent value="orders" className="mt-4">
      {home.recentOrders.length ? (
        <div className="overflow-x-auto">
          <table className="w-full text-xs">
            <thead>
              <tr className="text-right text-[11px] font-bold text-codiq-text-muted">
                <th className="py-2">الطلب</th>
                <th>الزبون</th>
                <th>الحالة</th>
                <th>الدفع</th>
                <th>الإجمالي</th>
                <th>الوقت</th>
              </tr>
            </thead>
            <tbody>
              {home.recentOrders.map((order) => (
                <tr key={order.id} className="border-t border-codiq-border">
                  <td className="py-2.5">
                    <Button
                      variant="text"
                      type="button"
                      onClick={() => navigate(dashboard(`/orders/${order.id}`))}
                      dir="ltr"
                    >
                      {order.orderNumber}
                    </Button>
                  </td>
                  <td className="font-semibold text-codiq-text">{order.customerName}</td>
                  <td>
                    <Badge tone="neutral" size="sm">
                      {orderStatusWord[order.status] ?? order.status}
                    </Badge>
                  </td>
                  <td className="text-codiq-text-secondary">
                    {PAYMENT_LABEL[order.paymentMethodCode] ?? order.paymentMethodCode}
                    {order.paymentStatus === "awaiting_transfer" ||
                    order.paymentStatus === "awaiting_payment" ? (
                      <Badge tone="warning" size="sm" className="mr-1">
                        {paymentStatusLabel(order.paymentStatus)}
                      </Badge>
                    ) : null}
                  </td>
                  <td className="font-black tabular-nums text-codiq-text">{iqd(order.totalIqd)}</td>
                  <td className="text-codiq-text-muted">
                    <Clock3 className="ml-1 inline h-3 w-3" />
                    {new Intl.DateTimeFormat(LOCALE, {
                      hour: "2-digit",
                      minute: "2-digit",
                      day: "numeric",
                      month: "short",
                      timeZone: "Asia/Baghdad",
                    }).format(new Date(order.createdAt))}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ) : (
        <p className="text-xs text-codiq-text-muted">
          لا طلبات بعد. أضف منتجات وشارك رابط متجرك لتحصل على أول طلب.
        </p>
      )}
    </TabsContent>
  );
}

function DaysSales({ view: { home } }: { view: HomeView }) {
  return (
    <TabsContent value="sales" className="mt-4">
      <div className="grid gap-3 sm:grid-cols-3 text-xs">
        {home.byStatus
          .filter((row) =>
            ["completed", "new", "processing", "preparation", "out_for_delivery"].includes(
              row.status
            )
          )
          .map((row) => (
            <div key={row.status} className="rounded-2xl bg-codiq-canvas p-3">
              <p className="font-bold text-codiq-text-muted">{orderStatusWord[row.status]}</p>
              <p className="mt-1 text-base font-black tabular-nums text-codiq-text">
                {iqd(row.totalIqd)}
              </p>
              <p className="text-[10px] text-codiq-text-muted">{number.format(row.count)} طلب</p>
            </div>
          ))}
        {!home.byStatus.length ? (
          <p className="text-codiq-text-muted">لا مبيعات في هذه الفترة.</p>
        ) : null}
      </div>
    </TabsContent>
  );
}
