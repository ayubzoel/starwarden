// The game itself for STARWARDEN: state, entities and rules.
// One tiny job: everything that happens, nothing that is drawn. The
// guardian ship orbits the Last Light star; asteroids spiral in to kill
// it; the ship shoots them down. Kills close to the star pay more, so
// scoring rewards risk, and a kill streak builds a combo multiplier.
import { angleDelta, clamp, dist2, makeRng, pick, range } from './random.js';

export const ASTEROID_TYPES = {
  rock:    { r: [20, 26], hp: 1, speed: 1.0,  score: 10, color: '#ff7a59' },
  shard:   { r: [10, 13], hp: 1, speed: 1.9,  score: 15, color: '#ff4d6d' },
  split:   { r: [20, 24], hp: 2, speed: 1.1,  score: 20, color: '#ffa94d' },
  brute:   { r: [30, 36], hp: 3, speed: 0.6,  score: 30, color: '#b197fc' },
  mini:    { r: [8, 10],  hp: 1, speed: 2.3,  score: 10, color: '#ff8fa3' },
};

const POWERUPS = ['triple', 'shield', 'slow'];

export class World {
  constructor(width, height, seed) {
    this.w = width;
    this.h = height;
    this.rng = makeRng(seed);
    this.u = Math.min(width, height) / 480;
    this.cx = width / 2;
    this.cy = height / 2;
    this.starR = 34 * this.u;
    this.orbitMin = 92 * this.u;
    this.orbitMax = Math.min(width, height) * 0.44;
    this.phase = 'title';
    this.score = 0;
    this.best = 0;
    this.lives = 3;
    this.wave = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.time = 0;
    this.shake = 0;
    this.flash = 0;
    this.message = '';
    this.messageTimer = 0;
    this.banner = null;
    this.bannerTimer = 0;
    this.lastDeath = '';
    this.ship = {
      angle: -Math.PI / 2,
      radius: (this.orbitMin + this.orbitMax) / 2,
      cooldown: 0,
      invuln: 0,
      alive: true,
    };
    this.starInvuln = 0;
    this.shield = false;
    this.tripleTimer = 0;
    this.slowTimer = 0;
    this.asteroids = [];
    this.bullets = [];
    this.particles = [];
    this.popups = [];
    this.powerups = [];
    this.toSpawn = 0;
    this.spawnTimer = 0;
    this.stars = [];
    for (let i = 0; i < 120; i++) {
      this.stars.push({
        x: this.rng() * width,
        y: this.rng() * height,
        r: range(this.rng, 0.6, 2.0),
        tw: range(this.rng, 0, Math.PI * 2),
        sp: range(this.rng, 0.4, 1.6),
      });
    }
    this.nebulae = [];
    for (let i = 0; i < 4; i++) {
      this.nebulae.push({
        x: this.rng() * width,
        y: this.rng() * height,
        r: range(this.rng, 160, 320) * this.u,
        hue: pick(this.rng, [222, 265, 190, 315]),
      });
    }
  }

  resize(width, height) {
    this.w = width;
    this.h = height;
    this.u = Math.min(width, height) / 480;
    this.cx = width / 2;
    this.cy = height / 2;
    this.starR = 34 * this.u;
    this.orbitMin = 92 * this.u;
    this.orbitMax = Math.min(width, height) * 0.44;
    this.ship.radius = clamp(this.ship.radius, this.orbitMin, this.orbitMax);
  }

  startGame() {
    this.phase = 'playing';
    this.score = 0;
    this.lives = 3;
    this.wave = 0;
    this.combo = 0;
    this.comboTimer = 0;
    this.kills = 0;
    this.shotsFired = 0;
    this.shotsHit = 0;
    this.time = 0;
    this.shield = false;
    this.tripleTimer = 0;
    this.slowTimer = 0;
    this.asteroids = [];
    this.bullets = [];
    this.particles = [];
    this.popups = [];
    this.powerups = [];
    this.ship.angle = -Math.PI / 2;
    this.ship.radius = (this.orbitMin + this.orbitMax) / 2;
    this.ship.invuln = 0;
    this.ship.alive = true;
    this.starInvuln = 0;
    this.lastDeath = '';
    this.nextWave();
  }

