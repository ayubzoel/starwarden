// Tiny synthesized sound effects for STARWARDEN.
// One tiny job: WebAudio bleeps, no audio files, no network. The context
// is created lazily on the first user gesture (browsers demand that) and
// every call is guarded, so a headless run or a muted tab never throws.
export class SoundFX {
  constructor() {
    this.ctx = null;
    this.muted = false;
  }

  unlock() {
    if (this.ctx) {
      if (this.ctx.state === 'suspended') this.ctx.resume().catch(() => {});
      return;
    }
    try {
      const AC = window.AudioContext || window.webkitAudioContext;
      if (!AC) return;
      this.ctx = new AC();
    } catch {
      this.ctx = null;
    }
  }

  toggleMute() {
    this.muted = !this.muted;
    return this.muted;
  }

  // A short oscillator blip sliding from freqA to freqB.
  blip(freqA, freqB, dur, type, vol) {
    if (this.muted || !this.ctx) return;
    try {
      const t0 = this.ctx.currentTime;
      const osc = this.ctx.createOscillator();
      const gain = this.ctx.createGain();
      osc.type = type;
      osc.frequency.setValueAtTime(freqA, t0);
      osc.frequency.exponentialRampToValueAtTime(Math.max(1, freqB), t0 + dur);
      gain.gain.setValueAtTime(vol, t0);
      gain.gain.exponentialRampToValueAtTime(0.0001, t0 + dur);
      osc.connect(gain);
      gain.connect(this.ctx.destination);
      osc.start(t0);
      osc.stop(t0 + dur + 0.02);
    } catch {
      // Sound is garnish; a failed blip must never break the game.
    }
  }

  shoot() { this.blip(720, 240, 0.09, 'square', 0.05); }
  kill() { this.blip(320, 60, 0.16, 'sawtooth', 0.09); }
  hit() { this.blip(180, 40, 0.35, 'sawtooth', 0.14); }
  power() { this.blip(520, 1040, 0.18, 'sine', 0.1); }
  wave() { this.blip(440, 660, 0.22, 'triangle', 0.08); }
  start() { this.blip(330, 660, 0.25, 'triangle', 0.09); }
  over() {
    this.blip(392, 196, 0.3, 'triangle', 0.1);
    setTimeout(() => this.blip(294, 98, 0.45, 'triangle', 0.1), 220);
  }
}
