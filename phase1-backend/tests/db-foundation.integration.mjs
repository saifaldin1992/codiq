/**
 * ق-401 — the rules every table keeps, asked of the database itself.
 *
 *   1. A RECORD IS WRITTEN ONCE. The tables of `helpers/records.mjs` say what happened — money, stock, points, who
 *      did what. Each refuses UPDATE and DELETE by trigger, and no foreign key says «delete the
 *      parent and the record goes with it». A new table named like a record (`…_events`,
 *      `…_entries`, `…_movements`) joins the list, or says beside `NOT_RECORDS` why it is not one.
 *   2. AN ID THAT NAMES A ROW IS A FOREIGN KEY. A uuid column without one says why, below.
 *   3. AN INDEX EARNS ITS KEEP: none is the opening columns of another on the same table.
 *   4. A PERIOD ENDS AFTER IT STARTS: every table with a start and an end checks it.
 *
 * Run: pnpm db:foundation
 */
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import { RECORDS } from "./helpers/records.mjs";
import { assertSafeTestDatabaseUrl } from "./helpers/test-database-guard.ts";

assertSafeTestDatabaseUrl(process.env.CODIQ_TEST_DATABASE_URL ?? process.env.DATABASE_URL);
const { prisma } = await import("../src/db/prisma.ts");

// ── 1. records ────────────────────────────────────────────────────────────────────────────────
const NOT_RECORDS = new Map();
// Deleting a store takes its audit trail with it: written into that table's own trigger (PG-2).
const LEAVES_WITH_PARENT = new Set(["store_audit_events.store_id"]);

const guarded = await prisma.$queryRaw`
  SELECT c.relname::text AS name,
         bool_or((t.tgtype::int & 16) > 0 AND (t.tgtype::int & 3) = 3) AS on_update,
         bool_or((t.tgtype::int & 8) > 0 AND (t.tgtype::int & 3) = 3) AS on_delete
    FROM pg_trigger t JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
   WHERE NOT t.tgisinternal AND t.tgenabled <> 'D' AND p.prosrc ~* 'raise exception'
     AND p.proname ~ '(append_only|immutable|_mutation)'
   GROUP BY c.relname`;
const refuses = new Map(guarded.map((row) => [row.name, row]));
assert.deepEqual(
  RECORDS.filter((name) => !refuses.get(name)?.on_update || !refuses.get(name)?.on_delete),
  [],
  "every record table refuses UPDATE and DELETE"
);

const tables = await prisma.$queryRaw`
  SELECT relname::text AS name FROM pg_class
   WHERE relkind = 'r' AND relnamespace = 'public'::regnamespace
     AND relname ~ '(_events|_entries|_movements)$'`;
assert.deepEqual(
  tables.map((row) => row.name).filter((name) => !RECORDS.includes(name) && !NOT_RECORDS.has(name)),
  [],
  "a table named like a record is one: give it codiq_append_only(), or say why not"
);

const cascades = await prisma.$queryRaw`
  SELECT c.conrelid::regclass::text || '.' || a.attname AS key, c.confdeltype::text AS on_delete
    FROM pg_constraint c JOIN pg_attribute a ON a.attrelid = c.conrelid AND a.attnum = c.conkey[1]
   WHERE c.contype = 'f' AND c.conrelid::regclass::text = ANY(${RECORDS})
     AND c.confdeltype = 'c'
   ORDER BY 1`;
assert.deepEqual(
  cascades.map((row) => row.key).filter((key) => !LEAVES_WITH_PARENT.has(key)),
  [],
  "a record is never deleted with its parent (ON DELETE RESTRICT)"
);

