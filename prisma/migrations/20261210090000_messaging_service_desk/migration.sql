-- Messaging slice ر-أ, completed — the store's service desk.
--
-- The owner asked that customer service be finished "as Samsung's customer service"
-- (2026-12-07). What that adds to the conversation, and why each piece is here:
--
--   * A conversation is CLOSED when the matter is done, and the customer is asked to
--     rate it (score 1–5, and "was it resolved?") — Samsung ends a support chat with a
--     satisfaction survey. One rating per closing: a conversation closed, reopened and
--     closed again is rated twice.
--   * The store keeps SAVED REPLIES for the questions it answers every day.
--   * A message left unread for half an hour is mailed ONCE (spec §٥) — the assistant
--     already promises it on handing over. `notified_at` is what makes it once.
--   * The storefront's own customers (not only market shoppers) talk to their store
--     (spec §٢, channel 1): a conversation belongs to a shopper OR to a store customer.

-- ── 1. The storefront customer as the conversation's other party ────────────────
ALTER TABLE conversations ALTER COLUMN shopper_id DROP NOT NULL;
ALTER TABLE conversations ADD COLUMN customer_id uuid;
ALTER TABLE conversations
  -- The customer is the store's own row: a conversation can never pair a store with
  -- another store's customer.
  ADD CONSTRAINT conversations_customer_same_store FOREIGN KEY (customer_id, store_id)
    REFERENCES customers (id, store_id) ON DELETE CASCADE,
  ADD CONSTRAINT conversations_one_buyer CHECK (num_nonnulls(shopper_id, customer_id) = 1);
CREATE UNIQUE INDEX conversations_store_customer_key ON conversations (store_id, customer_id)
  WHERE customer_id IS NOT NULL;
CREATE INDEX conversations_customer_inbox_idx
  ON conversations (customer_id, last_message_at DESC, id DESC) WHERE customer_id IS NOT NULL;

ALTER TABLE conversations DROP CONSTRAINT conversations_blocked_by;
ALTER TABLE conversations ADD CONSTRAINT conversations_blocked_by
  CHECK (blocked_by IS NULL OR blocked_by IN ('shopper', 'customer', 'store'));

ALTER TABLE conversation_participants DROP CONSTRAINT conversation_participants_kind;
ALTER TABLE conversation_participants ADD CONSTRAINT conversation_participants_kind
  CHECK (party_kind IN ('shopper', 'customer', 'store'));

ALTER TABLE conversation_messages DROP CONSTRAINT conversation_messages_author_kind;
ALTER TABLE conversation_messages ADD CONSTRAINT conversation_messages_author_kind
  CHECK (author_kind IN ('shopper', 'customer', 'merchant', 'staff', 'assistant'));

-- ── 2. Closing, and the rating that follows it ──────────────────────────────────
ALTER TABLE conversations ADD COLUMN closed_at timestamptz(6);
UPDATE conversations SET closed_at = last_message_at WHERE status = 'closed';
ALTER TABLE conversations ADD CONSTRAINT conversations_closed_pair
  CHECK ((status = 'closed') = (closed_at IS NOT NULL));
ALTER TABLE conversations ADD CONSTRAINT conversations_id_store_unique UNIQUE (id, store_id);

CREATE TABLE conversation_ratings (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL,
  store_id         uuid NOT NULL,
  -- Which closing this rates: the conversation's closed_at when the customer rated.
  closed_at        timestamptz(6) NOT NULL,
  score            smallint NOT NULL,
  resolved         boolean NOT NULL,
  comment          text,
  created_at       timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT conversation_ratings_conversation FOREIGN KEY (conversation_id, store_id)
    REFERENCES conversations (id, store_id) ON DELETE CASCADE,
  CONSTRAINT conversation_ratings_score CHECK (score BETWEEN 1 AND 5),
  CONSTRAINT conversation_ratings_comment CHECK (comment IS NULL OR char_length(comment) <= 500),
  CONSTRAINT conversation_ratings_once UNIQUE (conversation_id, closed_at)
);
CREATE INDEX conversation_ratings_store_idx ON conversation_ratings (store_id, created_at DESC);

-- ── 3. Saved replies ────────────────────────────────────────────────────────────
CREATE TABLE store_saved_replies (
  id          uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  store_id    uuid NOT NULL REFERENCES stores (id) ON DELETE CASCADE,
  title       text NOT NULL,
  body        text NOT NULL,
  created_at  timestamptz(6) NOT NULL DEFAULT now(),
  updated_at  timestamptz(6) NOT NULL DEFAULT now(),
  CONSTRAINT store_saved_replies_title CHECK (char_length(title) BETWEEN 1 AND 60),
  CONSTRAINT store_saved_replies_body CHECK (char_length(body) BETWEEN 1 AND 2000)
);
CREATE INDEX store_saved_replies_store_idx ON store_saved_replies (store_id, created_at DESC, id DESC);

-- ── 4. The unread-message mail ──────────────────────────────────────────────────
ALTER TABLE conversation_participants ADD COLUMN notified_at timestamptz(6);

INSERT INTO notification_event_kinds (event_type, kind, description) VALUES
  ('message.unread', 'operational',
   'رسالة في محادثة لم تُقرأ نصف ساعة — بريد واحد لكلّ رسالة جديدة، وبحدّ رسالة في الساعة لكلّ محادثة.')
ON CONFLICT (event_type) DO NOTHING;
