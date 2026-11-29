// Mesin musik chiptune v2 (PRD B9) — 6 suara, semua disintesis WebAudio (tanpa file).
// 4 lagu ORISINAL. Referensi pengguna (Valley of Fools, "diminished chords are cooler than I thought :0",
// Hopes and Dreams) hanya dipakai sebagai arah energi: tempo cepat, bass oktaf memompa, sinkop,
// akor diminished, dan modulasi naik. Tidak ada melodi yang disalin.

export type TrackId = 'menu' | 'day' | 'night' | 'boss' | 'disaster';
type Arp = 'up' | 'updown' | 'none';
type Drums = 'bouncy' | 'drive' | 'swing' | 'break' | 'half';
type Bass = 'bounce' | 'oct' | 'walk' | 'gallop';

interface Section { chords: string[]; lead: string; harm?: boolean; arp?: Arp; drums: Drums; bass: Bass; stabs?: boolean; counter?: boolean }
interface Song { bpm: number; wave: 'p25' | 'p50' | 'tri'; sections: Record<string, Section>; order: string[]; modulate?: boolean; leadVol?: number; swing?: number }

const SONGS: Record<TrackId, Song> = {
  // "Teh Hangat & Daun Gugur" — 124 BPM, F mayor: hangat tapi memantul
  menu: {
    bpm: 124, wave: 'p25', leadVol: 0.07, swing: 0.12,
    order: ['A', 'B', 'A', 'B2'],
    sections: {
      A: { chords: ['F', 'Am7', 'Bbmaj7', 'C7', 'F', 'Dm7', 'Gm7', 'C7'], drums: 'bouncy', bass: 'bounce', arp: 'up',
        lead: 'C5:3 F5:1 A5:2 G5:2 F5:2 C5:2 D5:2 F5:2 | E5:3 C5:1 E5:2 G5:2 A5:4 -:2 C6:2 | D6:3 C6:1 A5:2 F5:2 D5:4 C5:2 D5:2 | E5:2 G5:2 A#5:2 A5:2 G5:4 C5:4 | C5:3 F5:1 A5:2 C6:2 F6:4 E6:2 D6:2 | C6:3 A5:1 F5:2 D5:2 F5:2 A5:2 D6:4 | A#5:3 A5:1 G5:2 F5:2 D5:2 F5:2 G5:4 | E5:2 F5:2 G5:2 A#5:2 A5:6 -:2' },
      B: { chords: ['Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C#dim7', 'Dm7', 'Gm7 C7'], drums: 'bouncy', bass: 'bounce', arp: 'updown', stabs: true, harm: true,
        lead: 'F5:2 A5:2 D6:4 C6:2 A5:2 F5:4 | G5:2 C6:2 E6:4 D6:2 C6:2 G5:4 | A5:2 C6:2 E6:3 D6:1 C6:4 A5:4 | D6:2 C6:2 A5:2 F5:2 D5:8 | G5:2 A#5:2 D6:2 F6:2 E6:4 D6:4 | C#6:2 E6:2 G6:4 A#5:4 -:4 | A5:2 D6:2 F6:4 E6:2 D6:2 A5:4 | G5:2 A#5:2 D6:2 C6:2 E6:2 G6:6' },
      B2: { chords: ['Bbmaj7', 'C', 'Am7', 'Dm7', 'Gm7', 'C#dim7', 'Dm7', 'Gm7 C7'], drums: 'drive', bass: 'oct', arp: 'updown', stabs: true, harm: true, counter: true,
        lead: 'F5:2 A5:2 D6:4 C6:2 A5:2 F5:4 | G5:2 C6:2 E6:4 D6:2 C6:2 G5:4 | A5:2 C6:2 E6:3 D6:1 C6:4 A5:4 | D6:2 C6:2 A5:2 F5:2 D5:8 | G5:2 A#5:2 D6:2 F6:2 E6:4 D6:4 | C#6:2 E6:2 G6:4 A#5:4 -:4 | A5:2 D6:2 F6:4 E6:2 D6:2 A5:4 | G5:2 A#5:2 D6:2 C6:2 E6:2 G6:6' },
    },
  },
  // "Lari, Meong, Lari!" — 152 BPM, A mayor: bass oktaf memompa, lari 1/16 naik-turun
  day: {
    bpm: 152, wave: 'p25', leadVol: 0.068,
    order: ['A', 'B', 'A', 'C', 'B'],
    sections: {
      A: { chords: ['A', 'E', 'F#m', 'D', 'A', 'E', 'D', 'E'], drums: 'drive', bass: 'oct', arp: 'up',
        lead: 'E5:2 A5:2 C#6:2 E6:2 C#6:2 A5:2 B5:2 C#6:2 | B5:3 G#5:1 E5:2 B5:2 E6:4 D6:2 C#6:2 | C#6:2 A5:2 F#5:2 A5:2 C#6:2 F#6:4 E6:2 | D6:3 C#6:1 B5:2 A5:2 F#5:4 A5:4 | E5:2 A5:2 C#6:2 E6:2 A6:4 G#6:2 F#6:2 | E6:3 D6:1 C#6:2 B5:2 G#5:2 B5:2 E6:4 | F#6:2 E6:2 D6:2 C#6:2 B5:2 A5:2 F#5:2 A5:2 | B5:4 C#6:2 D6:2 E6:8' },
      B: { chords: ['F#m', 'D', 'A', 'E', 'F#m', 'D', 'Bm', 'E7'], drums: 'drive', bass: 'oct', arp: 'updown', stabs: true, harm: true,
        lead: 'A5:4 C#6:4 F#6:6 E6:2 | D6:4 F#6:4 A6:6 G#6:2 | A6:3 G#6:1 F#6:2 E6:2 C#6:4 E6:4 | G#6:3 F#6:1 E6:2 D6:2 B5:8 | A5:2 C#6:2 F#6:2 A6:2 G#6:4 F#6:4 | F#6:2 D6:2 A5:2 D6:2 F#6:4 E6:4 | D6:2 F#6:2 B6:4 A6:2 F#6:2 D6:4 | E6:2 G#6:2 B6:2 D7:2 B6:2 G#6:2 E6:4' },
      C: { chords: ['Dmaj7', 'C#m7', 'Bm7', 'E7', 'Dmaj7', 'D#dim7', 'E', 'E7'], drums: 'half', bass: 'walk', arp: 'updown', counter: true,
        lead: 'F#6:6 E6:2 C#6:4 A5:4 | G#6:6 E6:2 C#6:4 B5:4 | F#6:4 D6:4 B5:4 A5:4 | G#5:4 B5:4 D6:4 E6:4 | A6:6 F#6:2 C#6:4 E6:4 | F#6:4 A6:4 C7:4 A6:4 | G#6:4 B6:4 E7:8 | D7:2 B6:2 G#6:2 E6:2 D6:2 B5:2 G#5:4' },
    },
  },
  // "Kunang-kunang Nakal" — 140 BPM, E minor: sinkop, swing tipis, akor diminished
  night: {
    bpm: 140, wave: 'tri', leadVol: 0.12, swing: 0.16,
    order: ['A', 'B', 'A2', 'B'],
    sections: {
      A: { chords: ['Em', 'Cmaj7', 'Am7', 'B7', 'Em', 'Cmaj7', 'F#m7b5', 'B7'], drums: 'swing', bass: 'walk', arp: 'up',
        lead: 'B4:2 E5:2 -:1 G5:2 B5:3 A5:2 G5:2 F#5:2 | E5:3 G5:3 B5:2 -:2 C6:2 B5:2 G5:2 | A5:2 C6:2 E6:3 D6:1 C6:2 A5:2 G5:4 | F#5:2 A5:2 B5:2 D#6:2 F#6:4 D#6:2 B5:2 | E6:3 B5:3 G5:2 -:2 E5:2 G5:2 B5:2 | C6:3 B5:3 G5:2 E5:4 D5:2 E5:2 | F#5:2 A5:2 C6:2 E6:4 D#6:2 C6:2 A5:2 | B5:6 A5:2 F#5:2 D#5:2 B4:4' },
      A2: { chords: ['Em', 'Cmaj7', 'Am7', 'B7', 'Em', 'Cmaj7', 'F#m7b5', 'B7'], drums: 'swing', bass: 'walk', arp: 'updown', stabs: true, harm: true,
        lead: 'B4:2 E5:2 -:1 G5:2 B5:3 A5:2 G5:2 F#5:2 | E5:3 G5:3 B5:2 -:2 C6:2 B5:2 G5:2 | A5:2 C6:2 E6:3 D6:1 C6:2 A5:2 G5:4 | F#5:2 A5:2 B5:2 D#6:2 F#6:4 D#6:2 B5:2 | E6:3 B5:3 G5:2 -:2 E5:2 G5:2 B5:2 | C6:3 B5:3 G5:2 E5:4 D5:2 E5:2 | F#5:2 A5:2 C6:2 E6:4 D#6:2 C6:2 A5:2 | B5:6 A5:2 F#5:2 D#5:2 B4:4' },
      B: { chords: ['Am', 'D7', 'Gmaj7', 'Cmaj7', 'Am7', 'A#dim7', 'B7', 'B7'], drums: 'swing', bass: 'walk', arp: 'updown', stabs: true, harm: true,
        lead: 'C6:2 E6:2 A6:4 G6:2 E6:2 C6:4 | D6:2 F#6:2 A6:2 C7:2 A6:4 F#6:4 | B6:3 A6:1 G6:2 F#6:2 D6:4 B5:4 | E6:3 D6:1 C6:2 B5:2 G5:8 | A5:2 C6:2 E6:2 G6:2 A6:4 G6:4 | A#5:2 C#6:2 E6:2 G6:2 A#6:4 G6:4 | B6:4 A6:2 F#6:2 D#6:4 B5:4 | F#6:2 D#6:2 B5:2 A5:2 F#5:2 D#5:2 B4:4' },
    },
  },
  // "Akor Berkurang, Nyali Bertambah" — 176 BPM, C minor: dim7 di mana-mana, breakbeat, naik setengah nada tiap putaran
  boss: {
    bpm: 176, wave: 'p25', leadVol: 0.066, modulate: true,
    order: ['A', 'B', 'A', 'C'],
    sections: {
      A: { chords: ['Cm', 'Ab', 'Bb', 'Bdim7', 'Cm', 'Ab', 'Fm7', 'G7'], drums: 'break', bass: 'gallop', arp: 'up', stabs: true,
        lead: 'G5:2 C6:2 D#6:2 G6:2 F6:2 D#6:2 D6:2 D#6:2 | C6:3 G#5:3 D#6:2 C6:2 G#6:4 G6:2 | F6:2 D6:2 A#5:2 D6:2 F6:2 A#6:4 A6:2 | G#6:2 F6:2 D6:2 B5:2 D6:2 F6:2 G#6:2 B6:2 | C7:4 G6:2 D#6:2 C6:2 D#6:2 G6:4 | G#6:3 G6:1 F6:2 D#6:2 C6:4 D#6:4 | F6:2 G#6:2 C7:2 G#6:2 F6:2 D#6:2 C6:4 | B5:2 D6:2 F6:2 G6:2 B6:2 D7:2 F7:4' },
      B: { chords: ['Abmaj7', 'Bb', 'Gm7', 'Cm', 'Fm', 'Ddim7', 'Ebmaj7', 'G7'], drums: 'break', bass: 'oct', arp: 'updown', stabs: true, harm: true, counter: true,
        lead: 'G6:6 D#6:2 C6:4 D#6:4 | F6:6 D6:2 A#5:4 D6:4 | D6:2 F6:2 G6:2 A#6:2 A6:2 G6:2 F6:4 | D#6:6 D6:2 C6:8 | C6:2 F6:2 G#6:4 G6:2 F6:2 C6:4 | D6:2 F6:2 G#6:2 B6:2 D7:4 B6:4 | A#6:4 G6:2 D#6:2 D7:4 A#6:4 | G6:2 F6:2 D6:2 B5:2 G5:2 B5:2 D6:2 F6:2' },
      C: { chords: ['Cm', 'F#dim7', 'Cm', 'F#dim7', 'Abmaj7', 'Bb', 'Bdim7', 'G7'], drums: 'half', bass: 'oct', arp: 'up', harm: true,
        lead: 'C6:4 D#6:4 G6:4 C7:4 | C7:4 A6:4 F#6:4 D#6:4 | G6:4 C7:4 D#7:8 | D#7:2 C7:2 A6:2 F#6:2 D#6:2 C6:2 A5:4 | G6:6 G#6:2 G6:4 D#6:4 | F6:6 G6:2 F6:4 D6:4 | D6:2 F6:2 G#6:2 B6:2 D7:2 F7:2 G#7:4 | G7:8 -:4 D7:2 B6:2' },
    },
  },
  // "Alarm Daun Gugur" — 184 BPM, D minor (PRD D9): motif sirene dua nada, galop, terasa genting tapi tetap ceria
  disaster: {
    bpm: 184, wave: 'p50', leadVol: 0.06,
    order: ['A', 'B', 'A', 'B'],
    sections: {
      A: { chords: ['Dm', 'Bb', 'C', 'A7', 'Dm', 'Bb', 'Gm', 'A7'], drums: 'drive', bass: 'gallop', arp: 'up', stabs: true,
        lead: 'A5:2 D6:2 A5:2 D6:2 F6:4 E6:2 D6:2 | A#5:2 D6:2 A#5:2 D6:2 F6:2 A#6:4 A6:2 | G6:2 E6:2 C6:2 E6:2 G6:4 F6:2 E6:2 | C#6:2 E6:2 A6:4 G6:2 E6:2 C#6:4 | D6:2 F6:2 A6:2 D7:2 C7:2 A6:2 F6:2 A6:2 | A#6:3 A6:1 F6:2 D6:2 A#5:2 D6:2 F6:4 | G6:2 A#6:2 D7:2 A#6:2 G6:2 F6:2 D6:4 | C#6:2 E6:2 G6:2 A6:2 C#7:2 E7:2 A6:4' },
      B: { chords: ['Gm', 'A7', 'Dm', 'Bb', 'Gm', 'C#dim7', 'A7', 'A7'], drums: 'break', bass: 'oct', arp: 'updown', stabs: true, harm: true, counter: true,
        lead: 'D6:4 G6:4 A#6:6 A6:2 | A6:4 G6:2 E6:2 C#6:4 E6:4 | F6:2 A6:2 D7:4 C7:2 A6:2 F6:4 | F6:2 D6:2 A#5:2 D6:2 F6:4 A#6:4 | A#6:3 A6:1 G6:2 D6:2 A#5:4 D6:4 | C#6:2 E6:2 G6:2 A#6:2 C#7:4 A#6:4 | A6:2 C#7:2 E7:4 C#7:2 A6:2 E6:4 | A6:1 A6:1 -:2 A6:1 A6:1 -:2 C#7:2 E7:2 A7:4' },
    },
  },
};

