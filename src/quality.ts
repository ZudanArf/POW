import { DEVICE } from './device';
// Deteksi tier perangkat + resolusi adaptif (lihat PRD Bagian 17: Optimasi low-end)
export type Tier = 'tinggi' | 'sedang' | 'rendah';

export interface QualitySettings {
  tier: Tier;
  maxPixelRatio: number;
  antialias: boolean;
  maxEnemies: number;
  groundLeaves: number;
  fallingLeaves: number;
  particles: number;
  enemyOutline: boolean;
}

const PRESETS: Record<Tier, Omit<QualitySettings, 'tier'>> = {
  tinggi: { maxPixelRatio: 1.5, antialias: true, maxEnemies: 900, groundLeaves: 2000, fallingLeaves: 220, particles: 600, enemyOutline: true },
  sedang: { maxPixelRatio: 1.25, antialias: false, maxEnemies: 650, groundLeaves: 1000, fallingLeaves: 140, particles: 400, enemyOutline: true },
  rendah: { maxPixelRatio: 1.0, antialias: false, maxEnemies: 320, groundLeaves: 400, fallingLeaves: 60, particles: 220, enemyOutline: false },
};

export function detectTier(): Tier {
  const q = new URLSearchParams(location.search).get('q');
  if (q === 'tinggi' || q === 'sedang' || q === 'rendah') return q;
  try {
    const saved = localStorage.getItem('pow.tier');
    if (saved === 'tinggi' || saved === 'sedang' || saved === 'rendah') return saved;
  } catch { /* storage diblokir */ }
  const nav: any = navigator;
  const cores = nav.hardwareConcurrency || 4;
  const mem = nav.deviceMemory || 4;
  const touch = 'ontouchstart' in window || nav.maxTouchPoints > 0;
  let gpu = '';
  try {
    const gl = document.createElement('canvas').getContext('webgl2') as WebGL2RenderingContext | null;
    const ext = gl && gl.getExtension('WEBGL_debug_renderer_info');
    if (gl && ext) gpu = String(gl.getParameter(ext.UNMASKED_RENDERER_WEBGL));
  } catch { /* ignore */ }
  const weakGpu = /Intel\(R\) HD|Intel HD|Mali|Adreno \(TM\) [3-5]|PowerVR|SwiftShader|llvmpipe/i.test(gpu);
  // v0.8: HP → Rendah; HP kelas atas (8 inti, RAM ≥ 6 GB, GPU kuat) → Sedang. Tidak pernah Tinggi di HP.
  if (DEVICE.mobile) return DEVICE.strong && !weakGpu && /Apple|Adreno \(TM\) [6-9]|Immortalis|Xclipse/i.test(gpu) ? 'sedang' : 'rendah';
  if (weakGpu || (cores <= 4 && mem <= 4) || (touch && cores <= 6)) return 'rendah';
  if (/NVIDIA|GeForce|Radeon RX|Apple M[2-9]/i.test(gpu) && cores >= 8) return 'tinggi';
  return 'sedang';
}

export function getSettings(tier: Tier): QualitySettings {
  return { tier, ...PRESETS[tier] };
}

export function saveTier(t: Tier) { try { localStorage.setItem('pow.tier', t); } catch { /* ignore */ } }

/** Pixel ratio adaptif (PRD D2): rata-rata ±2 detik, batas bawah 0,85× DPR tier, naik-turun dengan histeresis. */
export class AdaptiveResolution {
  ratio: number;
  private acc = 0;
  private n = 0;
  private slow = 0;
  constructor(public max: number, public min = 0.5, floor = 0.85) {
    this.ratio = Math.min(window.devicePixelRatio || 1, max);
    this.min = Math.max(min, this.ratio * floor);
  }
  /** @returns true jika ratio berubah */
  sample(dtMs: number): boolean {
    if (dtMs > 250) return false; // tab baru aktif lagi / jeda: abaikan
    this.acc += dtMs; this.n++;
    if (this.n < 120) return false;
    const avg = this.acc / this.n; this.acc = 0; this.n = 0;
    const cap = Math.min(window.devicePixelRatio || 1, this.max);
    let next = this.ratio;
    if (avg > 24) { this.slow++; if (this.slow >= 2) { next = Math.max(this.min, this.ratio - 0.05); this.slow = 0; } }
    else { this.slow = 0; if (avg < 15) next = Math.min(cap, this.ratio + 0.05); }
    if (Math.abs(next - this.ratio) > 0.001) { this.ratio = next; return true; }
    return false;
  }
}
