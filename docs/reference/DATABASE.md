# قاعدة البيانات — مرجع مولَّد

> مولَّد من [`prisma/schema.prisma`](../../prisma/schema.prisma) بـ `node tools/reference-docs.mjs`؛
> لا تحرّره باليد. `--check` في CI يفشل إن تأخّر.

**216 جدولاً**، منها **111** تحمل `storeId` — أي أنّ كلّ صفّ فيها لمتجرٍ واحد،
وكلّ استعلام عليها يجب أن يحمل المتجر (العزل بين المتاجر، ADR-007، ويختبره `isolation`).

- **التغيير:** هجرة جديدة في `prisma/migrations/` — لا تُعدَّل هجرة طُبِّقت (بصمتها مسجّلة)،
  وما يكسر الإصدار السابق يوقفه `rollback:guard` ([قائمة الإطلاق](../LAUNCH_CHECKLIST.md)).
- **القيود:** كثيرٌ من القواعد (CHECK، المشغّلات، الفهارس الجزئيّة) في SQL الهجرات
  لا في هذا الملفّ — ابحث باسم الجدول في `prisma/migrations`.
- **الحقول** عدد الحقول العاديّة؛ «يشير إلى» الجداول التي يحمل هذا الجدول مفتاحها
  (المفاتيح الأجنبيّة).

