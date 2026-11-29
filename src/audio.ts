// SFX sintetis WebAudio: nol file audio untuk diunduh, ringan.
export class Audio {
  ctx: AudioContext | null = null;
  master!: GainNode;
  volume = 0.5;
  private last: Record<string, number> = {};
  private voices = 0;
  unlock() {
    if (this.ctx) { if (this.ctx.state === 'suspended') this.ctx.resume(); return; }
    try {
      this.ctx = new (window.AudioContext || (window as any).webkitAudioContext)();
      this.master = this.ctx.createGain(); this.master.gain.value = this.volume; this.master.connect(this.ctx.destination);
    } catch { this.ctx = null; }
  }
  setVolume(v: number) { this.volume = v; if (this.ctx) this.master.gain.value = v; }
  private tone(type: OscillatorType, f0: number, f1: number, dur: number, vol: number, delay = 0) {
    const c = this.ctx!; const t = c.currentTime + delay;
    const o = c.createOscillator(); const g = c.createGain();
    o.type = type; o.frequency.setValueAtTime(f0, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, f1), t + dur);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    o.connect(g); g.connect(this.master); o.start(t); o.stop(t + dur + 0.02);
    this.voices++; o.onended = () => { this.voices--; };
  }
  private noise(dur: number, vol: number, hp = 800) {
    const c = this.ctx!; const t = c.currentTime;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = (Math.random() * 2 - 1) * (1 - i / d.length);
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = c.createGain(); g.gain.value = vol;
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t);
    this.voices++; s.onended = () => { this.voices--; };
  }
  /** derau terfilter dengan amplop attack/decay halus (PRD D9: petir lembut) */
  private fnoise(dur: number, vol: number, type: BiquadFilterType, freq: number, attack: number, delay = 0, q = 0.7, f1 = 0) {
    const c = this.ctx!; const t = c.currentTime + delay;
    const buf = c.createBuffer(1, Math.floor(c.sampleRate * dur), c.sampleRate);
    const d = buf.getChannelData(0); let b = 0;
    for (let i = 0; i < d.length; i++) { b = b * 0.6 + (Math.random() * 2 - 1) * 0.4; d[i] = b; } // derau 'coklat-ish' lebih lembut
    const s = c.createBufferSource(); s.buffer = buf;
    const f = c.createBiquadFilter(); f.type = type; f.frequency.setValueAtTime(freq, t); f.Q.value = q;
    if (f1) f.frequency.exponentialRampToValueAtTime(f1, t + dur);
    const g = c.createGain();
    g.gain.setValueAtTime(0.0001, t); g.gain.exponentialRampToValueAtTime(vol, t + attack); g.gain.exponentialRampToValueAtTime(0.0001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.master); s.start(t); s.stop(t + dur + 0.05);
    this.voices++; s.onended = () => { this.voices--; };
  }
  play(name: string) {
    if (!this.ctx || this.voices > 24) return;
    const now = performance.now();
    const gap: Record<string, number> = { coin: 50, thunder: 900, hit: 45, bonk: 90, shoot: 70, pickup: 35, zap: 90, crack: 80, die: 50, whoosh: 120, flap: 90, boo: 200, slam: 120 };
    if (now - (this.last[name] || 0) < (gap[name] ?? 60)) return;
    this.last[name] = now;
    const r = 1 + (Math.random() - 0.5) * 0.16;
    switch (name) {
      case 'bonk': this.tone('triangle', 420 * r, 90, 0.18, 0.35); this.tone('square', 1300 * r, 600, 0.05, 0.06); break;
      case 'hit': this.tone('square', 260 * r, 120, 0.06, 0.08); break;
      case 'shoot': this.tone('triangle', 700 * r, 300, 0.08, 0.12); break;
      case 'crack': this.noise(0.06, 0.12, 2500); break;
      case 'whoosh': this.noise(0.18, 0.08, 1200); break;
      case 'zap': this.tone('triangle', 900 * r, 260, 0.1, 0.06); this.fnoise(0.09, 0.035, 'bandpass', 1800, 0.005, 0, 1.2); break;
      case 'guitar': [196, 247, 294, 392].forEach((f, i) => this.tone('sawtooth', f, f * 0.99, 0.45, 0.06, i * 0.015)); break;
      case 'coin': this.tone('square', 988 * r, 988 * r, 0.05, 0.035); this.tone('square', 1319 * r, 1319 * r, 0.16, 0.035, 0.05); break;
      case 'pickup': this.tone('sine', 900 * r, 1500 * r, 0.06, 0.07); break;
      case 'die': this.tone('square', 520 * r, 180, 0.07, 0.05); break;
      case 'squeak': this.tone('sine', 1200 * r, 1900, 0.08, 0.1); break;
      case 'boom': this.noise(0.35, 0.3, 120); this.tone('sine', 120, 40, 0.35, 0.4); break;
      case 'hurt': this.tone('square', 200, 80, 0.18, 0.2); break;
      case 'levelup': [523, 659, 784, 1046].forEach((f, i) => this.tone('square', f, f, 0.12, 0.09, i * 0.07)); break;
      case 'ult': [262, 330, 392, 523, 659].forEach((f, i) => this.tone('sawtooth', f, f * 1.01, 0.3, 0.08, i * 0.05)); this.noise(0.5, 0.15, 400); break;
      case 'jump': this.tone('sine', 300, 700, 0.12, 0.12); break;
      case 'dash': this.noise(0.15, 0.12, 900); break;
      case 'heal': [660, 880, 1100].forEach((f, i) => this.tone('sine', f, f, 0.12, 0.09, i * 0.06)); break;
      case 'click': this.tone('square', 900, 900, 0.03, 0.05); break;
      case 'thrust': this.noise(0.08, 0.1, 2000); this.tone('triangle', 500 * r, 250, 0.08, 0.1); break;
      case 'slash': this.noise(0.12, 0.14, 1600); this.tone('sawtooth', 900 * r, 300, 0.07, 0.04); break;
      case 'bow': this.tone('triangle', 300 * r, 900, 0.06, 0.1); this.noise(0.05, 0.05, 3000); break;
      case 'cast': this.tone('sine', 600 * r, 1400, 0.15, 0.08); this.tone('square', 1200, 1800, 0.1, 0.03, 0.03); break;
      case 'pop': this.tone('sine', 300, 80, 0.15, 0.15); this.noise(0.1, 0.08, 600); break;
      case 'lute': [392, 494, 587, 784].forEach((f, i) => this.tone('triangle', f, f, 0.4, 0.07, i * 0.03)); break;
      case 'meow': this.tone('triangle', 700, 1100, 0.12, 0.12); this.tone('triangle', 1100, 600, 0.18, 0.1, 0.12); break;
      case 'bark': this.tone('square', 260 * r, 140, 0.09, 0.07); break;
      case 'bones': this.noise(0.05, 0.08, 4000); this.tone('square', 1800 * r, 1200, 0.03, 0.03); break;
      case 'roar': this.noise(0.8, 0.3, 90); this.tone('sawtooth', 110, 55, 0.8, 0.25); this.tone('square', 165, 80, 0.7, 0.1); break;
      case 'chest': [784, 988, 1175, 1568, 1976].forEach((f, i) => this.tone('square', f, f, 0.1, 0.06, i * 0.05)); this.noise(0.3, 0.06, 5000); break;
      case 'thunder': {
        // PRD D9: gemuruh rendah tanpa desis tinggi, datang 0,3–1,2 s setelah kilat
        const dl = 0.3 + Math.random() * 0.9;
        this.fnoise(0.12, 0.04, 'bandpass', 700, 0.01, dl, 0.9);
        this.fnoise(2.3, 0.32, 'lowpass', 260, 0.08, dl + 0.03, 0.5, 90);
        this.tone('sine', 62, 34, 1.6, 0.16, dl + 0.05);
        break;
      }
      case 'tick': this.tone('square', 1500, 1500, 0.02, 0.03); break;
      case 'stamp': this.noise(0.25, 0.4, 100); this.tone('sine', 140, 50, 0.3, 0.45); break;
      case 'slam': this.noise(0.18, 0.3, 120); this.tone('square', 220, 90, 0.15, 0.12); break;
      case 'ghost': [523, 494, 466, 440, 392].forEach((f, i) => this.tone('sine', f, f * 0.98, 0.3, 0.08, i * 0.18)); break;
      case 'siren': for (let i = 0; i < 3; i++) { this.tone('sine', 440, 440, 0.32, 0.09, i * 0.42); this.tone('sine', 554, 554, 0.36, 0.08, i * 0.42 + 0.18); this.tone('triangle', 1108, 1100, 0.2, 0.015, i * 0.42 + 0.18); } break;
      case 'wind': this.noise(1.6, 0.16, 300); this.tone('sine', 180, 120, 1.4, 0.05); break;
      case 'wave': this.noise(2.2, 0.22, 120); this.tone('sine', 90, 50, 2, 0.12); break;
      case 'horn': for (let i = 0; i < 2; i++) { this.tone('sawtooth', 196, 190, 0.5, 0.07, i * 0.6); this.tone('sawtooth', 294, 288, 0.5, 0.05, i * 0.6); this.tone('triangle', 392, 380, 0.45, 0.03, i * 0.6); } break;
      case 'boo': this.tone('sine', 300, 180, 0.35, 0.1); this.tone('triangle', 600, 300, 0.3, 0.05, 0.05); break;
      case 'flap': this.noise(0.05, 0.05, 1800); break;
      case 'record': [523, 659, 784, 1046, 1318].forEach((f, i) => this.tone('square', f, f, 0.14, 0.07, i * 0.08)); break;
    }
  }
}
