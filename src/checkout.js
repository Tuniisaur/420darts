// Precomputed, pruned, and cached checkout solver for double-out darts (301/501).

const SETUP_DARTS = (() => {
  const list = [];
  for (let i = 20; i >= 1; i--) {
    list.push({ value: i * 3, label: `T${i}`, isTriple: true });
  }
  list.push({ value: 50, label: 'BULL', isTriple: false });
  for (let i = 20; i >= 1; i--) {
    list.push({ value: i * 2, label: `D${i}`, isTriple: false });
  }
  list.push({ value: 25, label: '25', isTriple: false });
  for (let i = 20; i >= 1; i--) {
    list.push({ value: i, label: `S${i}`, isTriple: false });
  }
  return list;
})();

const FINISH_DARTS = (() => {
  const list = [{ value: 50, label: 'BULL' }];
  for (let i = 20; i >= 1; i--) {
    list.push({ value: i * 2, label: `D${i}` });
  }
  return list;
})();

const FINISH_BY_VALUE = new Map(FINISH_DARTS.map(f => [f.value, f.label]));
const DART_VALUE = new Map([
  ['BULL', 50],
  ['25', 25],
  ...Array.from({ length: 20 }, (_, i) => [`S${i + 1}`, i + 1]),
  ...Array.from({ length: 20 }, (_, i) => [`D${i + 1}`, (i + 1) * 2]),
  ...Array.from({ length: 20 }, (_, i) => [`T${i + 1}`, (i + 1) * 3]),
]);

const CACHE = new Map();

export function getCheckoutSuggestions(remaining, dartsLeft) {
  if (!Number.isInteger(remaining) || remaining < 2 || remaining > 170 || dartsLeft < 1) {
    return [];
  }
  const slotsCap = Math.min(3, Math.floor(dartsLeft));
  const key = `${remaining}:${slotsCap}`;
  if (CACHE.has(key)) return CACHE.get(key);

  const found = new Map();

  function search(prefix, left, slots, triplesCount) {
    if (left < 2 || left > slots * 60) return;
    const directFinish = FINISH_BY_VALUE.get(left);
    if (directFinish) {
      const route = [...prefix, directFinish];
      const id = route.join('|');
      if (!found.has(id)) {
        found.set(id, {
          route,
          len: route.length,
          triples: triplesCount,
          firstValue: DART_VALUE.get(route[0]) || 0,
        });
      }
    }
    if (slots <= 1) return;
    const maxNext = left - 2;
    const minNext = left - (slots - 1) * 60;
    for (let i = 0; i < SETUP_DARTS.length; i++) {
      const dart = SETUP_DARTS[i];
      if (dart.value > maxNext || dart.value < minNext) continue;
      prefix.push(dart.label);
      search(prefix, left - dart.value, slots - 1, triplesCount + (dart.isTriple ? 1 : 0));
      prefix.pop();
    }
  }

  search([], remaining, slotsCap, 0);

  const sorted = [...found.values()]
    .sort((a, b) => a.len - b.len || b.triples - a.triples || b.firstValue - a.firstValue)
    .slice(0, 3)
    .map(entry => entry.route);

  CACHE.set(key, sorted);
  return sorted;
}