// …and tried, on a row of each table whose rule is the shared function. Every other trigger is off
// (so the row needs no store, order or shopper), in a transaction that is always rolled back.
const id = randomUUID();
const ATTEMPTS = {
  inventory_movements: [
    `(store_id, product_id, delta, reason, product_name, product_sku)
     VALUES ('${id}', '${id}', 1, 'probe', 'probe', 'probe')`,
    "delta = 2",
    "product_id = NULL",
  ],
  shopper_points_entries: [
    `(shopper_id, delta, reason, coupon_id) VALUES ('${id}', 10, 'granted', '${id}')`,
    "delta = 20",
    "coupon_id = NULL",
  ],
  market_payment_events: [`(payment_id, kind) VALUES ('${id}', 'probe')`, "kind = 'other'"],
  merchant_payments: [
    `(merchant_id, direction, amount_iqd, method, paid_at, request_id, platform_owner_id,
       recorded_by_label)
     VALUES ('${id}', 'to_merchant', 1000, 'cash', now(), '${id}', '${id}', 'probe')`,
    "amount_iqd = 2000",
  ],
  subscription_payment_corrections: [
    `(payment_id, reason, recorded_by_label) VALUES ('${id}', 'probe', 'probe')`,
    "reason = 'other'",
  ],
  merchant_team_events: [
    `(merchant_id, membership_id, action) VALUES ('${id}', '${id}', 'added')`,
    "action = 'removed'",
  ],
  message_credit_entries: [
    `(merchant_id, kind, extra_delta, amount_iqd, recorded_by_label, request_id)
     VALUES ('${id}', 'topup', 500, 15000, 'probe', '${id}')`,
    "extra_delta = 1000",
  ],
  customer_reliability_lookups: [
    `(store_id, actor_kind, phone_normalized, source)
     VALUES ('${id}', 'merchant', '+9647700000000', 'lookup')`,
    "phone_normalized = '+9647700000001'",
    "phone_normalized = NULL",
  ],
  order_whatsapp_sends: [
    `(store_id, order_id, template_key, recipient_phone, message_body, actor_kind, actor_id)
     VALUES ('${id}', '${id}', 'order_created', '+9647700000000', 'probe', 'merchant', '${id}')`,
    "message_body = 'other'",
    "recipient_phone = NULL, message_body = NULL",
  ],
};

class Undo extends Error {}
/** What a freshly written row answers to the statements, in order: null when it takes them all. */
async function attempt(table, insert, ...statements) {
  try {
    await prisma.$transaction(async (tx) => {
      await tx.$executeRawUnsafe("SET LOCAL session_replication_role = replica");
      await tx.$executeRawUnsafe(`ALTER TABLE ${table} ENABLE ALWAYS TRIGGER ${table}_append_only`);
      await tx.$executeRawUnsafe(`INSERT INTO ${table} ${insert}`);
      for (const statement of statements) await tx.$executeRawUnsafe(statement);
      throw new Undo();
    });
  } catch (error) {
    if (error instanceof Undo) return null;
    return /CODIQ_APPEND_ONLY/.test(error.message) ? "append-only" : error.message;
  }
}
const shared = await prisma.$queryRaw`
  SELECT DISTINCT c.relname::text AS name FROM pg_trigger t
    JOIN pg_class c ON c.oid = t.tgrelid JOIN pg_proc p ON p.oid = t.tgfoid
   WHERE p.proname = 'codiq_append_only' ORDER BY 1`;
assert.deepEqual(
  shared.map((row) => row.name),
  Object.keys(ATTEMPTS).sort(),
  "each one is tried"
);
for (const [table, [insert, change, unlink]] of Object.entries(ATTEMPTS)) {
  const update = await attempt(table, insert, `UPDATE ${table} SET ${change}`);
  assert.equal(update, "append-only", `${table}: an edited record is refused`);
  const gone = await attempt(table, insert, `DELETE FROM ${table}`);
  assert.equal(gone, "append-only", `${table}: a deleted record is refused`);
  if (!unlink) continue;
  const empty = `UPDATE ${table} SET ${unlink}`;
  assert.equal(await attempt(table, insert, empty), null, `${table}: a link or a name is emptied`);
  const also = `UPDATE ${table} SET ${unlink}, created_at = now() - interval '1 day'`;
  const both = await attempt(table, insert, also);
  assert.equal(both, "append-only", `${table}: …and nothing else with it`);
  const refilled = await attempt(table, insert, empty, `UPDATE ${table} SET ${change}`);
  assert.equal(refilled, "append-only", `${table}: …and an emptied one is not filled again`);
}

