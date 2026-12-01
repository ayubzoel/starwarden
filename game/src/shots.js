// Deterministic screenshot scenes for STARWARDEN.
// One tiny job: build a frozen, seeded World for each ?shot= value the
// maker asks for, so a screenshot taken of it is the same every time.
//   start — the title screen over a living sky
//   play  — mid-game, wave 2, after 8 simulated seconds with the
//           scripted pilot steering and firing
//   end   — the game-over screen with a final score
// Real play never uses these: they only stage the frame the camera sees.
import { World } from './world.js';

function ambientSky(world, count, seed) {
  // A few asteroids drifting past the star, for a title backdrop.
  let s = seed;
  const rnd = () => {
    s = (s * 1664525 + 1013904223) >>> 0;
    return s / 4294967296;
  };
  for (let i = 0; i < count; i++) {
    const type = ['rock', 'shard', 'split'][Math.floor(rnd() * 3)];
    world.spawnAsteroid(type);
    const a = world.asteroids[world.asteroids.length - 1];
    a.x = world.cx + (rnd() - 0.5) * world.w * 0.9;
    a.y = world.cy + (rnd() - 0.5) * world.h * 0.8;
  }
}

export function buildShotScene(kind, width, height, seed) {
  if (kind === 'start') {
    const world = new World(width, height, seed);
    world.phase = 'title';
    world.best = 1840;
    ambientSky(world, 7, seed);
    // Settle the sky a little so rocks sit mid-frame, not at the edge.
    for (let i = 0; i < 90; i++) {
      for (const a of world.asteroids) {
        a.x += a.vx * 0.45 * (1 / 60);
        a.y += a.vy * 0.45 * (1 / 60);
        a.rot += a.rotV * (1 / 60);
      }
    }
    world.time = 3.2;
    return world;
  }

  if (kind === 'end') {
    const world = new World(width, height, seed);
    world.phase = 'over';
    world.score = 1840;
    world.best = 1840;
    world.wave = 4;
    world.lives = 0;
    world.lastDeath = 'star';
    ambientSky(world, 6, seed + 5);
    for (let i = 0; i < 60; i++) {
      for (const a of world.asteroids) {
        a.x += a.vx * 0.45 * (1 / 60);
        a.y += a.vy * 0.45 * (1 / 60);
      }
    }
    world.burst(world.cx, world.cy, '#ffd76a', 18, 160);
    world.time = 2.0;
    return world;
  }

  // play: 15 simulated seconds of real play with the scripted pilot.
  const world = new World(width, height, seed);
  world.startGame();
  for (let i = 0; i < 900; i++) {
    world.autoPilot(1 / 60);
    if (world.phase === 'over') break;
  }
  // If the pilot died early, top the scene back up so the frame is dense.
  if (world.phase === 'over') {
    world.phase = 'playing';
    world.lives = 2;
    world.score = Math.max(world.score, 640);
    world.wave = Math.max(world.wave, 2);
  }
  // Stage a busy frame: enough asteroids to read at a glance, pulled
  // inside the field where the camera can see them, one power-up
  // floating where the ship can reach it, and a few shots mid-flight.
  while (world.asteroids.length < 10) world.spawnAsteroid(world.pickType());
  for (const a of world.asteroids) {
    if (a.x < 40 || a.x > width - 40 || a.y < 40 || a.y > height - 40) {
      scatterAsteroid(world, a);
    }
  }
  if (world.powerups.length === 0) {
    world.powerups.push({
      kind: 'triple',
      x: world.cx + world.orbitMax * 0.9,
      y: world.cy - world.orbitMax * 0.55,
      vx: 0, vy: 0, life: 9, pulse: 0,
    });
  }
  const p = world.shipPos();
  const targets = [...world.asteroids]
    .sort((a, b) => (a.x - p.x) ** 2 + (a.y - p.y) ** 2 - ((b.x - p.x) ** 2 + (b.y - p.y) ** 2))
    .slice(0, 3);
  for (const t of targets) {
    world.fire(Math.atan2(t.y - p.y, t.x - p.x));
  }
  for (const b of world.bullets) {
    b.x += b.vx * 0.35;
    b.y += b.vy * 0.35;
    b.life -= 0.35;
  }
  world.time = 15.0;
  return world;
}

// Move an asteroid to a visible spot inside the field, still drifting
// at the star, so the staged play frame reads as a busy arcade screen.
function scatterAsteroid(world, a) {
  // Rejection-sample a point inside the frame, clear of the star.
  let x = world.cx;
  let y = world.cy;
  for (let tries = 0; tries < 12; tries++) {
    x = 60 + world.rng() * (world.w - 120);
    y = 60 + world.rng() * (world.h - 120);
    const d = Math.hypot(x - world.cx, y - world.cy);
    if (d > 170 && d < 560) break;
  }
  a.x = x;
  a.y = y;
  const ang = Math.atan2(world.cy - y, world.cx - x);
  const speed = 42 + world.rng() * 24;
  const tang = (world.rng() - 0.5) * 0.6;
  a.vx = (Math.cos(ang) - Math.sin(ang) * tang) * speed;
  a.vy = (Math.sin(ang) + Math.cos(ang) * tang) * speed;
}
