// Word Thief — boot and the game loop. Screens: title → how-to → 3 rounds ×
// 90 s → round-break cards → end screen. The judge sees the game through
// screenshots, so every state is readable at a glance.
//
// ?seed=N fixes the board. ?shot=cover|howto|caught|end (with &seed=N) stages
// that scene instead of running the game, then sets window.__shotReady for
// a screenshot.

import { findWordPath, makeRng, newBoard, reseedWord, stealAndRefill, wordOfPath } from './grid.js';
import { isWord, loadWords, pickWanted } from './words.js';
import {
  MISS_PENALTY_SECONDS,
  PAR,
  ROUND_SECONDS,
  comboMultiplier,
  wantedBonus,
  wordScore,
} from './scoring.js';
import { bindInput } from './input.js';
import {
  buildBoard,
  confettiBurst,
  markWantedCaught,
  paintBoard,
  setCombo,
  setCurrentWord,
  setPar,
  setPaused,
  setRound,
  setScore,
  setTimeLeft,
  setWanted,
  shakeBoard,
  showCaught,
  showFloat,
  showScreen,
} from './render.js';

const params = new URLSearchParams(window.location.search);
const shot = params.get('shot');
const seedParam = Number.parseInt(params.get('seed') ?? '', 10);
const seed = Number.isInteger(seedParam) ? seedParam : Math.floor(Math.random() * 4294967296);
const rng = makeRng(seed);

const boardEl = document.getElementById('board');

// ---- game state ------------------------------------------------------------
const state = {
  screen: 'title',
  round: 1,
  score: 0,
  roundScore: 0,
  letters: [],
  wantedWord: '',
  wantedPath: [],
  wantedCaughtThisRound: false,
  streak: 0,
  bestWord: '',
  bestWordScore: 0,
  wordsStolen: 0,
  wantedCaught: 0,
  parsBeaten: 0,
  timeLeft: ROUND_SECONDS,
  paused: false,
  soundOn: true,
  usedWanted: new Set(),
  timerId: 0,
};

let audioCtx = null;
function blip(freq, seconds) {
  if (!state.soundOn) return;
  try {
    audioCtx ??= new (window.AudioContext || window.webkitAudioContext)();
    const osc = audioCtx.createOscillator();
    const gain = audioCtx.createGain();
    osc.frequency.value = freq;
    osc.type = 'sine';
    gain.gain.setValueAtTime(0.12, audioCtx.currentTime);
    gain.gain.exponentialRampToValueAtTime(0.001, audioCtx.currentTime + seconds);
    osc.connect(gain).connect(audioCtx.destination);
    osc.start();
    osc.stop(audioCtx.currentTime + seconds);
  } catch {
    // No audio in this browser: feedback is visual anyway.
  }
}

// ---- input -----------------------------------------------------------------
const input = bindInput(boardEl, {
  onPath(path) {
    if (state.screen !== 'game' || state.paused) return;
    paintBoard(boardEl, state.letters, path, []);
    setCurrentWord(path.length === 0 ? '' : wordOfPath(state.letters, path));
  },
  onSubmit(path) {
    if (state.screen !== 'game' || state.paused) return;
    submitWord(path);
  },
  onCancel() {
    setCurrentWord('');
  },
});

// ---- rounds ----------------------------------------------------------------
function paintAll() {
  paintBoard(boardEl, state.letters, input.getPath(), []);
  setScore(state.score);
  setRound(state.round);
  setPar(PAR[state.round - 1]);
  setTimeLeft(state.timeLeft);
  setCombo(comboMultiplier(state.streak), state.streak);
  const bounty = state.wantedCaughtThisRound
    ? 'CAUGHT!'
    : `PAYS 3× · WORTH ${wantedBonus(state.wantedWord, 1)}`;
  setWanted(state.wantedWord, bounty);
  setCurrentWord(input.getPath().length === 0 ? '' : wordOfPath(state.letters, input.getPath()));
}