// ── 2. ids ────────────────────────────────────────────────────────────────────────────────────
const ACTOR = "an actor: the column beside it says which table he lives in";
const SUBJECT = "the thing the row is about: the column beside it says which table it lives in";
const PARTY = "one side of a conversation: a store, a shopper, an owner or a staff member";
const PRESS = "the press of a button, minted by the screen: it names no row";
const WITHOUT_KEY = new Map([
  ["availability_overrides.created_by_id", ACTOR],
  ["availability_overrides.revoked_by_id", ACTOR],
  ["checkout_tokens.address_id", "a fifteen-minute snapshot: the shopper may delete the address"],
  ["conversation_messages.author_id", ACTOR],
  ["conversation_participants.party_id", PARTY],
  ["conversation_reports.decided_id", ACTOR],
  ["conversation_reports.reporter_id", ACTOR],
  ["customer_erasures.subject_id", SUBJECT],
  ["customer_reliability_lookups.actor_id", ACTOR],
  ["email_change_requests.subject_id", SUBJECT],
  ["incident_updates.created_by_id", ACTOR],
  ["incidents.created_by_id", ACTOR],
  ["inventory_movements.actor_id", ACTOR],
  ["inventory_reservations.inspected_by_id", ACTOR],
  ["maintenance_windows.cancelled_by_id", ACTOR],
  ["maintenance_windows.created_by_id", ACTOR],
  ["merchant_payments.request_id", PRESS],
  ["merchant_settings.updated_by_id", ACTOR],
  ["message_credit_entries.code_id", "the code is deleted after 30 days; what it took is kept"],
  ["message_credit_entries.request_id", PRESS],
  ["message_credit_entries.store_id", "a record: it stays as written when its store is gone"],
  ["order_contact_marks.actor_id", ACTOR],
  ["order_notes.author_id", ACTOR],
  ["order_prescriptions.reviewed_by_id", ACTOR],
  ["order_status_events.actor_id", ACTOR],
  ["order_whatsapp_sends.actor_id", ACTOR],
  ["password_reset_tokens.subject_id", SUBJECT],
  ["platform_audit_events.actor_id", ACTOR],
  ["platform_audit_events.entity_id", SUBJECT],
  ["platform_broadcasts.author_id", ACTOR],
  ["platform_sign_in_tries.account_id", SUBJECT],
  ["platform_thread_messages.author_id", ACTOR],
  ["pos_day_closes.actor_id", ACTOR],
  ["pos_day_closes.close_id", "minted by the till: it names the close itself"],
  ["pos_returns.actor_id", ACTOR],
  ["pos_returns.return_id", "minted by the till: it names the return itself"],
  ["pos_tickets.ticket_id", "minted by the till, offline: it names the ticket itself"],
  ["return_requests.decided_by_id", ACTOR],
  ["shopper_marketing_pushes.offer_id", SUBJECT],
  ["store_api_keys.created_by", ACTOR],
  ["store_audit_events.actor_id", ACTOR],
  ["store_audit_events.entity_id", SUBJECT],
  ["store_domains.created_by", ACTOR],
  ["store_push_broadcasts.created_by", ACTOR],
  ["store_webhook_deliveries.event_id", "the id the receiver reads, minted for the delivery"],
  ["store_webhooks.created_by", ACTOR],
  ["subscription_payments.request_id", PRESS],
  ["support_ticket_comments.author_id", ACTOR],
  ["team_messages.author_id", PARTY],
  ["team_reads.member_id", PARTY],
  ["team_threads.a_id", PARTY],
  ["team_threads.b_id", PARTY],
]);
const loose = await prisma.$queryRaw`
  SELECT c.relname || '.' || a.attname AS name
    FROM pg_attribute a
    JOIN pg_class c ON c.oid = a.attrelid AND c.relkind = 'r'
                   AND c.relnamespace = 'public'::regnamespace
   WHERE a.atttypid = 'uuid'::regtype AND a.attnum > 0 AND NOT a.attisdropped AND a.attname <> 'id'
     AND NOT EXISTS (SELECT 1 FROM pg_constraint k WHERE k.conrelid = c.oid AND k.contype = 'f'
                        AND a.attnum = ANY(k.conkey))
   ORDER BY 1`;
