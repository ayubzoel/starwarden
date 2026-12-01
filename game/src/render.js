// All drawing for STARWARDEN: the scene, the HUD and the screens.
// One tiny job: turn a World into pixels. Nothing here changes state.
// The HUD is drawn on the canvas so it is baked into every screenshot:
// score at the top, lives in a corner, the wave number, and a game over
// that shows the final score.
import { ASTEROID_TYPES } from './world.js';

export class Renderer {
  constructor(canvas) {
    this.canvas = canvas;
    this.ctx = canvas.getContext('2d');
    // Touch-first devices get tap prompts instead of keyboard prompts.
    // Match the CSS rule that shows the touch buttons: a coarse pointer
    // or a narrow screen (headless emulation reports a fine pointer even
    // with touch enabled, so the width clause is the reliable one).
    this.coarse = false;
    try {
      this.coarse = window.matchMedia('(pointer: coarse)').matches
        || window.innerWidth <= 700;
    } catch {
      this.coarse = false;
    }
  }

  text(str, x, y, size, color, align = 'center', weight = 800) {
    const ctx = this.ctx;
    ctx.font = `${weight} ${size}px 'Trebuchet MS', Verdana, sans-serif`;
    ctx.textAlign = align;
    ctx.textBaseline = 'middle';
    ctx.fillStyle = color;
    ctx.fillText(str, x, y);
  }

  glowText(str, x, y, size, color, glow, align = 'center', weight = 800) {
    const ctx = this.ctx;
    ctx.save();
    ctx.shadowColor = glow;
    ctx.shadowBlur = size * 0.5;
    this.text(str, x, y, size, color, align, weight);
    ctx.restore();
  }

  draw(world) {
    const ctx = this.ctx;
    const { w, h, u } = world;
    ctx.save();
    if (world.shake > 0) {
      ctx.translate((Math.random() - 0.5) * world.shake, (Math.random() - 0.5) * world.shake);
    }
    this.drawBackground(world);
    this.drawStar(world);
    this.drawPowerups(world);
    this.drawAsteroids(world);
    this.drawBullets(world);
    this.drawParticles(world);
    if (world.phase !== 'title') this.drawShip(world);
    this.drawPopups(world);
    ctx.restore();

    // Red flash on a lost life.
    if (world.flash > 0) {
      ctx.fillStyle = `rgba(255, 60, 60, ${(world.flash * 0.28).toFixed(3)})`;
      ctx.fillRect(0, 0, w, h);
    }

    if (world.phase === 'playing' || world.phase === 'paused') this.drawHUD(world);
    if (world.bannerTimer > 0 && world.banner) this.drawBanner(world);
    if (world.messageTimer > 0 && world.message) this.drawMessage(world);
    if (world.phase === 'title') this.drawTitle(world);
    if (world.phase === 'paused') this.drawPause(world);
    if (world.phase === 'over') this.drawGameOver(world);
  }

  drawBackground(world) {
    const ctx = this.ctx;
    const { w, h } = world;
    const grad = ctx.createLinearGradient(0, 0, 0, h);
    grad.addColorStop(0, '#070b24');
    grad.addColorStop(0.55, '#0a1030');
    grad.addColorStop(1, '#04061a');
    ctx.fillStyle = grad;
    ctx.fillRect(0, 0, w, h);

    for (const n of world.nebulae) {
      const g = ctx.createRadialGradient(n.x, n.y, 0, n.x, n.y, n.r);
      g.addColorStop(0, `hsla(${n.hue}, 70%, 45%, 0.20)`);
      g.addColorStop(1, 'hsla(0, 0%, 0%, 0)');
      ctx.fillStyle = g;
      ctx.fillRect(n.x - n.r, n.y - n.r, n.r * 2, n.r * 2);
    }

    for (const s of world.stars) {
      const a = 0.35 + 0.55 * Math.abs(Math.sin(s.tw));
      ctx.fillStyle = `rgba(255, 255, 255, ${a.toFixed(3)})`;
      ctx.beginPath();
      ctx.arc(s.x, s.y, s.r, 0, Math.PI * 2);
      ctx.fill();
    }

    // Soft vignette so the eye stays on the star.
    const v = ctx.createRadialGradient(
      world.cx, world.cy, Math.min(w, h) * 0.35,
      world.cx, world.cy, Math.max(w, h) * 0.75,
    );
    v.addColorStop(0, 'rgba(0,0,0,0)');
    v.addColorStop(1, 'rgba(0,0,10,0.5)');
    ctx.fillStyle = v;
    ctx.fillRect(0, 0, w, h);
  }

