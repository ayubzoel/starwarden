// Boot and frame loop for STARWARDEN.
// One tiny job: own the canvas, the state machine (title -> playing ->
// paused -> game over -> playing again) and the clock. The world and the
// renderer do the work; this file only wires them together.
// A ?shot=start|play|end URL renders one frozen, seeded scene instead of
// playing, which is how the entry's screenshots are taken.
import { World } from './world.js';
import { Renderer } from './render.js';
import { Input } from './input.js';
import { SoundFX } from './audio.js';
import { buildShotScene } from './shots.js';

const canvas = document.getElementById('game');
const renderer = new Renderer(canvas);
const input = new Input(canvas);
const sfx = new SoundFX();
const params = new URLSearchParams(location.search);
const shotKind = params.get('shot');
const seed = Number(params.get('seed') || '1') || 1;

let world;
let last = performance.now();
let errors = [];

// Test hook: the playtest reads state and any page error through here.
window.__starwarden = {
  errors,
  state() {
    return {
      phase: world.phase,
      score: world.score,
      lives: world.lives,
      wave: world.wave,
      asteroids: world.asteroids.length,
      bullets: world.bullets.length,
      kills: world.kills,
      accuracy: world.shotsFired ? world.shotsHit / world.shotsFired : 0,
    };
  },
};
window.addEventListener('error', (e) => {
  errors.push(String(e.message || e.error || 'error'));
});

function resize() {
  const dpr = Math.min(window.devicePixelRatio || 1, 2);
  const w = canvas.clientWidth;
  const h = canvas.clientHeight;
  canvas.width = Math.round(w * dpr);
  canvas.height = Math.round(h * dpr);
  renderer.ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
  if (world) world.resize(w, h);
}

function loadBest() {
  try {
    return Number(localStorage.getItem('starwarden-best') || '0') || 0;
  } catch {
    return 0;
  }
}

function saveBest(score) {
  try {
    const prev = loadBest();
    if (score > prev) localStorage.setItem('starwarden-best', String(score));
  } catch {
    // Storage is a nicety, never a requirement.
  }
}

function newWorld() {
  const w = new World(canvas.clientWidth, canvas.clientHeight, (Math.random() * 1e9) | 0);
  w.best = loadBest();
  return w;
}

function frame(now) {
  const dt = Math.min((now - last) / 1000, 0.05);
  last = now;
  sfx.unlock();

  if (input.wasPressed('Enter', ' ')) {
    if (world.phase === 'title' || world.phase === 'over') {
      world.startGame();
      sfx.start();
    }
  }
  if (input.wasPressed('p', 'P', 'Escape')) {
    if (world.phase === 'playing') world.phase = 'paused';
    else if (world.phase === 'paused') world.phase = 'playing';
  }
  if (input.wasPressed('m', 'M')) sfx.toggleMute();
  if (input.wasPressed('r', 'R') && world.phase === 'over') {
    world.startGame();
    sfx.start();
  }
  const click = world.phase === 'title' || world.phase === 'over' ? input.clickPoint() : null;
  if (click) {
    world.startGame();
    sfx.start();
  }

  const wasOver = world.phase === 'over';
  world.update(dt, input, sfx);
  if (world.phase === 'over' && !wasOver) {
    saveBest(world.score);
    sfx.over();
  }
  renderer.draw(world);
  input.endFrame();
  requestAnimationFrame(frame);
}

function boot() {
  resize();
  window.addEventListener('resize', resize);
  if (shotKind) {
    // Frozen, seeded scene for a screenshot: draw once, never loop.
    world = buildShotScene(shotKind, canvas.clientWidth, canvas.clientHeight, seed);
    renderer.draw(world);
    document.title = `STARWARDEN — shot ${shotKind}`;
    return;
  }
  world = newWorld();
  requestAnimationFrame(frame);
}

if (document.readyState === 'loading') {
  document.addEventListener('DOMContentLoaded', boot);
} else {
  boot();
}