const names = loose.map((row) => row.name);
assert.deepEqual(
  names.filter((name) => !WITHOUT_KEY.has(name)),
  [],
  "an id that names a row is a foreign key — or WITHOUT_KEY says why it cannot be"
);
assert.deepEqual(
  [...WITHOUT_KEY.keys()].filter((name) => !names.includes(name)),
  [],
  "WITHOUT_KEY lists only what still has none"
);

// ── 3. indexes ────────────────────────────────────────────────────────────────────────────────
// A partial index that is SMALLER than the one covering it is a choice; the same one twice is not.
const covered = await prisma.$queryRaw`
  SELECT i.indexrelid::regclass::text || ' ⊂ ' || j.indexrelid::regclass::text AS pair
    FROM pg_index i
    JOIN pg_index j ON j.indrelid = i.indrelid AND j.indexrelid <> i.indexrelid
    JOIN pg_class ci ON ci.oid = i.indexrelid AND ci.relnamespace = 'public'::regnamespace
    JOIN pg_class cj ON cj.oid = j.indexrelid AND cj.relam = ci.relam
    JOIN pg_am am ON am.oid = ci.relam AND am.amname = 'btree'
   WHERE NOT i.indisunique AND i.indexprs IS NULL AND j.indexprs IS NULL
     AND pg_get_expr(i.indpred, i.indrelid) IS NOT DISTINCT FROM pg_get_expr(j.indpred, j.indrelid)
     AND (string_to_array(j.indkey::text, ' '))[1:i.indnkeyatts]
           = string_to_array(i.indkey::text, ' ')
     AND (string_to_array(j.indclass::text, ' '))[1:i.indnkeyatts]
           = string_to_array(i.indclass::text, ' ')
     AND (j.indnkeyatts > i.indnkeyatts OR j.indisunique OR i.indexrelid > j.indexrelid)
   ORDER BY 1`;
assert.deepEqual(
  covered.map((row) => row.pair),
  [],
  "an index another one already covers costs every write and serves no read"
);

// ── 4. periods ────────────────────────────────────────────────────────────────────────────────
const unchecked = await prisma.$queryRaw`
  SELECT s.table_name || '.' || e.column_name AS name
    FROM information_schema.columns s
    JOIN information_schema.columns e
      ON e.table_schema = s.table_schema AND e.table_name = s.table_name
     AND (s.column_name, e.column_name) IN (('starts_at', 'ends_at'), ('started_at', 'ends_at'),
           ('sale_starts_at', 'sale_ends_at'), ('period_from', 'period_to'))
   WHERE s.table_schema = 'public'
     AND NOT EXISTS (SELECT 1 FROM pg_constraint k
                      WHERE k.contype = 'c' AND k.conrelid = format('%I', s.table_name)::regclass
                        AND pg_get_constraintdef(k.oid) ~ format('%s >=? %s', e.column_name,
                                                                 s.column_name))
   ORDER BY 1`;
assert.deepEqual(
  unchecked.map((row) => row.name),
  [],
  "a period's end is checked against its start"
);

await prisma.$disconnect();
console.log(
  JSON.stringify({
    suite: "db-foundation",
    status: "passed",
    records: RECORDS.length,
    tried: Object.keys(ATTEMPTS).length,
    idsWithoutKey: names.length,
  })
);
