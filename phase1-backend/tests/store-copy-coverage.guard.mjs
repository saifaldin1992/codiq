/**
 * Guard — ق-429: the store's full copy is whole. Every table whose rows belong to a store is in a
 * file of the copy, or is named here with the reason it stays out. A new table is neither until
 * someone decides, and this fails until they do.
 *
 * It checks the copy's own list too: every file named here is one the copy writes, and every
 * sheet the copy writes is named here.
 *
 * Run: pnpm store-copy:coverage
 */
import assert from "node:assert/strict";
import { readFileSync, readdirSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { Prisma } from "@prisma/client";

const src = resolve(dirname(fileURLToPath(import.meta.url)), "..", "src");

/** Table → the file of the copy its rows are in. */
const IN_THE_COPY = {
  Product: "products.csv product_details.csv",
  ProductVariant: "products.csv",
  VariantCost: "variant_details.csv",
  ProductAddon: "product_addons.csv",
  ProductCategory: "categories.csv category-images.csv",
  ProductImage: "images.csv",
  StoreBrand: "brands.csv",
  StoreCollection: "collections.csv",
  StoreCollectionProduct: "collection_products.csv",
  ProductBundle: "bundles.csv",
  ProductBundleItem: "bundles.csv",
  InventoryMovement: "inventory_movements.csv",
  Coupon: "coupons.csv",
  CouponRedemption: "orders.csv",
  StoreOrder: "orders.csv order_details.csv",
  OrderStatusEvent: "order_history.csv",
  OrderNote: "order_notes.csv",
  OrderTag: "order_notes.csv",
  OrderContactMark: "order_notes.csv",
  OrderPhoneCheck: "order_details.csv",
  OrderRating: "order_ratings.csv",
  Shipment: "shipments.csv",
  ReturnRequest: "returns.csv",
  PosReturn: "till_returns.csv",
  PosReturnLine: "till_returns.csv",
  PosDayClose: "till_days.csv",
  LedgerEntry: "ledger.csv",
  LoyaltyEntry: "loyalty.csv",
  Customer: "customers.csv",
  CustomerAddress: "customer_addresses.csv",
  CustomerGroup: "customer_groups.csv",
  CustomerGroupMember: "customer_groups.csv",
  WishlistItem: "wishlist.csv",
  ProductReview: "reviews.csv",
  DeliveryRate: "delivery_rates.csv",
  PaymentMethod: "payment_methods.csv",
  StoreCourier: "couriers.csv",
  StoreOptionList: "option_lists.csv",
  StoreOpeningHour: "opening_hours.csv",
  StoreStaffMembership: "team.csv",
  StoreRole: "roles.csv",
  StoreBanner: "banners.csv",
  StoreMarketingSettings: "store.csv",
  NotificationSettings: "store.csv",
  StoreDomain: "store.csv",
  MarketReel: "reels.csv",
  StoreSavedReply: "saved_replies.csv",
};

const SECRET =
  "a key, a session or a one-time token: it opens a door and says nothing about the shop";
const CHAT = "a conversation has another person in it, and is read only through its own door";
const PLATFORM = "the platform's own arrangement of the store, not a thing the store made";
const PASSING = "work in progress that ends as an order, a stock movement or nothing";
const COUNTED =
  "counts the platform derives; the orders and reviews they come from are in the copy";

/** Table → why its rows are not in the copy. */
const LEFT_OUT = {
  PasswordResetToken: SECRET,
  MerchantSession: SECRET,
  StaffSession: SECRET,
  CheckoutToken: SECRET,
  ProductPreviewLink: SECRET,
  OrderHandoverCode: SECRET,
  PhoneCode: SECRET,
  VerifiedDevice: SECRET,
  StoreApiKey: SECRET,
  StoreWebhook: SECRET,
  PushSubscription: SECRET,
  PlatformFaultStore: "which stores a fault of the platform touched: the owner's own monitoring",
  PosDevice: "a till's registration: it is made again on the next machine",
  ShoppingCart: PASSING,
  CartItem: PASSING,
  MarketCartItem: PASSING,
  CheckoutRequest: PASSING,
  InventoryReservation: PASSING,
  StockCount: "a count of the shelf; what it corrected is in inventory_movements.csv",
  StoreOrderCounter: "the last number given: a new store counts its own from 1001",
  PosTicket: "the till's own envelope of an order, and the order is in orders.csv",
  PosTicketShortfall: "a till's question for the merchant; its answer is a stock movement",
  PosPriceDeviation: "a till's question for the merchant; the price sold at is in orders.csv",
  Conversation: CHAT,
  ConversationRating: CHAT,
  ConversationReport: CHAT,
  PlatformThread: CHAT,
  PlatformThreadMessage: CHAT,
  TeamThread: CHAT,
  TeamMessage: CHAT,
  SupportTicket: CHAT,
  OrderWhatsappSend: CHAT,
  AssistantModelCall: CHAT,
  OrderPrescription: "a medical document: it is opened on its order, by whoever may",
  ProductReviewPhoto: "a customer's own picture; his review is in reviews.csv",
  DigitalCode: "a code is worth money and is opened once, for the customer who bought it",
  DigitalDelivery: "what one customer was handed; the order that handed it is in orders.csv",
  MetaPurchase: "what Meta was told of an order; the order is in orders.csv",
  NotificationOutbox: "mail already sent or waiting; it is made from the orders",
  NotificationUnsubscribe: "a customer's choice the platform keeps for him",
  NotificationComplaint: "a customer's choice the platform keeps for him",
  CustomerErasureRequest: "a shopper's request, answered on its screen; it ends by deleting him",
  StorePushBroadcast: "a notice already sent",
  CustomerReliabilityLookup: "who looked a number up, kept to answer for the lookup",
  StoreAuditEvent: "the record kept about the store, which stays where it cannot be edited",
  BrandAgency: "the platform's answer about one store, which another store may not bring with it",
  StoreIdentityRequest: "an identity document, seen by the platform's reviewer only",
  AvailabilityOverride: PLATFORM,
  FeatureFlagRule: PLATFORM,
  MaintenanceWindow: PLATFORM,
  StorePlacement: PLATFORM,
  MarketCollectionItem: PLATFORM,
  MarketMallStore: PLATFORM,
  MessageCreditEntry: "the merchant's account with Codiq, over all his stores; its page shows it",
  PlatformCouponStore: PLATFORM,
  MarketDeal: PLATFORM,
  MarketPayment: "a payment between the shopper and the platform; the order says it was paid",
  ShopperFavouriteProduct: "the shopper's own list in the market",
  ShopperFollowedStore: "the shopper's own list in the market",
  StoreMarketMetrics: COUNTED,
  ProductMarketStats: COUNTED,
  ProductImageEmbedding: COUNTED,
  StoreVisitDaily: COUNTED,
  ProductViewDaily: COUNTED,
};

const ofAStore = Prisma.dmmf.datamodel.models
  .filter((model) => model.fields.some((field) => field.name === "storeId"))
  .map((model) => model.name);
assert.ok(ofAStore.length > 80, `the schema was read: ${ofAStore.length} tables`);

const undecided = ofAStore.filter((name) => !(name in IN_THE_COPY) && !(name in LEFT_OUT));
assert.deepEqual(
  undecided,
  [],
  "each of these tables belongs to a store: give it a sheet in services/export, or a reason here"
);
const both = Object.keys(IN_THE_COPY).filter((name) => name in LEFT_OUT);
assert.deepEqual(both, [], "a table is in the copy or out of it");
const unknown = [...Object.keys(IN_THE_COPY), ...Object.keys(LEFT_OUT)].filter(
  (name) => !ofAStore.includes(name)
);
assert.deepEqual(unknown, [], "no table of these names belongs to a store any more");

const folder = join(src, "services", "export");
const code = [
  ...readdirSync(folder).map((name) => join(folder, name)),
  join(src, "modules", "messaging", "saved-replies.ts"),
].map((path) => readFileSync(path, "utf8"));
const written = new Set(
  code.flatMap((text) => [
    ...Array.from(text.matchAll(/zip\.(?:rows|add)\(\s*"([^"]+)"/g), (match) => match[1]),
    ...Array.from(text.matchAll(/\bfile: "([^"]+\.csv)"/g), (match) => match[1]),
  ])
);
const named = new Set(Object.values(IN_THE_COPY).flatMap((files) => files.split(" ")));
for (const file of named) assert.ok(written.has(file), `the copy writes no ${file}`);
const unnamed = Array.from(written).filter((file) => file.endsWith(".csv") && !named.has(file));
assert.deepEqual(unnamed, [], "these sheets hold a table this list does not name");

console.log(
  JSON.stringify({
    suite: "store-copy-coverage",
    status: "passed",
    inTheCopy: Object.keys(IN_THE_COPY).length,
    leftOut: Object.keys(LEFT_OUT).length,
    files: written.size,
  })
);