  nextWave() {
    this.wave += 1;
    this.toSpawn = 8 + this.wave * 4;
    this.spawnTimer = 0.6;
    this.showBanner(`WAVE ${this.wave}`, this.wave === 1 ? 'DEFEND THE LAST LIGHT' : 'THEY COME FASTER NOW');
  }

  showBanner(text, sub) {
    this.banner = { text, sub };
    this.bannerTimer = 2.2;
  }

  showMessage(text) {
    this.message = text;
    this.messageTimer = 1.6;
  }

  pickType() {
    const w = this.wave;
    const bag = ['rock', 'rock', 'rock', 'shard', 'shard'];
    if (w >= 2) bag.push('split', 'shard');
    if (w >= 3) bag.push('brute', 'split');
    if (w >= 5) bag.push('shard', 'shard', 'brute');
    return pick(this.rng, bag);
  }

  spawnAsteroid(type) {
    const t = ASTEROID_TYPES[type];
    const ang = this.rng() * Math.PI * 2;
    // Spawn just outside the visible field: the distance from the star to
    // the screen edge along this ray, plus a small margin, so a rock is
    // on screen (and shootable) moments after it appears.
    const cos = Math.cos(ang);
    const sin = Math.sin(ang);
    const edge = Math.min(
      (this.w / 2) / Math.max(Math.abs(cos), 1e-6),
      (this.h / 2) / Math.max(Math.abs(sin), 1e-6),
    );
    const d = edge + range(this.rng, 30, 90);
    const speed = range(this.rng, 42, 66) * t.speed * (1 + (this.wave - 1) * 0.07);
    const x = this.cx + Math.cos(ang) * d;
    const y = this.cy + Math.sin(ang) * d;
    const tang = range(this.rng, -0.35, 0.35);
    const vx = (-Math.cos(ang) - Math.sin(ang) * tang) * speed;
    const vy = (-Math.sin(ang) + Math.cos(ang) * tang) * speed;
    this.asteroids.push({
      type,
      x, y, vx, vy,
      r: range(this.rng, t.r[0], t.r[1]) * this.u,
      hp: t.hp,
      maxHp: t.hp,
      rot: this.rng() * Math.PI * 2,
      rotV: range(this.rng, -1.2, 1.2),
      craters: Array.from({ length: 4 }, () => ({
        a: this.rng() * Math.PI * 2,
        d: this.rng() * 0.55,
        r: range(this.rng, 0.12, 0.26),
      })),
    });
  }

  shipPos() {
    return {
      x: this.cx + Math.cos(this.ship.angle) * this.ship.radius,
      y: this.cy + Math.sin(this.ship.angle) * this.ship.radius,
    };
  }

  nearestAsteroid(x, y) {
    let best = null;
    let bestD = Infinity;
    for (const a of this.asteroids) {
      const d = dist2(x, y, a.x, a.y);
      if (d < bestD) { bestD = d; best = a; }
    }
    return best;
  }

  fire(angle) {
    const p = this.shipPos();
    const spread = this.tripleTimer > 0 ? [-0.14, 0, 0.14] : [0];
    for (const off of spread) {
      const a = angle + off;
      this.bullets.push({
        x: p.x + Math.cos(a) * 16 * this.u,
        y: p.y + Math.sin(a) * 16 * this.u,
        vx: Math.cos(a) * 640 * this.u,
        vy: Math.sin(a) * 640 * this.u,
        life: 2.2,
      });
    }
    this.shotsFired += spread.length;
    this.ship.cooldown = 0.16;
  }

