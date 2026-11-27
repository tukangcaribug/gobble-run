// A small seeded random source: the same seed deals the same run, which is what makes
// the screenshot scenes and the autopilot tests repeatable. Mulberry32, kept as one closure
// so the world can own a private stream of rolls.

export function createRandom(seed) {
  let state = seed >>> 0;
  return function random() {
    state = (state + 0x6d2b79f5) >>> 0;
    let mixed = state;
    mixed = Math.imul(mixed ^ (mixed >>> 15), 1 | mixed);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}

/** A roll inside [min, max): the world's shorthand for a jittered value. */
export function roll(random, min, max) {
  return min + random() * (max - min);
}

/** Pick one entry of `list` on a roll of `random`. */
export function pick(random, list) {
  return list[Math.floor(random() * list.length)];
}
