// Word Thief input: mouse drag / click-click tracing plus keyboard typing.
// Every path is a chain of neighbouring tiles (8 directions), each tile used
// at most once per word. The module only reports paths — the game decides
// whether a word is a steal.
//
// Callbacks (all supplied by main.js):
//   onPath(path)    — the traced path changed (render the gold trail)
//   onSubmit(path)  — the player asked to steal the traced word
//   onCancel()      — the player cancelled the trace (Esc / right-click)

import { isAdjacent, neighbours } from './grid.js';

export function bindInput(boardEl, callbacks) {
  let path = [];
  let dragging = false;
  let dragged = false; // did this press actually drag across tiles?

  function setPath(next) {
    path = next;
    callbacks.onPath(path);
  }

  function tryAppend(cell) {
    if (path.length === 0) {
      setPath([cell]);
      return;
    }
    const last = path[path.length - 1];
    if (cell === last) {
      setPath(path.slice(0, -1));
      return;
    }
    if (path.includes(cell)) return;
    if (isAdjacent(last, cell)) setPath([...path, cell]);
  }

  function cancel() {
    if (path.length === 0) return;
    setPath([]);
    callbacks.onCancel();
  }

  boardEl.addEventListener('pointerdown', (ev) => {
    const tile = ev.target.closest('.tile');
    if (!tile) return;
    ev.preventDefault();
    const cell = Number(tile.dataset.cell);
    if (ev.button === 2) {
      cancel();
      return;
    }
    dragging = true;
    dragged = false;
    tryAppend(cell);
  });

  boardEl.addEventListener('pointerover', (ev) => {
    if (!dragging) return;
    const tile = ev.target.closest('.tile');
    if (!tile) return;
    const cell = Number(tile.dataset.cell);
    // Browsers can re-fire pointerover for the tile already under the
    // pointer (e.g. after the traced-class repaint). Re-entering the last
    // tile must NOT pop it — that made drags toggle tiles off again.
    // Backtracking stays available via clicking the last tile or Backspace.
    if (path.length > 0 && cell === path[path.length - 1]) return;
    const before = path.length;
    tryAppend(cell);
    if (path.length !== before) dragged = true;
  });

  window.addEventListener('pointerup', () => {
    if (!dragging) return;
    dragging = false;
    // A real drag across tiles steals on release; a single tap just selects.
    if (dragged && path.length >= 3) {
      const stolen = path;
      setPath([]);
      callbacks.onSubmit(stolen);
    }
  });

  boardEl.addEventListener('contextmenu', (ev) => ev.preventDefault());

  // Keyboard: type letters to trace (greedy adjacent match), Enter steals,
  // Backspace pops the last tile, Esc cancels.
  window.addEventListener('keydown', (ev) => {
    if (ev.key === 'Escape') {
      cancel();
      return;
    }
    if (ev.key === 'Enter') {
      if (path.length >= 1) {
        const stolen = path;
        setPath([]);
        callbacks.onSubmit(stolen);
      }
      return;
    }
    if (ev.key === 'Backspace') {
      if (path.length > 0) setPath(path.slice(0, -1));
      ev.preventDefault();
      return;
    }
    if (/^[a-zA-Z]$/.test(ev.key)) {
      const letter = ev.key.toUpperCase();
      const tiles = [...boardEl.children];
      if (path.length === 0) {
        const first = tiles.findIndex((t) => t.textContent === letter);
        if (first >= 0) setPath([first]);
      } else {
        const last = path[path.length - 1];
        const next = neighbours(last).find(
          (n) => !path.includes(n) && tiles[n].textContent === letter,
        );
        if (next !== undefined) setPath([...path, next]);
      }
    }
  });

  return {
    getPath: () => path,
    clear: () => setPath([]),
    setPath: (next) => setPath(next),
    wordOf: () => path.map((i) => boardEl.children[i].textContent).join(''),
  };
}
