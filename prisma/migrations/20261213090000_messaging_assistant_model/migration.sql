-- Messaging ر-د (ق-266): the model assistant, measured. One row per call to the language model:
-- what it chose, what it cost in tokens and time, and whether it failed. The shopper's words are
-- NOT kept here — they are already in conversation_messages, where deleting hides them.
CREATE TABLE assistant_model_calls (
  id               uuid PRIMARY KEY DEFAULT gen_random_uuid(),
  conversation_id  uuid NOT NULL,
  store_id         uuid NOT NULL REFERENCES stores(id) ON DELETE CASCADE,
  model            text NOT NULL,
  outcome          text NOT NULL,
  action           text,
  input_tokens     integer NOT NULL DEFAULT 0,
  output_tokens    integer NOT NULL DEFAULT 0,
  latency_ms       integer NOT NULL DEFAULT 0,
  created_at       timestamptz NOT NULL DEFAULT now(),
  -- The conversation of THIS store (the same composite key the ratings use).
  CONSTRAINT assistant_model_calls_conversation FOREIGN KEY (conversation_id, store_id)
    REFERENCES conversations(id, store_id) ON DELETE CASCADE,
  CONSTRAINT assistant_model_calls_outcome
    CHECK (outcome IN ('routed', 'unclear', 'rejected', 'failed')),
  CONSTRAINT assistant_model_calls_action
    CHECK (action IS NULL OR action IN ('orders', 'cancel', 'problem', 'delivery', 'human', 'articles')),
  -- Only a routed call chose an answer.
  CONSTRAINT assistant_model_calls_routed CHECK ((outcome = 'routed') = (action IS NOT NULL)),
  CONSTRAINT assistant_model_calls_counts
    CHECK (input_tokens >= 0 AND output_tokens >= 0 AND latency_ms >= 0)
);

CREATE INDEX assistant_model_calls_created_idx ON assistant_model_calls (created_at DESC);
CREATE INDEX assistant_model_calls_conversation_idx ON assistant_model_calls (conversation_id);
CREATE INDEX assistant_model_calls_store_idx ON assistant_model_calls (store_id, created_at DESC);
