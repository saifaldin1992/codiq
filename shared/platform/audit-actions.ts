/**
 * What the platform's log can say, written once for the server that writes it
 * (phase1-backend/src/services/platform-audit.service.ts, and the CHECK in its migrations) and the
 * screen that names each one (client/src/i18n/ar-platform-audit.ts).
 */
const PLATFORM_AUDIT_ACTIONS = [
  "registration_decided",
  "registration_mode_changed",
  "merchant_created_manually",
  // ق-225: stopping and restarting an APPROVED merchant. The reason rides the
  // metadata — «لماذا أُوقف هذا التاجر» is answered from here months later, by
  // whoever is deciding whether to lift it, or it is not answered at all.
  "merchant_suspended",
  "merchant_resumed",
  "subscription_assigned",
  "subscription_payment_recorded",
  // ق-409, ق-410: the merchant's account, and a payment written by mistake.
  "subscription_payment_corrected",
  "merchant_payment_recorded",
  "merchant_payment_corrected",
  "plan_created",
  "plan_updated",
  "upgrade_request_decided",
  "settlement_created",
  "adjustment_created",
  "logo_changed",
  "logo_cleared",
  "staff_created",
  "staff_updated",
  "staff_overrides_changed",
  "staff_removed",
  "staff_totp_reset",
  // PC-1. `owner_email_changed` is the one act on this list that changes who can
  // sign in as the platform owner — it carries both addresses in its metadata.
  "contact_details_changed",
  "owner_email_changed",
  // ق-249 (المرحلة 29): the control layer — every switch the owner throws is a row here.
  "service_state_changed",
  "capability_state_changed",
  "availability_override_set",
  "availability_override_revoked",
  "feature_flag_changed",
  "store_status_changed",
  // ق-250
  "maintenance_window_scheduled",
  "maintenance_window_cancelled",
  "incident_opened",
  "incident_updated",
  "incident_resolved",
  // ق-251
  "setting_changed",
  // Marketplace M7b
  "support_ticket_replied",
  "support_ticket_escalated",
  "support_ticket_closed",
  "platform_coupon_created",
  "platform_coupon_updated",
  "platform_coupon_stores_changed",
  "legal_document_published",
  // Messaging ر-ب. `conversation_opened` is the one READ on this list: a moderator opening a
  // conversation he is not a party to is the exception spec §٢-١ says must be written down.
  "conversation_opened",
  "conversation_support_replied",
  "conversation_escalation_resolved",
  "message_report_decided",
  "broadcast_sent",
  // ق-424
  "market_content_changed",
  "market_wheel_saved",
  "market_prize_saved",
  "market_win_decided",
  "mail_resent", // ق-427
  "message_credit_added", // ق-516
  "market_number_freed", // ق-518
  "platform_devices_ended", // ق-529
  "customers_exported", // ق-546
] as const;
export type PlatformAuditAction = (typeof PLATFORM_AUDIT_ACTIONS)[number];
