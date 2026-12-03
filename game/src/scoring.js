// Word Thief scoring: Scrabble-like letter values, length bonus, combo
// multipliers, the wanted-word bounty, and the per-round par targets.

// Letter values by rarity (Scrabble-like).
export const LETTER_VALUES = {
  A: 1, B: 3, C: 3, D: 2, E: 1, F: 4, G: 2, H: 4, I: 1, J: 8, K: 5, L: 1,
  M: 3, N: 1, O: 1, P: 3, Q: 10, R: 1, S: 1, T: 1, U: 1, V: 4, W: 4, X: 8,
  Y: 4, Z: 10,
};

export function letterValue(ch) {
  return LETTER_VALUES[ch.toUpperCase()] ?? 1;
}

// Base value of a word before any multiplier.
export function baseScore(word) {
  let total = 0;
  for (const ch of word.toUpperCase()) total += letterValue(ch);
  return total;
}

// Combo multiplier from the current steal streak (consecutive valid steals).
// 1 steal in a row: x1. 2 in a row: x2. 3 or more: x3.
export function comboMultiplier(streak) {
  if (streak >= 3) return 3;
  if (streak === 2) return 2;
  return 1;
}

// Full value of a stolen word: base x length bonus x combo. A wanted word
// pays triple on top of that (applied by the caller via wantedBonus).
export function wordScore(word, streak) {
  const base = baseScore(word);
  const lengthBonus = 1 + 0.25 * Math.max(0, word.length - 3);
  return Math.round(base * lengthBonus * comboMultiplier(streak));
}

// Wanted-word bounty: the word's full score times three.
export function wantedBonus(word, streak) {
  return wordScore(word, streak) * 3;
}

// Par (target score) per round, index 0 = round 1.
export const PAR = [400, 600, 800];

// Seconds per round.
export const ROUND_SECONDS = 90;

// Seconds lost on an invalid word.
export const MISS_PENALTY_SECONDS = 5;