  burst(x, y, color, n, speed) {
    for (let i = 0; i < n; i++) {
      const a = this.rng() * Math.PI * 2;
      const s = range(this.rng, 0.2, 1) * speed * this.u;
      this.particles.push({
        x, y,
        vx: Math.cos(a) * s,
        vy: Math.sin(a) * s,
        life: range(this.rng, 0.35, 0.8),
        maxLife: 0.8,
        r: range(this.rng, 1.5, 3.5) * this.u,
        color,
      });
    }
  }

  popup(x, y, text, color) {
    this.popups.push({ x, y, text, color, life: 0.9, maxLife: 0.9 });
  }

  dropPowerup(x, y) {
    if (this.rng() > 0.12) return;
    const kind = pick(this.rng, POWERUPS);
    this.powerups.push({
      kind,
      x, y,
      vx: range(this.rng, -12, 12),
      vy: range(this.rng, -12, 12),
      life: 9,
      pulse: 0,
    });
  }

  collectPowerup(p) {
    if (p.kind === 'triple') {
      this.tripleTimer = 12;
      this.showMessage('TRIPLE SHOT!');
    } else if (p.kind === 'shield') {
      this.shield = true;
      this.showMessage('STAR SHIELD UP!');
    } else {
      this.slowTimer = 6;
      this.showMessage('TIME SLOWS!');
    }
    this.burst(p.x, p.y, '#7CFC9A', 14, 120);
  }

  // Points pay for risk: a kill close to the star is worth up to 3x,
  // and the combo multiplier grows with fast consecutive kills.
  awardKill(a) {
    const t = ASTEROID_TYPES[a.type];
    const d = Math.sqrt(dist2(a.x, a.y, this.cx, this.cy));
    const danger = clamp(1 - d / (this.orbitMax * 2.4), 0, 1);
    const riskMult = 1 + danger * 2;
    this.combo += 1;
    this.comboTimer = 2.5;
    const comboMult = 1 + Math.min(this.combo, 12) * 0.15;
    const pts = Math.round(t.score * riskMult * comboMult);
    this.score += pts;
    this.kills += 1;
    this.popup(a.x, a.y, `+${pts}`, danger > 0.55 ? '#ffd76a' : '#ffffff');
    return pts;
  }

  killAsteroid(index, byBullet) {
    const a = this.asteroids[index];
    this.burst(a.x, a.y, ASTEROID_TYPES[a.type].color, a.type === 'brute' ? 26 : 16, 200);
    if (byBullet) this.awardKill(a);
    if (a.type === 'split') {
      for (let i = 0; i < 2; i++) {
        const ang = this.rng() * Math.PI * 2;
        this.asteroids.push({
          type: 'mini',
          x: a.x + Math.cos(ang) * 10,
          y: a.y + Math.sin(ang) * 10,
          vx: a.vx * 0.4 + Math.cos(ang) * 60 * this.u,
          vy: a.vy * 0.4 + Math.sin(ang) * 60 * this.u,
          r: 9 * this.u,
          hp: 1, maxHp: 1,
          rot: 0, rotV: 2,
          craters: [],
        });
      }
    }
    this.dropPowerup(a.x, a.y);
    this.asteroids.splice(index, 1);
  }

  loseLife(cause) {
    if (this.starInvuln > 0 && cause === 'star') return;
    this.lives -= 1;
    this.combo = 0;
    this.comboTimer = 0;
    this.shake = 14;
    this.flash = 0.5;
    this.lastDeath = cause;
    if (cause === 'star') {
      this.showMessage('THE STAR WAS STRUCK!');
      this.starInvuln = 1.5;
      this.burst(this.cx, this.cy, '#ffd76a', 30, 260);
    } else {
      this.showMessage('GUARDIAN DOWN!');
      this.ship.invuln = 2;
      const p = this.shipPos();
      this.burst(p.x, p.y, '#5ff2ff', 26, 240);
    }
    if (this.lives <= 0) {
      this.phase = 'over';
      if (this.score > this.best) this.best = this.score;
    }
  }