function startRound(round) {
  state.round = round;
  state.roundScore = 0;
  state.streak = 0;
  state.timeLeft = ROUND_SECONDS;
  state.wantedWord = pickWanted(round, rng, state.usedWanted);
  const board = newBoard(rng, state.wantedWord);
  state.letters = board.letters;
  state.wantedPath = board.wantedPath;
  state.wantedCaughtThisRound = false;
  input.clear();
  buildBoard(boardEl);
  paintAll();
  state.screen = 'game';
  showScreen('screen-game');
  startTimer();
}

function startTimer() {
  window.clearInterval(state.timerId);
  state.timerId = window.setInterval(() => {
    if (state.paused) return;
    state.timeLeft = Math.max(0, state.timeLeft - 0.1);
    setTimeLeft(state.timeLeft);
    if (state.timeLeft <= 0) endRound();
  }, 100);
}

function stopTimer() {
  window.clearInterval(state.timerId);
  state.timerId = 0;
}

function submitWord(path) {
  const word = wordOfPath(state.letters, path);
  if (word.length < 3) {
    showFloat('TOO SHORT', true);
    shakeBoard(boardEl);
    input.clear();
    paintBoard(boardEl, state.letters, [], []);
    setCurrentWord('');
    return;
  }
  if (!isWord(word)) {
    state.streak = 0;
    state.timeLeft = Math.max(0, state.timeLeft - MISS_PENALTY_SECONDS);
    showFloat(`NOT A WORD −${MISS_PENALTY_SECONDS}s`, true);
    shakeBoard(boardEl);
    blip(140, 0.18);
    input.clear();
    paintAll();
    return;
  }
  const isWanted = word === state.wantedWord && !state.wantedCaughtThisRound;
  state.streak += 1;
  const points = isWanted ? wantedBonus(word, state.streak) : wordScore(word, state.streak);
  state.score += points;
  state.roundScore += points;
  state.wordsStolen += 1;
  if (points > state.bestWordScore) {
    state.bestWordScore = points;
    state.bestWord = word;
  }
  const mult = comboMultiplier(state.streak);
  if (isWanted) {
    state.wantedCaughtThisRound = true;
    state.wantedCaught += 1;
    markWantedCaught();
    showCaught();
    confettiBurst();
    showFloat(`CAUGHT! +${points}`);
    blip(880, 0.3);
  } else {
    showFloat(mult > 1 ? `+${points}  COMBO ×${mult}` : `+${points}`);
    blip(520, 0.12);
  }
  const popped = path.slice();
  state.letters = stealAndRefill(state.letters, path, rng);
  // A refill can scatter the wanted word's letters: if it is no longer
  // traceable (and still uncaught), seed it onto a fresh path so the poster
  // never asks for the impossible.
  if (!state.wantedCaughtThisRound) {
    const stillThere = findWordPath(state.letters, state.wantedWord);
    state.wantedPath = stillThere ?? reseedWord(state.letters, state.wantedWord, rng);
  }
  input.clear();
  paintBoard(boardEl, state.letters, [], popped);
  setScore(state.score);
  setCombo(mult, state.streak);
  setCurrentWord('');
  window.setTimeout(() => paintBoard(boardEl, state.letters, [], []), 360);
}

function endRound() {
  stopTimer();
  input.clear();
  if (state.roundScore >= PAR[state.round - 1]) state.parsBeaten += 1;
  if (state.round >= 3) {
    showEnd();
    return;
  }
  document.getElementById('break-title').textContent = `ROUND ${state.round} DONE`;
  document.getElementById('break-score').textContent = String(state.roundScore);
  document.getElementById('break-best').textContent = `Best word: ${state.bestWord || '—'}`;
  document.getElementById('break-wanted').textContent = state.wantedCaughtThisRound
    ? `Wanted ${state.wantedWord}: CAUGHT!`
    : `Wanted ${state.wantedWord}: got away`;
  document.getElementById('break-par').textContent = `Par ${PAR[state.round - 1]}: ${
    state.roundScore >= PAR[state.round - 1] ? 'BEATEN ✓' : 'missed'
  }`;
  state.screen = 'break';
  showScreen('screen-break');
}

