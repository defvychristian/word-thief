// Word Thief rendering: DOM only (crisp big type in screenshots). The game
// owns the state; this module owns the pixels: board tiles, HUD numbers,
// wanted poster, combo, floating scores, the CAUGHT! stamp and confetti.

const $ = (id) => document.getElementById(id);

export function buildBoard(boardEl) {
  boardEl.innerHTML = '';
  for (let i = 0; i < 16; i++) {
    const tile = document.createElement('div');
    tile.className = 'tile';
    tile.dataset.cell = String(i);
    tile.textContent = '';
    boardEl.appendChild(tile);
  }
}

// Paint the board letters and the traced (gold) path. `popped` marks tiles
// that just vanished in a steal, for the pop animation.
export function paintBoard(boardEl, letters, traced, popped) {
  const tiles = boardEl.children;
  for (let i = 0; i < 16; i++) {
    const tile = tiles[i];
    tile.textContent = letters[i];
    tile.classList.toggle('traced', traced.includes(i));
    tile.classList.toggle('pop', popped ? popped.includes(i) : false);
  }
}

export function shakeBoard(boardEl) {
  for (const tile of boardEl.children) tile.classList.add('shake');
  window.setTimeout(() => {
    for (const tile of boardEl.children) tile.classList.remove('shake');
  }, 320);
}

export function setScore(value) {
  $('hud-score').textContent = String(value);
}
export function setRound(round) {
  $('hud-round').textContent = `${round} / 3`;
}
export function setPar(par) {
  $('hud-par').textContent = String(par);
}
export function setTimeLeft(seconds) {
  const s = Math.max(0, Math.ceil(seconds));
  $('hud-time').textContent = `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
  $('timer-fill').style.width = `${Math.max(0, (seconds / 90) * 100)}%`;
}
export function setCombo(mult, streak) {
  const el = $('combo');
  el.textContent = streak >= 2 ? `COMBO ×${mult} — ${streak} IN A ROW!` : 'COMBO ×1';
  el.classList.toggle('hot', mult >= 3);
}
export function setWanted(word, bountyText) {
  $('wanted-word').textContent = word;
  $('wanted-bounty').textContent = bountyText;
  $('wanted').classList.remove('caught');
}
export function markWantedCaught() {
  $('wanted').classList.add('caught');
}
export function setCurrentWord(word) {
  $('current-word').textContent = word === '' ? '\u00a0' : word;
}

export function showFloat(text, isMiss) {
  const layer = $('float-layer');
  const el = document.createElement('div');
  el.className = 'float-score' + (isMiss ? ' miss' : '');
  el.textContent = text;
  layer.appendChild(el);
  window.setTimeout(() => el.remove(), 1150);
}

export function showCaught() {
  $('caught').classList.remove('hidden');
  window.setTimeout(() => $('caught').classList.add('hidden'), 1400);
}

const CONFETTI_COLORS = ['#ffd94d', '#ff8c42', '#7ee081', '#6cb4ff', '#ff6b9d', '#f3e5c0'];
export function confettiBurst() {
  const box = $('confetti');
  box.innerHTML = '';
  for (let i = 0; i < 48; i++) {
    const piece = document.createElement('div');
    piece.className = 'confetti-piece';
    piece.style.left = `${4 + Math.random() * 92}%`;
    piece.style.background = CONFETTI_COLORS[i % CONFETTI_COLORS.length];
    piece.style.animationDelay = `${Math.random() * 0.35}s`;
    box.appendChild(piece);
  }
  window.setTimeout(() => {
    box.innerHTML = '';
  }, 2000);
}

const SCREENS = ['screen-title', 'screen-howto', 'screen-game', 'screen-break', 'screen-end'];
export function showScreen(name) {
  for (const id of SCREENS) $(id).classList.toggle('hidden', id !== name);
  if (name !== 'screen-game') $('paused').classList.add('hidden');
}

export function setPaused(on) {
  $('paused').classList.toggle('hidden', !on);
}
