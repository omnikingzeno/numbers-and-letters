// Random helpers. Each takes its source of randomness, so the daily challenge can
// use a seeded one that gives everybody the same puzzle.

export function shuffle(items, random = Math.random) {
  const shuffled = [...items];
  for (let i = shuffled.length - 1; i > 0; i -= 1) {
    const j = Math.floor(random() * (i + 1));
    [shuffled[i], shuffled[j]] = [shuffled[j], shuffled[i]];
  }
  return shuffled;
}

export const drawTiles = (tiles, count, random) => shuffle(tiles, random).slice(0, count);

export const pick = (items, random) => items[Math.floor(random() * items.length)];

// The same text always gives the same sequence of numbers from 0 up to 1.
export function seededRandom(text) {
  let state = 2166136261; // FNV-1a hash of the text
  for (const character of text) {
    state = Math.imul(state ^ character.codePointAt(0), 16777619);
  }
  return () => { // Mulberry32
    state = (state + 0x6d2b79f5) | 0;
    let mixed = Math.imul(state ^ (state >>> 15), 1 | state);
    mixed = (mixed + Math.imul(mixed ^ (mixed >>> 7), 61 | mixed)) ^ mixed;
    return ((mixed ^ (mixed >>> 14)) >>> 0) / 4294967296;
  };
}