// ---------- teori musik kecil ----------
const NOTE: Record<string, number> = { C: 0, 'C#': 1, Db: 1, D: 2, 'D#': 3, Eb: 3, E: 4, F: 5, 'F#': 6, Gb: 6, G: 7, 'G#': 8, Ab: 8, A: 9, 'A#': 10, Bb: 10, B: 11 };
const QUAL: [string, number[]][] = [['maj7', [0, 4, 7, 11]], ['m7b5', [0, 3, 6, 10]], ['dim7', [0, 3, 6, 9]], ['m7', [0, 3, 7, 10]], ['dim', [0, 3, 6]], ['sus4', [0, 5, 7]], ['aug', [0, 4, 8]], ['7', [0, 4, 7, 10]], ['m', [0, 3, 7]], ['', [0, 4, 7]]];
function chord(c: string): number[] {
  const m = c.match(/^([A-G][#b]?)(.*)$/)!;
  const root = NOTE[m[1]];
  const q = QUAL.find(([k]) => k === m[2])!;
  return q[1].map((x) => 48 + root + x);
}
const midi = (n: string) => { const m = n.match(/^([A-G][#b]?)(\d)$/)!; return 12 * (parseInt(m[2]) + 1) + NOTE[m[1]]; };
const freq = (m: number) => 440 * Math.pow(2, (m - 69) / 12);

interface Ev { step: number; m: number; len: number }
interface Flat { lead: Ev[]; chords: { step: number; len: number; notes: number[] }[]; sec: Section[]; bars: number }
function flatten(song: Song): Flat {
  const lead: Ev[] = [], chords: Flat['chords'] = [], sec: Section[] = [];
  let bar = 0;
  for (const name of song.order) {
    const s = song.sections[name];
    let st = bar * 16;
    for (const tok of s.lead.replace(/\|/g, ' ').split(/\s+/).filter(Boolean)) {
      const [n, l] = tok.split(':'); const len = parseInt(l);
      if (n !== '-') lead.push({ step: st, m: midi(n), len });
      st += len;
    }
    s.chords.forEach((cs, k) => {
      const parts = cs.split(' ');
      parts.forEach((p, j) => chords.push({ step: (bar + k) * 16 + j * (16 / parts.length), len: 16 / parts.length, notes: chord(p) }));
      sec.push(s);
    });
    bar += s.chords.length;
  }
  return { lead, chords, sec, bars: bar };
}

export class Music {
  private ctx: BaseAudioContext | null = null;
  private out!: GainNode;
  private busA!: GainNode;
  private echoIn!: GainNode;
  volume = 0.35;
  current: TrackId | null = null;
  private song: Song | null = null;
  private flat: Flat | null = null;
  private step = 0;
  private nextTime = 0;
  private transpose = 0;
  private timer: any = null;
  private noiseBuf: AudioBuffer | null = null;
  private duty: Record<string, PeriodicWave> = {};
  private files: Partial<Record<TrackId, HTMLAudioElement>> = {};
  private fileOn: HTMLAudioElement | null = null;
  private paused = false;
  private pendingPlay: TrackId | null = null;

  attach(ctx: BaseAudioContext, master: AudioNode) {
    if (this.ctx) return;
    this.ctx = ctx;
    this.out = ctx.createGain(); this.out.gain.value = this.volume;
    const comp = ctx.createDynamicsCompressor();
    comp.threshold.value = -14; comp.knee.value = 8; comp.ratio.value = 4; comp.attack.value = 0.004; comp.release.value = 0.15;
    this.out.connect(comp); comp.connect(master);
    this.newBus();
    const len = Math.floor(ctx.sampleRate * 0.3);
    this.noiseBuf = ctx.createBuffer(1, len, ctx.sampleRate);
    const d = this.noiseBuf.getChannelData(0); for (let i = 0; i < len; i++) d[i] = Math.random() * 2 - 1;
    for (const [k, w] of [['p12', 0.125], ['p25', 0.25], ['p50', 0.5]] as [string, number][]) {
      const N = 32, re = new Float32Array(N), im = new Float32Array(N);
      for (let n = 1; n < N; n++) im[n] = (2 / (n * Math.PI)) * Math.sin(n * Math.PI * w);
      this.duty[k] = ctx.createPeriodicWave(re, im);
    }
    if (typeof OfflineAudioContext === 'undefined' || !(ctx instanceof OfflineAudioContext)) this.probeFiles();
    if (this.pendingPlay) { const p = this.pendingPlay; this.pendingPlay = null; this.play(p, true); }
  }

  /** bus baru per lagu: gain + gema (delay) khusus melodi */
  private newBus() {
    const ctx = this.ctx!;
    this.busA = ctx.createGain(); this.busA.connect(this.out);
    this.echoIn = ctx.createGain(); this.echoIn.gain.value = 0.3;
    const dl = ctx.createDelay(1); const fb = ctx.createGain(); const lp = ctx.createBiquadFilter();
    lp.type = 'lowpass'; lp.frequency.value = 2600; fb.gain.value = 0.3;
    dl.delayTime.value = this.song ? (60 / this.song.bpm) * 0.75 : 0.3;
    this.echoIn.connect(dl); dl.connect(lp); lp.connect(fb); fb.connect(dl); lp.connect(this.busA);
  }

  /** Opsional: lagu milik sendiri/CC0 menggantikan lagu bawaan lewat music/music.json */
  private probeFiles() {
    fetch('music/music.json', { cache: 'no-cache' }).then((r) => (r.ok && (r.headers.get('content-type') || '').includes('json') ? r.json() : null)).then((j) => {
      if (!j) return;
      for (const id of ['menu', 'day', 'night', 'boss', 'disaster'] as TrackId[]) {
        const f = j[id]; if (typeof f !== 'string' || !/^[\w.\-]+\.(mp3|ogg|m4a)$/i.test(f)) continue;
        const a = new Audio('music/' + f); a.loop = true; a.volume = this.volume; this.files[id] = a;
        if (this.current === id) this.play(id, true);
      }
    }).catch(() => { /* pakai lagu bawaan */ });
  }

  setVolume(v: number) { this.volume = v; if (this.out) this.out.gain.value = v; for (const a of Object.values(this.files)) if (a) a.volume = v; }

  play(id: TrackId, force = false) {
    if (!this.ctx) { this.pendingPlay = id; this.current = id; return; }
    if (this.current === id && !force && (this.timer || this.fileOn)) return;
    this.current = id;
    const ctx = this.ctx;
    if (this.fileOn) { this.fileOn.pause(); this.fileOn = null; }
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    const old = this.busA;
    old.gain.setTargetAtTime(0, ctx.currentTime, 0.15);
    setTimeout(() => old.disconnect(), 1200);
    this.song = SONGS[id]; this.flat = flatten(this.song);
    this.newBus();
    this.busA.gain.value = 0; this.busA.gain.setTargetAtTime(1, ctx.currentTime + 0.08, 0.25);
    const file = this.files[id];
    if (file) { file.currentTime = 0; file.play().catch(() => {}); this.fileOn = file; return; }
    this.step = 0; this.transpose = 0; this.nextTime = ctx.currentTime + 0.12;
    this.timer = setInterval(() => this.scheduleUntil(this.ctx!.currentTime + 0.14), 25);
  }

  stop() {
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    if (this.fileOn) { this.fileOn.pause(); this.fileOn = null; }
    if (this.ctx) this.busA.gain.setTargetAtTime(0, this.ctx.currentTime, 0.1);
    this.current = null;
  }

  setPaused(p: boolean) {
    if (!this.ctx || p === this.paused) return;
    this.paused = p;
    this.out.gain.setTargetAtTime(p ? this.volume * 0.25 : this.volume, this.ctx.currentTime, 0.1);
  }

  /** piringan melambat saat game over */
  slowDown() {
    if (!this.ctx) return;
    if (this.fileOn) { this.fileOn.playbackRate = 0.6; setTimeout(() => this.stop(), 700); return; }
    this.busA.gain.setTargetAtTime(0, this.ctx.currentTime, 0.35);
    if (this.timer) { clearInterval(this.timer); this.timer = null; }
    this.current = null;
  }

  /** Render offline (untuk file pratinjau). */
  renderTrack(id: TrackId, seconds: number) {
    this.song = SONGS[id]; this.flat = flatten(this.song); this.newBus();
    this.step = 0; this.transpose = 0; this.nextTime = 0.05;
    this.busA.gain.value = 1;
    this.scheduleUntil(seconds);
  }

  private scheduleUntil(limit: number) {
    const song = this.song!, F = this.flat!;
    const spb = 60 / song.bpm / 4;
    const total = F.bars * 16;
    while (this.nextTime < limit) {
      const s = this.step % total;
      if (s === 0 && this.step > 0 && song.modulate) this.transpose = (this.transpose + 1) % 4; // naik setengah nada tiap putaran
      const tr = this.transpose;
      // swing: 1/16 genap sedikit ditunda
      const t = this.nextTime + (s % 2 === 1 ? (song.swing ?? 0) * spb : 0);
      const bar = Math.floor(s / 16), inBar = s % 16;
      const sec = F.sec[bar];
      let ch = F.chords[0];
      for (const c of F.chords) { if (c.step <= s) ch = c; else break; }
      const notes = ch.notes.map((n) => n + tr);
      const newChord = ch.step === s;
      // ---- melodi + gema + harmoni ----
      for (const n of F.lead) if (n.step === s) {
        const m = n.m + tr, dur = n.len * spb * 0.9;
        this.note(song.wave, freq(m), t, dur, song.leadVol ?? 0.07, true, true);
        if (sec.harm) {
          // harmoni otomatis: nada akor tertinggi 2–9 semitone di bawah melodi
          let h = -1;
          for (let o = 0; o < 4; o++) for (const c of notes) { const cand = c + 12 * o; if (m - cand >= 3 && m - cand <= 9 && cand > h) h = cand; }
          if (h > 0) this.note('p12', freq(h), t, dur, 0.032);
        }
      }
      // ---- counter-melody: nada akor panjang di register tengah ----
      if (sec.counter && newChord) this.note('tri', freq(notes[notes.length > 3 ? 3 : 2] + 12), t, ch.len * spb * 0.95, 0.05, true);
      // ---- arpeggio 1/16 ----
      if (sec.arp && sec.arp !== 'none') {
        const seq = sec.arp === 'up' ? [0, 1, 2, 3, 4, 5, 6, 7] : [0, 1, 2, 3, 4, 3, 2, 1];
        const idx = seq[inBar % 8];
        const nn = notes[idx % notes.length] + 12 * (1 + Math.floor(idx / notes.length));
        this.note('p12', freq(nn), t, spb * 0.8, 0.024);
      }
      // ---- akor stab sinkop (x..x..x.x..x..x.) ----
      if (sec.stabs && [0, 3, 6, 8, 11, 14].includes(inBar)) for (const c of notes.slice(0, 3)) this.note('p50', freq(c + 12), t, spb * 0.7, 0.018);
      // ---- bass ----
      const root = notes[0] - 12;
      switch (sec.bass) {
        case 'bounce': if (inBar % 4 === 0) this.bass(root, t, spb * 1.6); if (inBar % 4 === 2) this.bass(root + 7, t, spb * 1.4); break;
        case 'oct': if (inBar % 2 === 0) this.bass(inBar % 4 === 2 ? root + 12 : root, t, spb * 1.5); break;
        case 'walk': { const w = [0, 7, 12, 10, 0, 7, 3, 5]; if (inBar % 2 === 0) this.bass(root + w[(inBar / 2) | 0] - (w[(inBar / 2) | 0] === 3 && notes[1] - notes[0] === 4 ? -1 : 0), t, spb * 1.7); break; }
        case 'gallop': if ([0, 3, 4, 6, 8, 11, 12, 14].includes(inBar)) this.bass(inBar % 8 === 4 || inBar % 8 === 6 ? root + 12 : root, t, spb * 0.9); break;
      }
      // ---- drum + fill tiap 4 bar ----
      const fill = bar % 4 === 3 && inBar >= 12;
      if (fill) this.snare(t, 0.06 + (inBar - 12) * 0.02);
      else this.drums(sec.drums, inBar, t);
      if (s % 64 === 0) this.hat(t, 0.05, 0.4); // crash ringan di awal frase
      this.step++; this.nextTime += spb;
    }
  }

  private note(wave: string, f: number, t: number, dur: number, vol: number, vib = false, echo = false) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    if (wave === 'tri') o.type = 'triangle'; else o.setPeriodicWave(this.duty[wave]);
    o.frequency.setValueAtTime(f, t);
    if (vib && dur > 0.2) { o.frequency.setValueAtTime(f, t + 0.12); o.frequency.linearRampToValueAtTime(f * 1.014, t + dur * 0.55); o.frequency.linearRampToValueAtTime(f * 0.993, t + dur * 0.85); }
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(vol, t + 0.006);
    g.gain.setValueAtTime(vol * 0.78, t + Math.max(0.012, dur * 0.5)); g.gain.linearRampToValueAtTime(0, t + dur);
    o.connect(g); g.connect(this.busA); if (echo) g.connect(this.echoIn);
    o.start(t); o.stop(t + dur + 0.02);
  }
  private bass(m: number, t: number, dur: number) {
    this.note('tri', freq(m), t, dur, 0.15);
    this.note('p50', freq(m), t, dur * 0.5, 0.022); // sedikit "gigitan" agar bass memompa
  }
  private noise(t: number, hp: number, dur: number, vol: number) {
    const ctx = this.ctx!;
    const s = ctx.createBufferSource(); s.buffer = this.noiseBuf;
    const f = ctx.createBiquadFilter(); f.type = 'highpass'; f.frequency.value = hp;
    const g = ctx.createGain(); g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + dur);
    s.connect(f); f.connect(g); g.connect(this.busA); s.start(t); s.stop(t + dur + 0.02);
  }
  private kick(t: number, vol = 0.28) {
    const ctx = this.ctx!;
    const o = ctx.createOscillator(); const g = ctx.createGain();
    o.type = 'sine'; o.frequency.setValueAtTime(150, t); o.frequency.exponentialRampToValueAtTime(42, t + 0.12);
    g.gain.setValueAtTime(vol, t); g.gain.exponentialRampToValueAtTime(0.001, t + 0.16);
    o.connect(g); g.connect(this.busA); o.start(t); o.stop(t + 0.18);
  }
  private snare(t: number, vol = 0.12) { this.noise(t, 1300, 0.11, vol); this.note('tri', 190, t, 0.06, vol * 0.6); }
  private hat(t: number, vol = 0.03, dur = 0.03) { this.noise(t, 7500, dur, vol); }

  private drums(style: Drums, i: number, t: number) {
    switch (style) {
      case 'bouncy': if (i === 0 || i === 8 || i === 10) this.kick(t, 0.22); if (i === 4 || i === 12) this.snare(t, 0.08); if (i % 2 === 0) this.hat(t, 0.022); break;
      case 'drive': if (i % 4 === 0) this.kick(t); if (i === 4 || i === 12) this.snare(t, 0.11); if (i % 2 === 1) this.hat(t, 0.028); else this.hat(t, 0.014); break;
      case 'swing': if (i === 0 || i === 10) this.kick(t, 0.2); if (i === 4 || i === 12) this.snare(t, 0.07); if ([0, 3, 4, 7, 8, 11, 12, 15].includes(i)) this.hat(t, i % 4 === 3 ? 0.03 : 0.018); break;
      case 'break': if (i === 0 || i === 6 || i === 10) this.kick(t); if (i === 4 || i === 12) this.snare(t, 0.13); if (i === 15 || i === 7) this.snare(t, 0.04); this.hat(t, i % 2 ? 0.016 : 0.032); break;
      case 'half': if (i === 0) this.kick(t); if (i === 8) this.snare(t, 0.12); if (i % 4 === 2) this.hat(t, 0.03, 0.08); break;
    }
  }

  /** Jingle pendek */
  jingle(name: 'boss' | 'gameover' | 'victory') {
    if (!this.ctx) return;
    const t0 = this.ctx.currentTime + 0.02;
    const seq: Record<string, [string, number][]> = {
      boss: [['C4', 0], ['C4', 0.1], ['D#4', 0.2], ['F#4', 0.34], ['A4', 0.5], ['C5', 0.66]],
      gameover: [['E5', 0], ['D#5', 0.22], ['D5', 0.44], ['C#5', 0.66], ['C5', 0.9]],
      victory: [['C5', 0], ['E5', 0.1], ['G5', 0.2], ['C6', 0.3], ['G5', 0.45], ['C6', 0.55]],
    };
    for (const [n, dt] of seq[name]) this.note(name === 'gameover' ? 'tri' : 'p25', freq(midi(n)), t0 + dt, name === 'gameover' ? 0.3 : 0.16, 0.12);
    if (name === 'boss') this.kick(t0, 0.35);
  }
}