| الجدول | النموذج | الحقول | للمتجر | يشير إلى | ملاحظة المخطّط |
|---|---|--:|:-:|---|---|
| `assistant_model_calls` | `AssistantModelCall` | 10 | ✓ | `Conversation`، `Store` | ر-د (ق-266): one call to the language model behind the assistant — its choice and its cost. |
| `availability_overrides` | `AvailabilityOverride` | 16 | ✓ | `Capability`، `Merchant`، `Service`، `Store` | One row: in this scope (platform \| merchant \| store) this service OR capability is in this state, for this reason, between these moments. Revoked by stamping… |
| `brand_agencies` | `BrandAgency` | 12 | ✓ | `PlatformOwner`، `Store`، `StoreBrand` | ق-538: the paper that says a store is the agent of ONE brand, and the owner's answer to it. |
| `capabilities` | `Capability` | 9 |  | `Service` |  |
| `cart_items` | `CartItem` | 11 | ✓ | `Product`، `ProductVariant`، `ShoppingCart` |  |
| `checkout_requests` | `CheckoutRequest` | 9 | ✓ | `Customer`، `Store`، `StoreOrder` |  |
| `checkout_tokens` | `CheckoutToken` | 17 | ✓ | `Shopper`، `Store`، `StoreOrder` | Marketplace M13b (F10) — a single-use payment link the partner app pays. |
| `conversation_messages` | `ConversationMessage` | 9 |  | `Conversation` |  |
| `conversation_participants` | `ConversationParticipant` | 9 |  | `Conversation` |  |
| `conversation_ratings` | `ConversationRating` | 8 | ✓ | `Conversation`، `Store` | One per closing of a conversation: the customer's score and whether it was resolved. |
| `conversation_reports` | `ConversationReport` | 13 | ✓ | `Conversation`، `ConversationMessage` | ر-ب: a message in a store–customer conversation, reported by the other side to the platform's moderators. One report per message per reporter. |
| `conversations` | `Conversation` | 20 | ✓ | `Customer`، `Shopper`، `Store`، `StoreOrder` | Messaging slice ر-أ (ق-262): a store and one shopper. The store's messages are its own: store_id is required, and the order it is about belongs to the same s… |
| `coupon_redemptions` | `CouponRedemption` | 8 | ✓ | `Coupon`، `Customer`، `Store`، `StoreOrder` |  |
| `coupons` | `Coupon` | 22 | ✓ | `CustomerGroup`، `Store`، `StoreAuditEvent` |  |
| `customer_addresses` | `CustomerAddress` | 12 | ✓ | `Customer`، `Store` |  |
| `customer_erasure_requests` | `CustomerErasureRequest` | 6 | ✓ | `Customer`، `Store` | ق-505: «احذف بياناتي» from a shopper with no account, waiting for the store. |
| `customer_erasures` | `CustomerErasure` | 6 |  |  | ق-420: an account deleted by its owner, and what is still owed for it — `object_keys` to delete and the note kept outside the database — until `completed_at`… |
| `customer_group_members` | `CustomerGroupMember` | 4 | ✓ | `Customer`، `CustomerGroup` | Ideas study ت-2 — one customer in one group; both keys carry the store. |
| `customer_groups` | `CustomerGroup` | 4 | ✓ | `Store` | Ideas study ت-2 — a group of customers the merchant keeps by hand (VIP, wholesale, …). |
| `customer_identities` | `CustomerIdentity` | 3 |  |  | Phase 32 (ق-277): one row per normalised phone across the platform — the seed of a shopper identity that spans stores. Grants nothing; see the migration. |
| `customer_reliability_lookups` | `CustomerReliabilityLookup` | 7 | ✓ | `Store` | ق-365 — every phone a merchant typed to see its platform-wide delivery record: the daily allowance is counted from these rows, and the owner can answer «who … |
| `customer_sessions` | `CustomerSession` | 8 |  | `Customer` |  |
| `customers` | `Customer` | 19 | ✓ | `CustomerIdentity`، `Shopper`، `Store` |  |
| `data_cells` | `DataCell` | 9 |  |  | ق-254 / ADR-007: an environment store data can live in. One `shared` cell (the platform's own database) today; a `dedicated` one names the environment variab… |
| `delivery_rates` | `DeliveryRate` | 10 | ✓ | `Governorate`، `Store` |  |
| `digital_codes` | `DigitalCode` | 9 | ✓ | `Product`، `Store`، `StoreOrder` | Digital products: one uploaded code — `available`, or `delivered` with the order it went to. The product's single variant carries the codes as stock, so chec… |
| `digital_deliveries` | `DigitalDelivery` | 10 | ✓ | `DigitalCode`، `OrderItem`، `Store`، `StoreOrder` | Digital products: what a buyer received, as it was handed over (a code, or the content then). |
| `districts` | `District` | 6 |  | `Governorate` | Marketplace M0: an area inside a governorate (القضاء / المنطقة). |
| `email_change_requests` | `EmailChangeRequest` | 13 |  |  | ق-417: a change of sign-in address, open until both mailboxes confirm it. |
| `feature_flag_rules` | `FeatureFlagRule` | 9 | ✓ | `FeatureFlag`، `Merchant`، `Plan`، `Store` |  |
| `feature_flags` | `FeatureFlag` | 6 |  |  | A rollout switch, never an authorization: the resolver reads it LAST. |
| `governorates` | `Governorate` | 4 |  |  | ق-403 — the nineteen governorates, in Arabic and Kurdish: the one table every key points at. `shared/geo/governorates.ts` is the same list for the screens; a… |
| `help_articles` | `HelpArticle` | 10 |  | `HelpSection` |  |
| `help_sections` | `HelpSection` | 6 |  |  | Marketplace M7: FAQ sections and articles, managed by the platform owner. |
| `incident_updates` | `IncidentUpdate` | 7 |  | `Incident` | Append-only (trigger `incident_updates_immutable`): the incident's history. |
| `incidents` | `Incident` | 13 |  |  | ق-250: an incident with its four states; `blocks` decides whether the affected capabilities close or merely say so. |
| `inventory_movements` | `InventoryMovement` | 13 | ✓ | `Product`، `ProductVariant`، `Store` |  |
| `inventory_reservations` | `InventoryReservation` | 20 | ✓ | `Product`، `ProductVariant`، `Store`، `StoreOrder` |  |
| `job_runs` | `JobRun` | 4 |  |  | ق-574 — the turn each scheduled job last took. One row per job; whoever takes it runs. |
| `ledger_entries` | `LedgerEntry` | 15 | ✓ | `Merchant`، `Store`، `StoreOrder` |  |
| `legal_documents` | `LegalDocument` | 7 |  |  |  |
| `loyalty_entries` | `LoyaltyEntry` | 9 | ✓ | `Customer`، `Store`، `StoreOrder` | CD-5: the points history. APPEND-ONLY (trigger `loyalty_entries_immutable`), and there is deliberately no balance column anywhere — the balance is the signed… |
| `maintenance_windows` | `MaintenanceWindow` | 21 | ✓ | `Capability`، `Merchant`، `Service`، `Store` | ق-250: a maintenance window is LIVE when now() sits inside [startsAt, endsAt) and status = scheduled — computed at read time, never flipped by a worker. `sta… |
| `market_app_feedback` | `MarketAppFeedback` | 6 |  | `Shopper` | Marketplace M7: «قيّم التطبيق». |
| `market_banners` | `MarketBanner` | 18 |  |  | Marketplace M3: a slide or an ad on a market page, scheduled, with where it leads and how it performed. |
| `market_campaign_days` | `MarketCampaignDay` | 5 |  | `MarketCampaign` |  |
| `market_campaigns` | `MarketCampaign` | 10 |  |  | Marketplace M8a: a seasonal campaign with its own page. |
| `market_cart_items` | `MarketCartItem` | 11 | ✓ | `MarketCart`، `ProductVariant` |  |
| `market_carts` | `MarketCart` | 5 |  | `Shopper` | Marketplace M5: the shopper's basket across every store. |
| `market_categories` | `MarketCategory` | 7 |  | `MarketCategory` | Marketplace M2: the market's one category tree (two levels). |
| `market_collection_items` | `MarketCollectionItem` | 4 | ✓ | `MarketCollection`، `Product` |  |
| `market_collections` | `MarketCollection` | 12 |  |  | Marketplace M3: a curated product list, or a discount event. |
| `market_contact_messages` | `MarketContactMessage` | 10 |  | `Shopper` | Marketplace M7: «تواصل معنا». |
| `market_deal_slots` | `MarketDealSlot` | 6 |  | `MarketCampaign` | Marketplace M8a: one hour of «عرض الساعة». |
| `market_deals` | `MarketDeal` | 10 | ✓ | `MarketDealSlot`، `Product` | Marketplace M8a: a store's product at a percentage off for one hour, once the owner approves. |
| `market_home_sections` | `MarketHomeSection` | 6 |  |  | Marketplace M3: the market's front page, block by block, in order. |
| `market_mall_stores` | `MarketMallStore` | 3 | ✓ | `MarketMall`، `Store` |  |
| `market_malls` | `MarketMall` | 8 |  |  | Marketplace M3: a group of stores («مول»). |
| `market_payment_events` | `MarketPaymentEvent` | 7 |  | `MarketPayment` |  |
| `market_payments` | `MarketPayment` | 20 | ✓ | `Shopper`، `Store`، `StoreOrder` | Marketplace M13a — one attempt to pay an order through a provider (card or instalments). |
| `market_reel_likes` | `MarketReelLike` | 3 |  | `MarketReel`، `Shopper` |  |
| `market_reel_views` | `MarketReelView` | 3 |  | `MarketReel` |  |
| `market_reels` | `MarketReel` | 17 | ✓ | `Product`، `Store` | Marketplace M10: a store's short video. Shown once the owner approves it. |
| `market_search_terms` | `MarketSearchTerm` | 3 |  |  | Marketplace M2: searches per normalized term per day — words and counts only, nothing about who searched. |
| `market_settings` | `MarketSetting` | 3 |  |  | Marketplace M7: small owner-set values, e.g. the support contacts. |
| `market_wheels` | `MarketWheel` | 14 |  |  | Marketplace M9: the prize wheel. |
| `merchant_memberships` | `MerchantMembership` | 10 |  | `Merchant`، `Staff` | Phase 32 (ق-270, ق-276): a merchant-level member — manager (every store, full store permissions) or accountant (finance only). The owner is the merchant acco… |
| `merchant_payments` | `MerchantPayment` | 14 |  | `Merchant`، `MerchantPayment`، `PlatformOwner`، `PlatformStaff` | ق-409: one payment between Codiq and a merchant on his account. Append-only; a mistake is returned by a row the other way (`correctsId`). |
| `merchant_placements` | `MerchantPlacement` | 3 |  | `DataCell`، `Merchant` | ق-255 / ADR-007: a SEPARATED merchant's home cell — every store he has or creates lives there (`store_placements_guard`, `codiq_place_new_store`). No row: th… |
| `merchant_recovery_codes` | `MerchantRecoveryCode` | 5 |  | `Merchant` | Phase 19: single-use ways past the second factor.  Mandatory, not a nicety: this platform has ONE owner and no support desk above him. A lost phone without t… |
| `merchant_sessions` | `MerchantSession` | 9 | ✓ | `Merchant`، `Store` |  |
| `merchant_settings` | `MerchantSetting` | 7 |  | `Merchant` | ق-251: the merchant level of the configuration hierarchy — registry codes only (CHECK merchant_settings_code). |
| `merchant_subscriptions` | `MerchantSubscription` | 16 |  | `Merchant`، `Plan`، `PlanVersion` |  |
| `merchant_team_events` | `MerchantTeamEvent` | 6 |  | `Merchant`، `MerchantMembership` |  |
| `merchants` | `Merchant` | 17 |  |  |  |
| `message_credit_entries` | `MessageCreditEntry` | 13 | ✓ | `Merchant`، `MessageCreditEntry` | ق-516 — one line for all that adds to a merchant's message credit or takes from it. Written once. Partial indexes on the extra credit and on the top-ups live… |
| `meta_purchases` | `MetaPurchase` | 9 | ✓ | `StoreOrder` | ق-570: an order Meta is told of, because its customer agreed: once now, and when he has it. |
| `notification_complaints` | `NotificationComplaint` | 7 | ✓ | `NotificationOutbox`، `Store` |  |
| `notification_event_kinds` | `NotificationEventKind` | 4 |  |  | PG-3: whether a notification is marketing (needs consent and an unsubscribe path) or operational (about something the recipient already did themselves). |
| `notification_outbox` | `NotificationOutbox` | 22 | ✓ | `NotificationEventKind`، `Product`، `ShoppingCart`، `Store`، `StoreOrder` |  |
| `notification_settings` | `NotificationSettings` | 15 | ✓ | `Store` |  |
| `notification_unsubscribes` | `NotificationUnsubscribe` | 5 | ✓ | `Store` | PG-3: suppression list for MARKETING mail only, scoped to one store. A shopper who mutes one store's reminders has said nothing about another store, and noth… |
| `order_contact_marks` | `OrderContactMark` | 8 | ✓ | `Store`، `StoreOrder` | ق-473 — «أكّد ويه الزبون»: what came of each time the store asked the customer about an order. None is rewritten; `isCurrent` stands on the newest (a partial… |
| `order_handover_codes` | `OrderHandoverCode` | 6 | ✓ | `StoreOrder` | Marketplace M6: four digits the shopper hands over; the store types them to mark the order delivered. |
| `order_items` | `OrderItem` | 14 |  | `Product`، `ProductVariant`، `StoreOrder` |  |
| `order_notes` | `OrderNote` | 7 | ✓ | `Store`، `StoreOrder` |  |
| `order_phone_checks` | `OrderPhoneCheck` | 5 | ✓ | `StoreOrder` | ق-515 — whether an order's number was confirmed by a code, and whether its owner said the order is not his. No row: no code was asked for when it was placed. |
| `order_prescriptions` | `OrderPrescription` | 12 | ✓ | `Customer`، `Store`، `StoreOrder` |  |
| `order_ratings` | `OrderRating` | 10 | ✓ | `Shopper`، `Store`، `StoreOrder` | Marketplace M6: the shopper's rating of one delivered order. |
| `order_status_events` | `OrderStatusEvent` | 10 | ✓ | `Store`، `StoreOrder` |  |
| `order_tags` | `OrderTag` | 7 | ✓ | `Store`، `StoreOrder` |  |
| `order_whatsapp_sends` | `OrderWhatsappSend` | 9 | ✓ | `Store`، `StoreOrder` |  |
| `partner_handoff_nonces` | `PartnerHandoffNonce` | 3 |  |  |  |
| `password_reset_tokens` | `PasswordResetToken` | 11 | ✓ | `Store` | PR-1 (19-أ) — «استعادة كلمة السر». A single-use, short-lived account recovery token, stored as a HASH: the platform never keeps a copy of the link it mailed.… |
| `payment_methods` | `PaymentMethod` | 8 | ✓ | `Store` |  |
| `phone_codes` | `PhoneCode` | 11 | ✓ | `Store` | ق-515 — a one-time code sent to a phone; `storeId` is null for the market's own. Only its keyed hash is kept. `failedAt`: the message could not be handed over. |
| `plan_choices` | `PlanChoice` | 6 |  | `Merchant` | ق-559: what a merchant chose to keep on a smaller plan, by id; an empty kind is chosen for him. |
| `plan_features` | `PlanFeature` | 6 |  | `Plan` |  |
| `plan_upgrade_requests` | `PlanUpgradeRequest` | 10 |  | `Merchant`، `Plan`، `PlatformOwner`، `PlatformStaff` |  |
| `plan_versions` | `PlanVersion` | 7 |  | `Plan` | Phase 30: one published set of a plan's terms. Never updated — a term change publishes the next version. `limits` is {feature_code: limit}. |
| `plans` | `Plan` | 12 |  |  |  |
| `platform_alert_log` | `PlatformAlertLog` | 5 |  |  | ق-529 — what the owner was told, and when it was over. A sign-in has no end. |
| `platform_alerts_off` | `PlatformAlertOff` | 2 |  | `PlatformOwner` | ق-529 — a mail one owner turned off. No row: it is sent. |
| `platform_announcements` | `PlatformAnnouncement` | 2 |  | `Incident` | ق-529 — the incident that told the merchants of a fault. `subject` is «fault:<id>», or the kind of an open alert. |
| `platform_audit_events` | `PlatformAuditEvent` | 10 |  |  | «مَن فعل ماذا على مستوى المنصة» — append-only in the database (`platform_audit_events_immutable`), TEXT snapshots rather than joins, and NO purge ever. Writt… |
| `platform_backups` | `PlatformBackup` | 2 |  |  | ق-527 — a copy of the database that reached its bucket, written by the backup itself. |
| `platform_brands` | `PlatformBrand` | 6 |  |  | Ideas study ك-3 — the brands the platform keeps, with a logo and a page in the market. |
| `platform_broadcast_recipients` | `PlatformBroadcastRecipient` | 4 |  | `Merchant`، `PlatformBroadcast` |  |
| `platform_broadcasts` | `PlatformBroadcast` | 9 |  |  | ر-ب: an announcement to every merchant or a segment. No replies; reads are counted. |
| `platform_coupon_stores` | `PlatformCouponStore` | 2 | ✓ | `PlatformCoupon`، `Store` |  |
| `platform_coupons` | `PlatformCoupon` | 18 |  |  | Marketplace M8b: a coupon the PLATFORM funds. |
| `platform_fault_hours` | `PlatformFaultHour` | 4 |  |  | ق-527 — the server's own faults (the 500s nothing foresaw, and jobs that failed), by the hour. The place is a route's pattern or a job's name, never the faul… |
| `platform_fault_stores` | `PlatformFaultStore` | 3 | ✓ | `PlatformFault`، `Store` |  |
| `platform_faults` | `PlatformFault` | 7 |  |  | ق-529 — one place of the platform that kept failing, from its first fault to its last. It is over when nothing was added for a while; the same place failing … |
| `platform_health_alerts` | `PlatformHealthAlert` | 4 |  |  |  |
| `platform_heartbeats` | `PlatformHeartbeat` | 2 |  |  | ق-529 — when a watcher was last seen: the watch from outside, and the scheduled jobs. |
| `platform_identity_versions` | `PlatformIdentityVersion` | 10 |  |  | ق-508: one published look of Codiq itself; the highest version is the one people see. |
| `platform_known_devices` | `PlatformKnownDevice` | 6 |  | `PlatformOwner`، `PlatformStaff` | ق-527 — the browsers the owner's account and his team's have signed in from: the hash of a token each keeps in a cookie. The CHECK in the migration says exac… |
| `platform_owner_recovery_codes` | `PlatformOwnerRecoveryCode` | 5 |  | `PlatformOwner` |  |
| `platform_owner_sessions` | `PlatformOwnerSession` | 8 |  | `PlatformOwner` |  |
| `platform_owners` | `PlatformOwner` | 10 |  |  |  |
| `platform_settings` | `PlatformSetting` | 3 |  |  |  |
| `platform_sign_in_tries` | `PlatformSignInTry` | 8 |  |  | ق-529 — wrong sign-ins to a dashboard, by the hour. An address that belongs to nobody has no account and is not written down; the password never is. The uniq… |
| `platform_staff` | `PlatformStaff` | 13 |  |  | المرحلة 19-ب (ق-143) — the platform's own staff, the FIFTH identity kind. One platform means no tenant boundary: the membership collapses into this row (role… |
| `platform_staff_permission_overrides` | `PlatformStaffPermissionOverride` | 6 |  | `PlatformStaff` |  |
| `platform_staff_sessions` | `PlatformStaffSession` | 8 |  | `PlatformStaff` | The FIFTH session table — the four-way separation in session.service.ts is deliberate, and the fifth identity follows it rather than borrowing a table. |
| `platform_testimonials` | `PlatformTestimonial` | 7 |  |  | Ideas study ع-13: a merchant's words for the landing page; only the published ones show. |
| `platform_thread_messages` | `PlatformThreadMessage` | 7 | ✓ | `PlatformThread` |  |
| `platform_threads` | `PlatformThread` | 12 | ✓ | `Store` | ر-ب: the one conversation between a store and the platform (its owner on the store's side). |
| `pos_day_closes` | `PosDayClose` | 19 | ✓ | `PosDevice`، `Store` | ق-523 — a till's day, closed: the report as it was signed. Nothing changes it afterwards. |
| `pos_devices` | `PosDevice` | 9 | ✓ | `Store` | ق-132 — a till the merchant paired. Revocable, never deleted: past sales keep their provenance, and «this device was revoked on X» stays a fact. |
| `pos_price_deviations` | `PosPriceDeviation` | 11 | ✓ | `PosTicket`، `ProductVariant`، `Store` | A till price that differed from the catalog at sync time, or a ticket-level discount — written beside the sale, never refusing it, reviewed by the owner. |
| `pos_return_lines` | `PosReturnLine` | 6 | ✓ | `OrderItem`، `PosReturn`، `Store` |  |
| `pos_returns` | `PosReturn` | 12 | ✓ | `PosDayClose`، `PosDevice`، `Store`، `StoreOrder` | ق-522: one time a customer brought pieces of a counter sale back. No device: the orders page. |
| `pos_ticket_shortfalls` | `PosTicketShortfall` | 9 | ✓ | `PosTicket`، `ProductVariant`، `Store` | ق-132 — stock the till sold that the shelf no longer had by sync time. The decrement clamps at zero (the CHECK forbids negatives) and the gap is recorded HER… |
| `pos_tickets` | `PosTicket` | 13 | ✓ | `PosDayClose`، `PosDevice`، `Store`، `StoreOrder` | ق-132 — device-minted idempotency for a counter sale. The UNIQUE on (store, device, ticket) makes a retry COLLIDE and return the original order instead of se… |
| `product_addons` | `ProductAddon` | 8 | ✓ | `Product` | Marketplace M2: an optional extra sold with a product. |
| `product_bundle_items` | `ProductBundleItem` | 5 | ✓ | `ProductBundle`، `ProductVariant` |  |
| `product_bundles` | `ProductBundle` | 8 | ✓ | `Store` | Ideas study م-4 — several products sold together for one price (services/bundles). |
| `product_categories` | `ProductCategory` | 19 | ✓ | `MarketCategory`، `ProductCategory`، `Store`، `StoreAuditEvent` |  |
| `product_image_embeddings` | `ProductImageEmbedding` | 6 | ✓ | `Product`، `ProductImage`، `Store` | Marketplace M12 — «البحث بالصورة»: one fingerprint per product, of its main picture (vector(256), read and written with raw SQL — Prisma cannot type it). |
| `product_images` | `ProductImage` | 11 | ✓ | `Product`، `Store` |  |
| `product_market_stats` | `ProductMarketStats` | 11 | ✓ | `Product` | Marketplace M2: per-product numbers the market lists sort by. Written only by the market-metrics job. |
| `product_preview_links` | `ProductPreviewLink` | 6 | ✓ | `Product` | Phase 33 (ق-271, ق-281): a 24-hour link to an unpublished product. Only the token's SHA-256 is kept; a CHECK refuses any row that would live longer than a day. |
| `product_review_photos` | `ProductReviewPhoto` | 7 | ✓ | `ProductReview`، `Store` | Ideas study س-6: up to three photos with a review. Hidden with the review's text; gone with a withdrawn review. |
| `product_reviews` | `ProductReview` | 12 | ✓ | `Customer`، `Product`، `Store`، `StoreOrder` | CD-2: a product review. The verified-buyer badge is `orderId`, not a flag — every row names the completed order that entitles it, matched by (id, storeId, cu… |
| `product_variants` | `ProductVariant` | 20 | ✓ | `Product`، `StoreAuditEvent` |  |
| `product_views_daily` | `ProductViewDaily` | 4 | ✓ | `Product` | ق-202: product views per day, feeding «الأكثر زيارة» on the merchant's home. |
| `products` | `Product` | 48 | ✓ | `MarketCategory`، `ProductCategory`، `Store`، `StoreAuditEvent`، `StoreBrand` |  |
| `push_subscriptions` | `PushSubscription` | 13 | ✓ | `Customer`، `Merchant`، `Shopper`، `Store` | ق-322: one browser that agreed to push notifications — a market shopper's (market app) or one store's customer's (that store's app), never both (CHECK push_s… |
| `reserved_store_slugs` | `ReservedStoreSlug` | 3 |  |  | 19-د: the labels a merchant may not claim as a store slug or subdomain, because the platform answers on them. Mirrored by `services/reserved-slugs.ts` (the a… |
| `return_requests` | `ReturnRequest` | 15 | ✓ | `Customer`، `Store`، `StoreOrder` | CD-3: a shopper's return request and the merchant's answer.  This model NEVER touches money. Approving a request calls `transitionOrderStatus(..., "returned"… |
| `service_dependencies` | `ServiceDependency` | 6 |  | `Service` | kind = service (target: another service code) \| external (target: a key the server checks — mail_provider …). |
| `services` | `Service` | 8 |  |  | ق-249 — المرحلة 29: what the platform offers, as rows. A service groups capabilities; each carries a DEFAULT state the owner edits from his screen (available… |
| `settlements` | `Settlement` | 18 |  | `Merchant`، `PlatformOwner`، `PlatformStaff` | ق-401: the sums of a period are bigint; `settlementRow` hands them on as numbers. |
| `shipments` | `Shipment` | 11 | ✓ | `Store`، `StoreOrder` | Phase 33 (ق-278): a parcel as its own record. Today ONLY the `store_orders_shipment_mirror` trigger writes it — from the order's ق-246 columns, as sequence 1… |
| `shopper_addresses` | `ShopperAddress` | 15 |  | `District`، `Governorate`، `Shopper` |  |
| `shopper_coupons` | `ShopperCoupon` | 7 |  | `PlatformCoupon`، `Shopper`، `StoreOrder` | Marketplace M8b: «كوبوناتي» — a platform coupon a shopper holds; used once. |
| `shopper_email_confirmations` | `ShopperEmailConfirmation` | 7 |  | `Shopper` |  |
| `shopper_favourite_products` | `ShopperFavouriteProduct` | 4 | ✓ | `Product`، `Shopper` | Marketplace M7: «المفضّلة» — a product the shopper saved. |
| `shopper_followed_stores` | `ShopperFollowedStore` | 3 | ✓ | `Shopper`، `Store` | Marketplace M7: a store the shopper follows. |
| `shopper_inbox_reads` | `ShopperInboxRead` | 3 |  | `Shopper` |  |
| `shopper_inbox_state` | `ShopperInboxState` | 2 |  | `Shopper` | Marketplace M7: the inbox's «read everything» mark. The inbox itself is derived, not stored. |
| `shopper_marketing_pushes` | `ShopperMarketingPush` | 4 |  | `Shopper` | ق-322: one offer push sent to a shopper — what the weekly cap of three counts. |
| `shopper_partner_links` | `ShopperPartnerLink` | 6 |  | `Shopper` | Marketplace M13b (A2) — a partner app's account linked to a market shopper. |
| `shopper_points_entries` | `ShopperPointsEntry` | 7 |  | `PlatformCoupon`، `Shopper`، `StoreOrder` | Marketplace M8b: the platform points ledger. Append-only; the balance is the sum. |
| `shopper_sessions` | `ShopperSession` | 8 |  | `Shopper` |  |
| `shoppers` | `Shopper` | 17 |  |  | Marketplace M4: the market's shopper — one account across every store, signed in by phone. |
| `shopping_carts` | `ShoppingCart` | 14 | ✓ | `Customer`، `ShoppingCart`، `Store`، `StoreOrder` |  |
| `staff` | `Staff` | 9 |  |  |  |
| `staff_membership_permission_overrides` | `StaffMembershipPermissionOverride` | 6 |  | `StoreStaffMembership` |  |
| `staff_sessions` | `StaffSession` | 11 | ✓ | `MerchantMembership`، `StoreStaffMembership` |  |
| `stock_count_lines` | `StockCountLine` | 8 |  | `ProductVariant`، `StockCount` | ق-534 — one size to count. `onShelf` is what Codiq held when it was counted. |
| `stock_counts` | `StockCount` | 7 | ✓ | `ProductCategory`، `Store` | ق-534 — a count of what is on the shelf, of the whole store or one category. |
| `store_api_keys` | `StoreApiKey` | 9 | ✓ | `Store` | ق-323 (ت-9): a store's API key — read and write on catalogue, stock and orders, as its owner. |
| `store_audit_events` | `StoreAuditEvent` | 12 | ✓ | `Store` |  |
| `store_banners` | `StoreBanner` | 11 | ✓ | `Store` | PG-3: a complaint outlives the message that caused it, so the outbox link is nullable and detaches rather than cascading. ق-188 — one row per open health ale… |
| `store_brands` | `StoreBrand` | 5 | ✓ | `PlatformBrand`، `Store` | Ideas study ك-3 — a brand the store keeps and puts its products under. |
| `store_collection_products` | `StoreCollectionProduct` | 4 | ✓ | `Product`، `StoreCollection` | Phase 33 (ق-279): one product in one collection. Both references go through (id, store_id), so the database itself refuses an item that pairs two stores. |
| `store_collections` | `StoreCollection` | 8 | ✓ | `Store` | Phase 33 (ق-279): a titled, ordered list of the store's products, curated by hand (ق-271). |
| `store_couriers` | `StoreCourier` | 6 | ✓ | `Store` | Ideas study ج-10 — one of the store's own couriers. Orders keep the courier's name (ق-246); this list suggests it and puts the phone on the courier's statement. |
| `store_domains` | `StoreDomain` | 13 | ✓ | `Store` | ق-334 (24-ب): the merchant's own domain, from TXT proof to an active certificate. |
| `store_identity_requests` | `StoreIdentityRequest` | 12 | ✓ | `PlatformOwner`، `Store` | Ideas study ل-6 (ق-289): a merchant's identity document, held only while it waits. The owner's decision deletes the image and the number; the kind, who decid… |
| `store_market_metrics` | `StoreMarketMetrics` | 15 | ✓ | `Store` | Marketplace M1: the computed reputation the directory sorts by. Written only by the market-metrics job; see modules/market-stores/market-score.ts. |
| `store_marketing_settings` | `StoreMarketingSettings` | 14 | ✓ | `Store` |  |
| `store_opening_hours` | `StoreOpeningHour` | 4 | ✓ | `Store` | Marketplace M0: one row per open weekday (0 = Sunday). No row = closed that day. `closesAt` earlier than `opensAt` means the shift crosses midnight. |
| `store_option_lists` | `StoreOptionList` | 6 | ✓ | `Store` | ق-531: sizes and colours a merchant keeps for his next products. No product points at a list. |
| `store_order_counters` | `StoreOrderCounter` | 2 | ✓ | `Store` | ق-469: the last short number a store gave an order. `services/order-number.ts` alone moves it. |
| `store_orders` | `StoreOrder` | 49 | ✓ | `Coupon`، `Customer`، `ShopperCoupon`، `Store` |  |
| `store_placements` | `StorePlacement` | 5 | ✓ | `DataCell`، `Store` | ق-254 / ADR-007: which cell serves a store. Written by the database when the store is created (`stores_place_in_shared_cell`); read by `tenant-router.ts`. |
| `store_push_broadcasts` | `StorePushBroadcast` | 9 | ✓ | `Store` | ق-322: a store's message to its followers' phones — body only; title and link are fixed. |
| `store_roles` | `StoreRole` | 6 | ✓ | `Store` | Ideas study ع-3: a role the store names itself — a set of permission codes, never team.manage. |
| `store_saved_replies` | `StoreSavedReply` | 6 | ✓ | `Store` | The store's ready answers to the questions it is asked every day. |
| `store_staff_memberships` | `StoreStaffMembership` | 16 | ✓ | `Staff`، `Store`، `StoreAuditEvent`، `StoreRole` |  |
| `store_visits_daily` | `StoreVisitDaily` | 4 | ✓ | `Store` | ق-202: daily visit totals per store — no identity, no IP, no path; Baghdad calendar days. isitors is deduplicated by a first-party cookie holding only the d… |
| `store_webhook_deliveries` | `StoreWebhookDelivery` | 12 |  | `StoreWebhook` | ق-331: one event sent to one endpoint, with its attempts. |
| `store_webhooks` | `StoreWebhook` | 10 | ✓ | `Store` | ق-331 (24-د): a store's webhook endpoint — https only, signed, at most five per store. |
| `storefront_rate_limits` | `StorefrontRateLimit` | 5 |  |  |  |
| `stores` | `Store` | 97 |  | `District`، `Governorate`، `Merchant`، `PlatformOwner` |  |
| `subscription_events` | `SubscriptionEvent` | 7 |  | `Merchant`، `MerchantSubscription` | Phase 30 (ق-269): one change of billing state and why. Append-only. |
| `subscription_payment_corrections` | `SubscriptionPaymentCorrection` | 5 |  | `SubscriptionPayment` | ق-410: a payment recorded by mistake, and why. Append-only; one per payment. |
| `subscription_payments` | `SubscriptionPayment` | 18 |  | `Merchant`، `MerchantSubscription`، `PlanVersion` | Phase 30 (ق-272): one payment the owner recorded. Append-only. |
| `support_ticket_attachments` | `SupportTicketAttachment` | 7 |  | `SupportTicket` |  |
| `support_ticket_comments` | `SupportTicketComment` | 6 |  | `SupportTicket` |  |
| `support_tickets` | `SupportTicket` | 16 | ✓ | `Shopper`، `Store`، `StoreOrder` | Marketplace M7b: a support ticket, opened from a delivered order. |
| `team_messages` | `TeamMessage` | 8 | ✓ | `TeamThread` |  |
| `team_reads` | `TeamRead` | 4 |  | `TeamThread` |  |
| `team_threads` | `TeamThread` | 10 | ✓ | `Store` | Messaging ر-ج (ق-265): a store's team room or the platform's, or a one-to-one line between two members. Membership is never stored — it is asked of the live … |
| `variant_costs` | `VariantCost` | 4 | ✓ | `ProductVariant`، `Store` | Ideas study ج-2 — what a variant costs the merchant. Its own table so no catalog or storefront read can carry it; only the costs endpoints and the profit rep… |
| `verified_devices` | `VerifiedDevice` | 6 | ✓ | `Store` | ق-515 — a device that typed the code of this number in this store: it is not asked again. |
| `web_vital_samples` | `WebVitalSample` | 6 |  |  | ق-327: one speed number from a real visitor's device. Anonymous by construction — no column can name a person (no address, browser string, path, session or s… |
| `wheel_prizes` | `WheelPrize` | 12 |  | `MarketWheel`، `PlatformCoupon` | Marketplace M9: a segment of the wheel. `weight` and `stock` never leave the server. |
| `wheel_spin_grants` | `WheelSpinGrant` | 6 |  | `MarketWheel`، `Shopper`، `StoreOrder` |  |
| `wheel_spins` | `WheelSpin` | 8 |  | `MarketWheel`، `Shopper`، `WheelPrize` |  |
| `wheel_wins` | `WheelWin` | 13 |  | `MarketWheel`، `Shopper`، `ShopperAddress`، `ShopperCoupon`، `WheelPrize`، `WheelSpin` | Marketplace M9: what a spin won, and where it is. |
| `wishlist_items` | `WishlistItem` | 7 | ✓ | `Customer`، `Product`، `ProductVariant`، `Store` | CD-2: a saved variant. Variant-level on purpose — «نبّهني عند التوفر» is a question about a size, and answering it for the product would send a shopper to a … |