  update(dt, input, sfx) {
    this.time += dt;
    if (this.shake > 0) this.shake = Math.max(0, this.shake - dt * 30);
    if (this.flash > 0) this.flash = Math.max(0, this.flash - dt * 1.4);
    if (this.messageTimer > 0) this.messageTimer -= dt;
    if (this.bannerTimer > 0) this.bannerTimer -= dt;
    if (this.starInvuln > 0) this.starInvuln -= dt;
    if (this.tripleTimer > 0) this.tripleTimer -= dt;
    if (this.slowTimer > 0) this.slowTimer -= dt;
    if (this.comboTimer > 0) {
      this.comboTimer -= dt;
      if (this.comboTimer <= 0) this.combo = 0;
    }
    for (const s of this.stars) s.tw += dt * s.sp;

    // On the title screen the sky drifts behind the title.
    if (this.phase === 'title') {
      for (const a of this.asteroids) {
        a.x += a.vx * 0.45 * dt;
        a.y += a.vy * 0.45 * dt;
        a.rot += a.rotV * dt;
      }
      return;
    }

    if (this.phase !== 'playing') return;

    // Ship steering.
    const orbitSpeed = 2.7;
    this.ship.angle += input.orbitDir() * orbitSpeed * dt;
    this.ship.radius = clamp(
      this.ship.radius + input.radiusDir() * 170 * this.u * dt,
      this.orbitMin,
      this.orbitMax,
    );
    if (this.ship.invuln > 0) this.ship.invuln -= dt;
    if (this.ship.cooldown > 0) this.ship.cooldown -= dt;

    const click = input.clickPoint();
    if (click) {
      const p = this.shipPos();
      this.fire(Math.atan2(click.y - p.y, click.x - p.x));
      if (sfx) sfx.shoot();
    } else if (input.fireHeld() && this.ship.cooldown <= 0) {
      const p = this.shipPos();
      const target = this.nearestAsteroid(p.x, p.y);
      // The scripted pilot may set an aim angle with target lead; a human
      // player always aims at the nearest threat (or a click point).
      let angle;
      if (this.aimAngle !== null && this.aimAngle !== undefined) {
        angle = this.aimAngle;
      } else {
        angle = target
          ? Math.atan2(target.y - p.y, target.x - p.x)
          : this.ship.angle + Math.PI / 2;
      }
      this.fire(angle);
      if (sfx) sfx.shoot();
    }

    // Spawn the wave.
    if (this.toSpawn > 0) {
      this.spawnTimer -= dt;
      if (this.spawnTimer <= 0) {
        this.spawnAsteroid(this.pickType());
        this.toSpawn -= 1;
        this.spawnTimer = Math.max(0.32, 0.8 - this.wave * 0.06);
      }
    } else if (this.asteroids.length === 0 && this.phase === 'playing') {
      const bonus = 150 + this.wave * 100;
      this.score += bonus;
      this.showBanner(`WAVE ${this.wave} CLEARED`, `BONUS +${bonus}`);
      if (sfx) sfx.wave();
      this.nextWave();
    }

    const slow = this.slowTimer > 0 ? 0.45 : 1;

    // Asteroids drift at the star.
    for (let i = this.asteroids.length - 1; i >= 0; i--) {
      const a = this.asteroids[i];
      a.x += a.vx * slow * dt;
      a.y += a.vy * slow * dt;
      a.rot += a.rotV * dt;
      const dStar = Math.sqrt(dist2(a.x, a.y, this.cx, this.cy));
      if (dStar < this.starR + a.r) {
        if (this.shield) {
          this.shield = false;
          this.burst(a.x, a.y, '#7CFC9A', 24, 220);
          this.showMessage('SHIELD HELD!');
          this.asteroids.splice(i, 1);
        } else {
          this.asteroids.splice(i, 1);
          this.loseLife('star');
          if (sfx) sfx.hit();
        }
        continue;
      }
      const p = this.shipPos();
      if (this.ship.invuln <= 0 && this.ship.alive) {
        const dShip = Math.sqrt(dist2(a.x, a.y, p.x, p.y));
        if (dShip < a.r + 13 * this.u) {
          this.asteroids.splice(i, 1);
          this.burst(a.x, a.y, ASTEROID_TYPES[a.type].color, 18, 200);
          this.loseLife('ship');
          if (sfx) sfx.hit();
        }
      }
    }

    // Bullets fly and hit.
    for (let i = this.bullets.length - 1; i >= 0; i--) {
      const b = this.bullets[i];
      b.x += b.vx * dt;
      b.y += b.vy * dt;
      b.life -= dt;
      let dead = b.life <= 0
        || b.x < -20 || b.x > this.w + 20 || b.y < -20 || b.y > this.h + 20;
      if (!dead) {
        for (let j = this.asteroids.length - 1; j >= 0; j--) {
          const a = this.asteroids[j];
          if (dist2(b.x, b.y, a.x, a.y) < (a.r + 5 * this.u) * (a.r + 5 * this.u)) {
            this.shotsHit += 1;
            a.hp -= 1;
            this.burst(b.x, b.y, '#ffe9a8', 5, 120);
            if (a.hp <= 0) {
              this.killAsteroid(j, true);
              if (sfx) sfx.kill();
            }
            dead = true;
            break;
          }
        }
      }
      if (dead) this.bullets.splice(i, 1);
    }

    // Power-ups drift; the ship collects them.
    const p = this.shipPos();
    for (let i = this.powerups.length - 1; i >= 0; i--) {
      const pw = this.powerups[i];
      pw.x += pw.vx * dt;
      pw.y += pw.vy * dt;
      pw.pulse += dt * 4;
      pw.life -= dt;
      if (pw.life <= 0) { this.powerups.splice(i, 1); continue; }
      if (dist2(pw.x, pw.y, p.x, p.y) < (26 * this.u) * (26 * this.u)) {
        this.collectPowerup(pw);
        if (sfx) sfx.power();
        this.powerups.splice(i, 1);
      }
    }

    // Particles and popups fade.
    for (let i = this.particles.length - 1; i >= 0; i--) {
      const pt = this.particles[i];
      pt.x += pt.vx * dt;
      pt.y += pt.vy * dt;
      pt.vx *= 0.98;
      pt.vy *= 0.98;
      pt.life -= dt;
      if (pt.life <= 0) this.particles.splice(i, 1);
    }
    for (let i = this.popups.length - 1; i >= 0; i--) {
      const pp = this.popups[i];
      pp.y -= 34 * this.u * dt;
      pp.life -= dt;
      if (pp.life <= 0) this.popups.splice(i, 1);
    }
  }

