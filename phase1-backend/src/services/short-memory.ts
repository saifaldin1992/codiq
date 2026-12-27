/**
 * ق-548 — an answer kept a short while in this process: whoever asks again within it, or while it
 * is still being read, gets the same one. For numbers that may be a minute old, never for money a
 * decision rests on. An answer that failed is not kept.
 */
export function remembered<K, V>(keepMs: number, read: (key: K) => Promise<V>) {
  const held = new Map<K, { until: number; answer: Promise<V> }>();
  return (key: K): Promise<V> => {
    const known = held.get(key);
    if (known && known.until > Date.now()) return known.answer;
    const answer = read(key);
    held.set(key, { until: Date.now() + keepMs, answer });
    answer.catch(() => held.delete(key));
    return answer;
  };
}
