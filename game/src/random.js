// Deterministic seeded random: the same seed always fights the same battle,
// so screenshot staging and replays land on identical states.

let state = 1;

export function seedRandom(seed) {
  state = (seed >>> 0) || 1;
  // Warm up so small seeds diverge immediately.
  for (let i = 0; i < 8; i++) nextRandom();
}

export function nextRandom() {
  // mulberry32
  state = (state + 0x6d2b79f5) >>> 0;
  let t = state;
  t = Math.imul(t ^ (t >>> 15), t | 1);
  t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
}

export function rollPercent() {
  return Math.floor(nextRandom() * 100) + 1; // 1..100
}

export function pickFrom(list) {
  return list[Math.floor(nextRandom() * list.length)];
}

// A stable hash for per-tile decoration, independent of the battle stream.
export function tileHash(x, y, salt = 0) {
  let h = (x * 374761393 + y * 668265263 + salt * 2246822519) >>> 0;
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}