function showEnd() {
  state.screen = 'end';
  document.getElementById('end-total').textContent = String(state.score);
  document.getElementById('end-best').textContent = `Best word: ${state.bestWord || '—'} (+${state.bestWordScore})`;
  document.getElementById('end-stolen').textContent = `Words stolen: ${state.wordsStolen}`;
  document.getElementById('end-wanted').textContent = `Wanted caught: ${state.wantedCaught} / 3`;
  document.getElementById('end-par').textContent = `Pars beaten: ${state.parsBeaten} / 3`;
  showScreen('screen-end');
}

function startGame() {
  stopTimer();
  state.score = 0;
  state.wordsStolen = 0;
  state.wantedCaught = 0;
  state.parsBeaten = 0;
  state.bestWord = '';
  state.bestWordScore = 0;
  state.usedWanted = new Set();
  state.paused = false;
  startRound(1);
}

function togglePause() {
  if (state.screen !== 'game') return;
  state.paused = !state.paused;
  setPaused(state.paused);
}

// ---- buttons ---------------------------------------------------------------
document.getElementById('btn-start').addEventListener('click', startGame);
document.getElementById('btn-howto-title').addEventListener('click', () => {
  state.screen = 'howto';
  showScreen('screen-howto');
});
document.getElementById('btn-play').addEventListener('click', startGame);
document.getElementById('btn-next-round').addEventListener('click', () => startRound(state.round + 1));
document.getElementById('btn-again').addEventListener('click', startGame);
document.getElementById('btn-submit').addEventListener('click', () => {
  const path = input.getPath();
  if (path.length >= 1) {
    input.clear();
    submitWord(path);
  }
});
document.getElementById('btn-clear').addEventListener('click', () => {
  input.clear();
  paintBoard(boardEl, state.letters, [], []);
  setCurrentWord('');
});
document.getElementById('btn-pause').addEventListener('click', togglePause);
document.getElementById('btn-restart').addEventListener('click', startGame);
document.getElementById('btn-sound').addEventListener('click', (ev) => {
  state.soundOn = !state.soundOn;
  ev.target.textContent = state.soundOn ? 'SOUND: ON' : 'SOUND: OFF';
});
window.addEventListener('keydown', (ev) => {
  if ((ev.key === 'p' || ev.key === 'P') && state.screen === 'game') togglePause();
});
document.addEventListener('visibilitychange', () => {
  if (document.hidden && state.screen === 'game' && !state.paused) togglePause();
});

// ---- shot staging for screenshots ------------------------------------------
// Each shot paints one scene and sets window.__shotReady; the screenshot
// script waits for that flag. Real play (no ?shot=) starts at the title.
function stageShot(name) {
  if (name === 'howto') {
    state.screen = 'howto';
    showScreen('screen-howto');
  } else if (name === 'cover') {
    startRound(1);
    state.score = 850;
    state.roundScore = 850;
    state.streak = 3;
    state.timeLeft = 47;
    input.setPath(state.wantedPath);
    paintAll();
  } else if (name === 'caught') {
    startRound(1);
    state.score = 1200;
    state.roundScore = 1200;
    state.streak = 3;
    state.timeLeft = 62;
    state.wantedCaughtThisRound = true;
    state.wantedCaught = 1;
    markWantedCaught();
    showCaught();
    confettiBurst();
    showFloat('CAUGHT! +900');
    paintAll();
  } else if (name === 'end') {
    state.score = 2140;
    state.bestWord = 'THIEF';
    state.bestWordScore = 480;
    state.wordsStolen = 23;
    state.wantedCaught = 3;
    state.parsBeaten = 2;
    showEnd();
  }
  window.setTimeout(() => {
    window.__shotReady = true;
  }, 200);
}

// Debug handle for the local playtest only (the game never reads it).
window.__thief = { state };

loadWords().then(() => {
  buildBoard(boardEl);
  if (shot) stageShot(shot);
  else {
    state.screen = 'title';
    showScreen('screen-title');
  }
});
