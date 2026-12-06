// Pinehollow — a small seeded random source. The world is generated from
// one seed, so the same seed always grows the same valley, and the
// screenshot staging can rebuild an exact scene.
export function mulberry32(seed) {
  let a = seed >>> 0;
  return function next() {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// A friendly wrapper around a seeded stream: ranges, integers, picks and
// coin flips, all reproducible from the seed.
export function makeRng(seed) {
  const next = mulberry32(seed);
  return {
    next,
    // A float in [min, max).
    range(min, max) {
      return min + next() * (max - min);
    },
    // An integer in [min, max] inclusive.
    int(min, max) {
      return min + Math.floor(next() * (max - min + 1));
    },
    // One element of the array, uniformly.
    pick(items) {
      return items[Math.floor(next() * items.length)];
    },
    // True with the given probability (0..1).
    chance(p) {
      return next() < p;
    },
  };
}