  // Scripted pilot for the deterministic play screenshot: steer toward
  // the nearest threat and keep firing, leading the target so the shots
  // land. Only used by shots.js.
  autoPilot(dt) {
    const p = this.shipPos();
    const target = this.nearestAsteroid(p.x, p.y);
    if (target) {
      // Lead the target: aim where it will be when the bullet arrives.
      const d = Math.hypot(target.x - p.x, target.y - p.y);
      const t = d / (640 * this.u);
      const fx = target.x + target.vx * 0.8 * t;
      const fy = target.y + target.vy * 0.8 * t;
      this.aimAngle = Math.atan2(fy - p.y, fx - p.x);
    } else {
      this.aimAngle = null;
    }
    const fake = {
      orbitDir: () => {
        if (!target) return 0;
        const want = Math.atan2(target.y - this.cy, target.x - this.cx);
        const d = angleDelta(this.ship.angle, want);
        return d > 0.08 ? 1 : d < -0.08 ? -1 : 0;
      },
      radiusDir: () => {
        if (!target) return 0;
        const want = clamp(Math.sqrt(dist2(target.x, target.y, this.cx, this.cy)) * 0.8, this.orbitMin, this.orbitMax);
        return this.ship.radius < want - 6 ? 1 : this.ship.radius > want + 6 ? -1 : 0;
      },
      fireHeld: () => true,
      clickPoint: () => null,
    };
    this.update(dt, fake, null);
  }
}