  drawStar(world) {
    const ctx = this.ctx;
    const { cx, cy, starR, u, time } = world;
    const pulse = 1 + Math.sin(time * 2.2) * 0.05;
    const r = starR * pulse;

    const glow = ctx.createRadialGradient(cx, cy, 0, cx, cy, r * 3.2);
    glow.addColorStop(0, 'rgba(255, 214, 106, 0.55)');
    glow.addColorStop(0.4, 'rgba(255, 170, 60, 0.18)');
    glow.addColorStop(1, 'rgba(255, 170, 60, 0)');
    ctx.fillStyle = glow;
    ctx.beginPath();
    ctx.arc(cx, cy, r * 3.2, 0, Math.PI * 2);
    ctx.fill();

    const body = ctx.createRadialGradient(cx - r * 0.3, cy - r * 0.3, r * 0.1, cx, cy, r);
    body.addColorStop(0, '#fff6d8');
    body.addColorStop(0.55, '#ffd76a');
    body.addColorStop(1, '#ff9d3c');
    ctx.fillStyle = body;
    ctx.beginPath();
    ctx.arc(cx, cy, r, 0, Math.PI * 2);
    ctx.fill();

    // Orbit guide rings.
    ctx.strokeStyle = 'rgba(120, 180, 255, 0.14)';
    ctx.lineWidth = 1;
    ctx.beginPath();
    ctx.arc(cx, cy, world.orbitMin, 0, Math.PI * 2);
    ctx.stroke();
    ctx.beginPath();
    ctx.arc(cx, cy, world.orbitMax, 0, Math.PI * 2);
    ctx.stroke();

    // Shield ring while the star shield holds.
    if (world.shield) {
      ctx.strokeStyle = 'rgba(124, 252, 154, 0.85)';
      ctx.lineWidth = 3 * u;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 10 * u, 0, Math.PI * 2);
      ctx.stroke();
    }
    if (world.starInvuln > 0 && Math.floor(time * 10) % 2 === 0) {
      ctx.strokeStyle = 'rgba(255, 120, 120, 0.7)';
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(cx, cy, r + 6 * u, 0, Math.PI * 2);
      ctx.stroke();
    }
  }

  drawShip(world) {
    const ctx = this.ctx;
    const { u, time } = world;
    if (!world.ship.alive) return;
    if (world.ship.invuln > 0 && Math.floor(time * 12) % 2 === 0) return; // blink
    const p = world.shipPos();
    const aim = world.nearestAsteroid(p.x, p.y);
    const facing = aim
      ? Math.atan2(aim.y - p.y, aim.x - p.x)
      : world.ship.angle + Math.PI / 2;

    ctx.save();
    ctx.translate(p.x, p.y);
    ctx.rotate(facing);
    ctx.shadowColor = '#5ff2ff';
    ctx.shadowBlur = 14 * u;
    // Sleek dart hull.
    ctx.fillStyle = '#5ff2ff';
    ctx.beginPath();
    ctx.moveTo(18 * u, 0);
    ctx.lineTo(-10 * u, -10 * u);
    ctx.lineTo(-5 * u, 0);
    ctx.lineTo(-10 * u, 10 * u);
    ctx.closePath();
    ctx.fill();
    ctx.shadowBlur = 0;
    ctx.fillStyle = '#e8feff';
    ctx.beginPath();
    ctx.moveTo(12 * u, 0);
    ctx.lineTo(-4 * u, -4.5 * u);
    ctx.lineTo(-2 * u, 0);
    ctx.lineTo(-4 * u, 4.5 * u);
    ctx.closePath();
    ctx.fill();
    // Engine flame.
    const flick = 8 + Math.sin(time * 31) * 3;
    ctx.fillStyle = '#ffb347';
    ctx.beginPath();
    ctx.moveTo(-10 * u, -4 * u);
    ctx.lineTo(-(10 + flick) * u, 0);
    ctx.lineTo(-10 * u, 4 * u);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawAsteroids(world) {
    const ctx = this.ctx;
    const { u } = world;
    for (const a of world.asteroids) {
      const t = ASTEROID_TYPES[a.type];
      ctx.save();
      ctx.translate(a.x, a.y);
      ctx.rotate(a.rot);
      ctx.shadowColor = t.color;
      ctx.shadowBlur = 10 * u;
      ctx.fillStyle = t.color;
      ctx.beginPath();
      ctx.arc(0, 0, a.r, 0, Math.PI * 2);
      ctx.fill();
      ctx.shadowBlur = 0;
      // Darker core and craters, so each rock reads as a rock.
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.beginPath();
      ctx.arc(-a.r * 0.15, -a.r * 0.1, a.r * 0.62, 0, Math.PI * 2);
      ctx.fill();
      ctx.fillStyle = 'rgba(0, 0, 0, 0.35)';
      for (const c of a.craters) {
        ctx.beginPath();
        ctx.arc(Math.cos(c.a) * c.d * a.r, Math.sin(c.a) * c.d * a.r, c.r * a.r, 0, Math.PI * 2);
        ctx.fill();
      }
      // Rim light.
      ctx.strokeStyle = 'rgba(255, 255, 255, 0.35)';
      ctx.lineWidth = 1.5 * u;
      ctx.beginPath();
      ctx.arc(0, 0, a.r - 1, -2.4, -0.6);
      ctx.stroke();
      // Brutes show their hit points.
      if (a.maxHp > 1) {
        ctx.rotate(-a.rot);
        ctx.fillStyle = '#ffffff';
        ctx.font = `800 ${Math.round(11 * u)}px 'Trebuchet MS', Verdana, sans-serif`;
        ctx.textAlign = 'center';
        ctx.textBaseline = 'middle';
        ctx.fillText(String(a.hp), 0, 0);
      }
      ctx.restore();
    }
  }

  drawBullets(world) {
    const ctx = this.ctx;
    const { u } = world;
    ctx.save();
    ctx.strokeStyle = '#ffe9a8';
    ctx.lineWidth = 3.5 * u;
    ctx.lineCap = 'round';
    ctx.shadowColor = '#ffcf4d';
    ctx.shadowBlur = 8 * u;
    for (const b of world.bullets) {
      ctx.beginPath();
      ctx.moveTo(b.x - b.vx * 0.016, b.y - b.vy * 0.016);
      ctx.lineTo(b.x, b.y);
      ctx.stroke();
    }
    ctx.restore();
  }

  drawParticles(world) {
    const ctx = this.ctx;
    for (const p of world.particles) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.fillStyle = p.color;
      ctx.beginPath();
      ctx.arc(p.x, p.y, p.r, 0, Math.PI * 2);
      ctx.fill();
    }
    ctx.globalAlpha = 1;
  }

  drawPopups(world) {
    const ctx = this.ctx;
    const { u } = world;
    for (const p of world.popups) {
      ctx.globalAlpha = Math.max(0, p.life / p.maxLife);
      ctx.font = `800 ${Math.round(15 * u)}px 'Trebuchet MS', Verdana, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.lineWidth = 3 * u;
      ctx.strokeStyle = 'rgba(0, 0, 0, 0.7)';
      ctx.strokeText(p.text, p.x, p.y);
      ctx.fillStyle = p.color;
      ctx.fillText(p.text, p.x, p.y);
    }
    ctx.globalAlpha = 1;
  }

  drawPowerups(world) {
    const ctx = this.ctx;
    const { u, time } = world;
    for (const p of world.powerups) {
      const blink = p.life < 3 && Math.floor(time * 8) % 2 === 0;
      if (blink) continue;
      const pulse = 1 + Math.sin(p.pulse) * 0.12;
      const r = 15 * u * pulse;
      const colors = { triple: '#7CFC9A', shield: '#6ec6ff', slow: '#d0a2ff' };
      const labels = { triple: '3x', shield: 'SH', slow: 'SL' };
      ctx.save();
      ctx.translate(p.x, p.y);
      ctx.shadowColor = colors[p.kind];
      ctx.shadowBlur = 12 * u;
      ctx.fillStyle = 'rgba(6, 10, 30, 0.9)';
      ctx.strokeStyle = colors[p.kind];
      ctx.lineWidth = 2 * u;
      ctx.beginPath();
      ctx.arc(0, 0, r, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
      ctx.shadowBlur = 0;
      ctx.fillStyle = colors[p.kind];
      ctx.font = `800 ${Math.round(11 * u)}px 'Trebuchet MS', Verdana, sans-serif`;
      ctx.textAlign = 'center';
      ctx.textBaseline = 'middle';
      ctx.fillText(labels[p.kind], 0, 0.5);
      ctx.restore();
    }
  }

  drawHUD(world) {
    const ctx = this.ctx;
    const { w, h, u } = world;
    const top = 30 * u;

    // Score, top center.
    this.glowText('SCORE', w / 2, top - 12 * u, Math.round(12 * u), '#9fb4ff', '#3d5afe', 'center', 700);
    this.glowText(String(world.score).padStart(6, '0'), w / 2, top + 12 * u, Math.round(26 * u), '#ffffff', '#5ff2ff');

    // Combo meter under the score.
    if (world.combo >= 2) {
      const mult = (1 + Math.min(world.combo, 12) * 0.15).toFixed(1);
      this.text(`COMBO x${mult}`, w / 2, top + 38 * u, Math.round(13 * u), '#ffd76a');
      const bw = 90 * u;
      ctx.fillStyle = 'rgba(255, 255, 255, 0.18)';
      ctx.fillRect(w / 2 - bw / 2, top + 50 * u, bw, 4 * u);
      ctx.fillStyle = '#ffd76a';
      ctx.fillRect(w / 2 - bw / 2, top + 50 * u, bw * (world.comboTimer / 2.5), 4 * u);
    }

    // Lives, top left corner.
    this.text('LIVES', 24 * u, top - 12 * u, Math.round(12 * u), '#9fb4ff', 'left', 700);
    for (let i = 0; i < 3; i++) {
      const x = 30 * u + i * 26 * u;
      const y = top + 12 * u;
      this.drawHeart(x, y, 9 * u, i < world.lives ? '#ff5d73' : 'rgba(255,255,255,0.16)');
    }

    // Wave, top right corner.
    this.text('WAVE', w - 24 * u, top - 12 * u, Math.round(12 * u), '#9fb4ff', 'right', 700);
    this.glowText(String(world.wave), w - 24 * u, top + 12 * u, Math.round(26 * u), '#ffffff', '#b197fc', 'right');

    // Active power-ups, bottom left.
    let py = h - 26 * u;
    const actives = [];
    if (world.tripleTimer > 0) actives.push(['TRIPLE', Math.ceil(world.tripleTimer), '#7CFC9A']);
    if (world.slowTimer > 0) actives.push(['SLOW', Math.ceil(world.slowTimer), '#d0a2ff']);
    if (world.shield) actives.push(['SHIELD', null, '#6ec6ff']);
    actives.forEach(([label, secs, color]) => {
      this.text(secs === null ? label : `${label} ${secs}s`, 24 * u, py, Math.round(13 * u), color, 'left', 700);
      py -= 20 * u;
    });

    // Control hints, bottom center.
    this.text(
      'ARROWS MOVE  ·  SPACE FIRE  ·  CLICK AIM  ·  P PAUSE  ·  M MUTE',
      w / 2, h - 18 * u, Math.round(11 * u), 'rgba(200, 215, 255, 0.55)', 'center', 600,
    );
  }

  drawHeart(x, y, s, color) {
    const ctx = this.ctx;
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(s / 10, s / 10);
    ctx.fillStyle = color;
    ctx.beginPath();
    ctx.moveTo(0, 3);
    ctx.bezierCurveTo(-11, -6, -6, -13, 0, -6);
    ctx.bezierCurveTo(6, -13, 11, -6, 0, 3);
    ctx.closePath();
    ctx.fill();
    ctx.restore();
  }

  drawBanner(world) {
    const ctx = this.ctx;
    const { w, h, u } = world;
    const a = Math.min(1, world.bannerTimer / 0.6, (2.2 - world.bannerTimer) / 0.3 + 0.4);
    ctx.globalAlpha = Math.max(0, Math.min(1, a));
    this.glowText(world.banner.text, w / 2, h * 0.38, Math.round(44 * u), '#ffffff', '#5ff2ff');
    this.text(world.banner.sub, w / 2, h * 0.38 + 34 * u, Math.round(14 * u), '#ffd76a', 'center', 700);
    ctx.globalAlpha = 1;
  }

  drawMessage(world) {
    const { w, u } = world;
    const a = Math.min(1, world.messageTimer);
    this.ctx.globalAlpha = a;
    this.glowText(world.message, w / 2, 96 * u, Math.round(18 * u), '#ffb3ba', '#ff4d6d');
    this.ctx.globalAlpha = 1;
  }

  dim(world, alpha) {
    this.ctx.fillStyle = `rgba(3, 5, 18, ${alpha})`;
    this.ctx.fillRect(0, 0, world.w, world.h);
  }

  drawTitle(world) {
    const { w, h, u } = world;
    this.dim(world, 0.55);
    this.glowText('STARWARDEN', w / 2, h * 0.3, Math.round(64 * u), '#ffd76a', '#ff9d3c');
    this.text('GUARDIAN OF THE LAST LIGHT', w / 2, h * 0.3 + 44 * u, Math.round(15 * u), '#9fb4ff', 'center', 700);
    this.text(
      'Asteroids are falling on the last star. Orbit it, blast them down,',
      w / 2, h * 0.52, Math.round(15 * u), '#e8ecff',
    );
    this.text(
      'and never let one through. Kills close to the star pay up to 3x.',
      w / 2, h * 0.52 + 22 * u, Math.round(15 * u), '#e8ecff',
    );
    this.text(
      'ARROWS / WASD — ORBIT & RANGE      SPACE — FIRE      CLICK — AIM',
      w / 2, h * 0.66, Math.round(13 * u), '#8fa3e8', 'center', 700,
    );
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 3);
    this.ctx.globalAlpha = pulse;
    this.glowText(
      this.coarse ? 'TAP TO START' : 'PRESS ENTER OR CLICK TO START',
      w / 2, h * 0.78, Math.round(20 * u), '#ffffff', '#5ff2ff',
    );
    this.ctx.globalAlpha = 1;
    if (world.best > 0) {
      this.text(`BEST  ${String(world.best).padStart(6, '0')}`, w / 2, h * 0.88, Math.round(13 * u), '#ffd76a', 'center', 700);
    }
  }

  drawPause(world) {
    const { w, h, u } = world;
    this.dim(world, 0.5);
    this.glowText('PAUSED', w / 2, h * 0.44, Math.round(44 * u), '#ffffff', '#5ff2ff');
    this.text('PRESS P TO RESUME', w / 2, h * 0.44 + 40 * u, Math.round(14 * u), '#9fb4ff', 'center', 700);
  }

  drawGameOver(world) {
    const { w, h, u } = world;
    this.dim(world, 0.62);
    this.glowText('GAME OVER', w / 2, h * 0.3, Math.round(52 * u), '#ff5d73', '#ff4d6d');
    const cause = world.lastDeath === 'star'
      ? 'THE STAR HAS FALLEN'
      : 'THE GUARDIAN HAS FALLEN';
    this.text(cause, w / 2, h * 0.3 + 38 * u, Math.round(14 * u), '#ffb3ba', 'center', 700);
    this.text('FINAL SCORE', w / 2, h * 0.5, Math.round(13 * u), '#9fb4ff', 'center', 700);
    this.glowText(String(world.score).padStart(6, '0'), w / 2, h * 0.5 + 32 * u, Math.round(40 * u), '#ffd76a', '#ff9d3c');
    this.text(`WAVE REACHED  ${world.wave}    ·    BEST  ${String(Math.max(world.best, world.score)).padStart(6, '0')}`, w / 2, h * 0.5 + 72 * u, Math.round(14 * u), '#e8ecff', 'center', 700);
    const pulse = 0.65 + 0.35 * Math.sin(world.time * 3);
    this.ctx.globalAlpha = pulse;
    this.glowText(
      this.coarse ? 'TAP TO PLAY AGAIN' : 'PRESS ENTER TO PLAY AGAIN',
      w / 2, h * 0.72, Math.round(18 * u), '#ffffff', '#5ff2ff',
    );
    this.ctx.globalAlpha = 1;
  }
}
