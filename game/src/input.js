// All player input for STARWARDEN: keyboard, mouse and on-screen touch.
// One tiny job: turn raw events into a small state the world reads each
// frame. Every keyboard action has a visible touch twin (orbit left/right,
// radius in/out, FIRE, pause), so the game is fully playable by touch.
export class Input {
  constructor(canvas) {
    this.keys = new Set();
    this.mouse = { x: 0, y: 0, down: false, clicked: false };
    this.touch = { orbit: 0, radius: 0, fire: false };
    this.pressed = new Set();
    this.canvas = canvas;

    window.addEventListener('keydown', (e) => {
      if (['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', ' '].includes(e.key)) {
        e.preventDefault();
      }
      if (!e.repeat) this.pressed.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
      this.keys.add(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('keyup', (e) => {
      this.keys.delete(e.key.length === 1 ? e.key.toLowerCase() : e.key);
    });
    window.addEventListener('blur', () => {
      this.keys.clear();
      this.touch.orbit = 0;
      this.touch.radius = 0;
      this.touch.fire = false;
    });

    canvas.addEventListener('pointermove', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
    });
    canvas.addEventListener('pointerdown', (e) => {
      const r = canvas.getBoundingClientRect();
      this.mouse.x = e.clientX - r.left;
      this.mouse.y = e.clientY - r.top;
      this.mouse.down = true;
      this.mouse.clicked = true;
    });
    window.addEventListener('pointerup', () => {
      this.mouse.down = false;
    });

    // Touch buttons: each button sets a held flag while pressed.
    // Buttons carry data-touch="orbit:-1" / "radius:1" / "fire" / "pause".
    document.querySelectorAll('[data-touch]').forEach((btn) => {
      const spec = btn.dataset.touch;
      const down = (e) => {
        e.preventDefault();
        if (spec === 'fire') this.touch.fire = true;
        else if (spec === 'pause') this.pressed.add('p');
        else {
          const [kind, val] = spec.split(':');
          if (kind === 'orbit') this.touch.orbit = Number(val);
          if (kind === 'radius') this.touch.radius = Number(val);
        }
      };
      const up = (e) => {
        e.preventDefault();
        if (spec === 'fire') this.touch.fire = false;
        else {
          const [kind] = spec.split(':');
          if (kind === 'orbit') this.touch.orbit = 0;
          if (kind === 'radius') this.touch.radius = 0;
        }
      };
      btn.addEventListener('pointerdown', down);
      btn.addEventListener('pointerup', up);
      btn.addEventListener('pointerleave', up);
      btn.addEventListener('pointercancel', up);
    });
  }

  // -1 / 0 / 1: orbit counter-clockwise, still, clockwise.
  orbitDir() {
    if (this.touch.orbit !== 0) return this.touch.orbit;
    const l = this.keys.has('ArrowLeft') || this.keys.has('a');
    const r = this.keys.has('ArrowRight') || this.keys.has('d');
    return (r ? 1 : 0) - (l ? 1 : 0);
  }

  // -1 / 0 / 1: shrink orbit, still, widen orbit.
  radiusDir() {
    if (this.touch.radius !== 0) return this.touch.radius;
    const up = this.keys.has('ArrowUp') || this.keys.has('w');
    const down = this.keys.has('ArrowDown') || this.keys.has('s');
    return (up ? 1 : 0) - (down ? 1 : 0);
  }

  fireHeld() {
    return this.touch.fire || this.keys.has(' ') || this.mouse.down;
  }

  // True once for a key/button pressed since the last frame.
  wasPressed(...names) {
    for (const n of names) {
      if (this.pressed.has(n)) return true;
    }
    return false;
  }

  clickPoint() {
    if (!this.mouse.clicked) return null;
    this.mouse.clicked = false;
    return { x: this.mouse.x, y: this.mouse.y };
  }

  // Called at the end of each frame: edge-triggered presses expire.
  endFrame() {
    this.pressed.clear();
  }
}
