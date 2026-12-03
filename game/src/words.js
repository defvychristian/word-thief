// Word Thief dictionary: the word list is a plain-text file (words.txt) loaded
// once at boot. Validation is an exact match against the list, so only real
// words count as steals. The wanted words come from the same list.

let WORDS = null;

// Words that can appear on the WANTED poster: 5-6 letters, loot-themed,
// all present in words.txt so they are always stealable.
export const WANTED_POOL = [
  'THIEF', 'HEIST', 'VAULT', 'JEWEL', 'BRAVE', 'GOLDEN', 'ROBBER', 'SILVER',
  'PEARL', 'CROWN', 'MASKED', 'SHADOW', 'SECRET', 'POCKET', 'SNEAKY', 'QUICK',
  'CLEVER', 'DARING', 'LOOT', 'STEAL',
].filter((w) => w.length >= 5);

// Load words.txt (same folder) into a Set. Called once at boot.
export async function loadWords() {
  if (WORDS) return WORDS;
  const res = await fetch('words.txt');
  const text = await res.text();
  WORDS = new Set(
    text
      .split(/\s+/)
      .map((w) => w.trim().toUpperCase())
      .filter((w) => w.length >= 3),
  );
  return WORDS;
}

export function wordCount() {
  return WORDS ? WORDS.size : 0;
}

export function isWord(word) {
  if (!WORDS) return false;
  return WORDS.has(word.toUpperCase());
}

// Pick a wanted word for a round: 5-6 letters, not used in an earlier round.
export function pickWanted(round, rng, used) {
  const fresh = WANTED_POOL.filter((w) => !used.has(w));
  const pool = fresh.length > 0 ? fresh : WANTED_POOL;
  const word = pool[Math.floor(rng() * pool.length)];
  used.add(word);
  return word;
}
