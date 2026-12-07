-- Messaging slice ر-أ (docs/MESSAGING_SPEC.md, ق-262): the store and its customer
-- talk inside the platform, and a rules assistant answers first.
--
-- THE OWNER'S RULE, built into the tables: every store's messages are its own.
-- A store conversation carries its store_id, NOT NULL for every store kind, and
-- the order it is about is tied to that SAME store by a composite foreign key —
-- so no row can join two stores, whatever the code above it does.
--
-- Only the kind this slice serves exists in the CHECK. The platform, team and
-- broadcast kinds of the spec arrive with their slices (ر-ب، ر-ج), each widening
-- the CHECK as it lands. There is no merchant-to-merchant kind, and never will be.

CREATE TABLE conversations (
  id                 uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  kind               text NOT NULL,
  store_id           uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  shopper_id         uuid NOT NULL REFERENCES shoppers (id) ON DELETE CASCADE,
  order_id           uuid,
  status             text NOT NULL DEFAULT 'open',
  -- The assistant answers until it hands the conversation to a person.
  assistant_active   boolean NOT NULL DEFAULT true,
  assistant_misses   integer NOT NULL DEFAULT 0,
  -- Who blocked, if anyone. One row per store and shopper, so the block is
  -- between the two of them, in both directions.
  blocked_by         text,
  blocked_at         timestamptz(6),
  last_message_at    timestamptz(6) NOT NULL DEFAULT now(),
  -- The last message FROM each side, for «unread»: the shopper has unread when
  -- the store's side (its people or the assistant) wrote after he last read;
  -- the store has unread when the shopper wrote after it last read and no
  -- assistant is answering for it.
  shopper_last_at    timestamptz(6),
  store_last_at      timestamptz(6),
  created_at         timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT conversations_kind CHECK (kind IN ('store_customer')),
  CONSTRAINT conversations_status CHECK (status IN ('open', 'waiting_store', 'waiting_customer', 'closed')),
  CONSTRAINT conversations_blocked_by CHECK (blocked_by IS NULL OR blocked_by IN ('shopper', 'store')),
  CONSTRAINT conversations_blocked_pair CHECK ((blocked_by IS NULL) = (blocked_at IS NULL)),
  CONSTRAINT conversations_misses CHECK (assistant_misses >= 0),
  CONSTRAINT conversations_order_same_store FOREIGN KEY (order_id, store_id)
    REFERENCES store_orders (id, store_id) ON DELETE SET NULL (order_id)
);
-- One conversation between a store and a shopper: the store's whole history with him in one place.
CREATE UNIQUE INDEX conversations_store_shopper_key ON conversations (store_id, shopper_id)
  WHERE kind = 'store_customer';
CREATE INDEX conversations_store_inbox_idx ON conversations (store_id, last_message_at DESC, id DESC);
CREATE INDEX conversations_shopper_inbox_idx ON conversations (shopper_id, last_message_at DESC, id DESC);

-- Who takes part, and what each has read. The store takes part as the store:
-- its owner and the employees holding messages.reply read one shared inbox.
CREATE TABLE conversation_participants (
  conversation_id  uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  party_kind       text NOT NULL,
  party_id         uuid NOT NULL,
  role             text NOT NULL DEFAULT 'member',
  last_read_at     timestamptz(6) NOT NULL DEFAULT now(),
  muted_until      timestamptz(6),
  left_at          timestamptz(6),
  created_at       timestamptz(6) NOT NULL DEFAULT now(),
  PRIMARY KEY (conversation_id, party_kind, party_id),
  CONSTRAINT conversation_participants_kind CHECK (party_kind IN ('shopper', 'store')),
  CONSTRAINT conversation_participants_role CHECK (role IN ('member', 'agent', 'observer'))
);
CREATE INDEX conversation_participants_party_idx
  ON conversation_participants (party_kind, party_id);

CREATE TABLE conversation_messages (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL REFERENCES conversations (id) ON DELETE CASCADE,
  author_kind      text NOT NULL,
  -- The shopper, merchant or employee who wrote it; null for the assistant.
  author_id        uuid,
  kind             text NOT NULL DEFAULT 'text',
  body             text NOT NULL,
  -- Built by the server (an order, a ticket, articles, buttons). Never written by a user.
  card             jsonb,
  created_at       timestamptz(6) NOT NULL DEFAULT now(),
  -- «Delete» hides the text and keeps the trace.
  deleted_at       timestamptz(6),
  CONSTRAINT conversation_messages_author_kind
    CHECK (author_kind IN ('shopper', 'merchant', 'staff', 'assistant')),
  CONSTRAINT conversation_messages_author_id
    CHECK ((author_kind = 'assistant') = (author_id IS NULL)),
  CONSTRAINT conversation_messages_kind CHECK (kind IN ('text', 'card', 'system')),
  CONSTRAINT conversation_messages_card CHECK ((kind = 'card') = (card IS NOT NULL)),
  CONSTRAINT conversation_messages_body_length CHECK (char_length(body) <= 2000)
);
CREATE INDEX conversation_messages_thread_idx
  ON conversation_messages (conversation_id, created_at, id);

-- A store employee replies with a permission of his own (spec §٢, channel ١).
ALTER TABLE staff_membership_permission_overrides
  DROP CONSTRAINT staff_membership_permission_overrides_code;
ALTER TABLE staff_membership_permission_overrides
  ADD CONSTRAINT staff_membership_permission_overrides_code CHECK (permission_code IN (
    'catalog.products.view',
    'catalog.products.create',
    'catalog.products.update',
    'catalog.products.delete',
    'catalog.categories.manage',
    'inventory.update',
    'orders.view',
    'orders.update',
    'customers.view',
    'customers.manage',
    'team.manage',
    'settings.manage',
    'catalog.trash.view',
    'catalog.trash.restore',
    'catalog.audit.view',
    'pos.sell',
    'messages.reply'
  ));
