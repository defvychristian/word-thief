// Word Thief board: a 4x4 letter grid with theft + gravity refill.
// Letters come from a weighted English-frequency bag. The board always holds
// at least 2 vowels, so a steal is never impossible. A wanted word is seeded
// onto a random snake path at round start, so it is always formable.

export const SIZE = 4;
export const CELLS = SIZE * SIZE;

// Small deterministic RNG (mulberry32) so a ?seed= URL replays one board.
export function makeRng(seed) {
  let a = seed >>> 0;
  return function () {
    a |= 0;
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

// Weighted letter bag, roughly English frequency.
const BAG =
  'EEEEEEEEEEEE' + // 12
  'AAAAAAAAA' + // 9
  'IIIIIIIII' + // 9
  'OOOOOOOO' + // 8
  'NNNNNN' + // 6
  'RRRRRR' + // 6
  'TTTTTT' + // 6
  'LLLL' + // 4
  'SSSS' + // 4
  'UUUU' + // 4
  'DDDD' + // 4
  'GGG' + // 3
  'BB' + 'CC' + 'MM' + 'PP' + 'FF' + 'HH' + 'VV' + 'WW' + 'YY' + // 2 each
  'K' + 'J' + 'X' + 'Q' + 'Z'; // 1 each

const VOWELS = 'AEIOU';

function drawLetter(rng) {
  return BAG[Math.floor(rng() * BAG.length)];
}

function countVowels(letters) {
  let n = 0;
  for (const ch of letters) if (VOWELS.includes(ch)) n++;
  return n;
}

// Row/col of a cell index, and the 8-directional neighbours of a cell.
export function rowOf(i) {
  return Math.floor(i / SIZE);
}
export function colOf(i) {
  return i % SIZE;
}
export function neighbours(i) {
  const r = rowOf(i);
  const c = colOf(i);
  const out = [];
  for (let dr = -1; dr <= 1; dr++) {
    for (let dc = -1; dc <= 1; dc++) {
      if (dr === 0 && dc === 0) continue;
      const nr = r + dr;
      const nc = c + dc;
      if (nr >= 0 && nr < SIZE && nc >= 0 && nc < SIZE) out.push(nr * SIZE + nc);
    }
  }
  return out;
}

export function isAdjacent(a, b) {
  return neighbours(a).includes(b);
}

// A random snake path of `length` cells (no revisits), for seeding a word.
function randomPath(rng, length) {
  const start = Math.floor(rng() * CELLS);
  const path = [start];
  const used = new Set([start]);
  while (path.length < length) {
    const last = path[path.length - 1];
    const options = neighbours(last).filter((n) => !used.has(n));
    if (options.length === 0) return randomPath(rng, length);
    const next = options[Math.floor(rng() * options.length)];
    path.push(next);
    used.add(next);
  }
  return path;
}

// Build a fresh board. Returns { letters, wantedPath }: letters is a 16-char
// array, wantedPath is the cell path spelling the wanted word (or [] if the
// wanted word is empty).
export function newBoard(rng, wantedWord) {
  const letters = [];
  for (let i = 0; i < CELLS; i++) letters.push(drawLetter(rng));
  let wantedPath = [];
  if (wantedWord) {
    wantedPath = reseedWord(letters, wantedWord, rng);
  }
  ensureVowels(letters, rng, new Set(wantedPath));
  return { letters, wantedPath };
}

// Write `word` onto a random snake path of the board (overwriting those
// cells) and return the path. Used at round start and whenever a refill
// makes the wanted word unformable again.
export function reseedWord(letters, word, rng) {
  const path = randomPath(rng, word.length);
  for (let k = 0; k < word.length; k++) {
    letters[path[k]] = word[k];
  }
  return path;
}

// Find a traceable path spelling `word` on the board (adjacent cells, no
// revisits), or null if the word cannot be traced right now.
export function findWordPath(letters, word) {
  const target = word.toUpperCase();
  const stack = [];
  for (let start = 0; start < CELLS; start++) {
    if (letters[start] !== target[0]) continue;
    stack.push([start]);
  }
  while (stack.length > 0) {
    const path = stack.pop();
    if (path.length === target.length) return path;
    const nextLetter = target[path.length];
    for (const n of neighbours(path[path.length - 1])) {
      if (path.includes(n)) continue;
      if (letters[n] === nextLetter) stack.push([...path, n]);
    }
  }
  return null;
}

// Make sure the board holds at least 2 vowels, swapping random consonants.
// Cells in `skip` (the wanted word's path) are never swapped.
function ensureVowels(letters, rng, skip) {
  let guard = 0;
  while (countVowels(letters) < 2 && guard < 40) {
    guard++;
    const consonants = [];
    for (let i = 0; i < letters.length; i++) {
      if (skip && skip.has(i)) continue;
      if (!VOWELS.includes(letters[i])) consonants.push(i);
    }
    if (consonants.length === 0) break;
    const cell = consonants[Math.floor(rng() * consonants.length)];
    letters[cell] = VOWELS[Math.floor(rng() * VOWELS.length)];
  }
}

// Steal the cells in `path`: they vanish, letters above drop down in each
// column, fresh letters fall in from the top. Returns the new letters array.
export function stealAndRefill(letters, path, rng) {
  const gone = new Set(path);
  const next = letters.slice();
  for (let c = 0; c < SIZE; c++) {
    const column = [];
    for (let r = SIZE - 1; r >= 0; r--) {
      const i = r * SIZE + c;
      if (!gone.has(i)) column.push(next[i]);
    }
    while (column.length < SIZE) column.push(drawLetter(rng));
    for (let r = SIZE - 1; r >= 0; r--) {
      next[r * SIZE + c] = column[SIZE - 1 - r];
    }
  }
  ensureVowels(next, rng);
  return next;
}

// The word spelled by a path over a letters array.
export function wordOfPath(letters, path) {
  return path.map((i) => letters[i]).join('');
}
