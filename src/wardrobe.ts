// Gold & Lemari Pakaian (PRD D8) — murni kosmetik, disimpan di perangkat.
export type Slot = 'hat' | 'cloak' | 'fur' | 'acc' | 'trail';
export interface Item { id: string; slot: Slot; price: number; swatch: string; swatch2?: string }
export type Outfit = Record<Slot, string>;

export const SLOTS: Slot[] = ['hat', 'cloak', 'fur', 'acc', 'trail'];
export const ITEMS: Item[] = [
  { id: 'hat.classic', slot: 'hat', price: 0, swatch: '#4f5878', swatch2: '#ffc2d1' },
  { id: 'hat.beret', slot: 'hat', price: 90, swatch: '#c0392b' },
  { id: 'hat.pumpkin', slot: 'hat', price: 120, swatch: '#e8762e', swatch2: '#5f8a3a' },
  { id: 'hat.night', slot: 'hat', price: 150, swatch: '#3b2f6b', swatch2: '#ffd23f' },
  { id: 'hat.mushroom', slot: 'hat', price: 180, swatch: '#d9452f', swatch2: '#fff6e9' },
  { id: 'hat.maple', slot: 'hat', price: 200, swatch: '#f07b3f', swatch2: '#f7c548' },
  { id: 'hat.frog', slot: 'hat', price: 250, swatch: '#7cb342', swatch2: '#ffffff' },
  { id: 'hat.knight', slot: 'hat', price: 300, swatch: '#c9d1dc', swatch2: '#e2422d' },
  { id: 'cloak.slate', slot: 'cloak', price: 0, swatch: '#8796b3' },
  { id: 'cloak.maple', slot: 'cloak', price: 80, swatch: '#e27b3a' },
  { id: 'cloak.forest', slot: 'cloak', price: 80, swatch: '#5f8a5a' },
  { id: 'cloak.night', slot: 'cloak', price: 100, swatch: '#5b4a8f' },
  { id: 'cloak.berry', slot: 'cloak', price: 100, swatch: '#d8586b' },
  { id: 'cloak.sky', slot: 'cloak', price: 160, swatch: '#8ec5e8' },
  { id: 'cloak.star', slot: 'cloak', price: 400, swatch: '#2c2a5a', swatch2: '#ffd23f' },
  { id: 'fur.tabby', slot: 'fur', price: 0, swatch: '#f5a14a', swatch2: '#d9772a' },
  { id: 'fur.mist', slot: 'fur', price: 120, swatch: '#a9a9b8', swatch2: '#86869a' },
  { id: 'fur.calico', slot: 'fur', price: 150, swatch: '#fff0dc', swatch2: '#e2873a' },
  { id: 'fur.black', slot: 'fur', price: 150, swatch: '#3a3236', swatch2: '#2a2226' },
  { id: 'fur.snow', slot: 'fur', price: 150, swatch: '#fff8f0', swatch2: '#e9dfd2' },
  { id: 'fur.siamese', slot: 'fur', price: 200, swatch: '#f3e2c8', swatch2: '#7a5a48' },
  { id: 'acc.none', slot: 'acc', price: 0, swatch: '#fff6e9' },
  { id: 'acc.scarf', slot: 'acc', price: 60, swatch: '#e2422d', swatch2: '#fff6e9' },
  { id: 'acc.bell', slot: 'acc', price: 60, swatch: '#ffd23f' },
  { id: 'acc.ribbon', slot: 'acc', price: 70, swatch: '#ff9fb0' },
  { id: 'acc.glasses', slot: 'acc', price: 80, swatch: '#5b3a29' },
  { id: 'trail.leaf', slot: 'trail', price: 0, swatch: '#fff3b0' },
  { id: 'trail.gold', slot: 'trail', price: 120, swatch: '#ffd23f' },
  { id: 'trail.sakura', slot: 'trail', price: 150, swatch: '#ffb7d0' },
  { id: 'trail.bubble', slot: 'trail', price: 150, swatch: '#bfe9ff' },
  { id: 'trail.rainbow', slot: 'trail', price: 300, swatch: '#ff7a5c', swatch2: '#8ec5e8' },
];
export const DEFAULT_OUTFIT: Outfit = { hat: 'hat.classic', cloak: 'cloak.slate', fur: 'fur.tabby', acc: 'acc.none', trail: 'trail.leaf' };
export const itemById = (id: string) => ITEMS.find((i) => i.id === id);

/** Sumber gold (PRD D8) */
export const GOLD = { coinChance: 0.03, elite: 10, bossBase: 50, bossPerLoop: 25, chest: [5, 15, 40], disaster: 10, scoreDiv: 1000 };

export class Wardrobe {
  gold = 0;
  owned = new Set<string>();
  outfit: Outfit = { ...DEFAULT_OUTFIT };
  constructor() {
    try {
      this.gold = Math.max(0, parseInt(localStorage.getItem('pow.gold') || '0') || 0);
      const w = JSON.parse(localStorage.getItem('pow.wardrobe') || '{}');
      if (Array.isArray(w.owned)) for (const id of w.owned) if (itemById(id)) this.owned.add(id);
      if (w.outfit) for (const s of SLOTS) if (typeof w.outfit[s] === 'string' && itemById(w.outfit[s])) this.outfit[s] = w.outfit[s];
    } catch { /* data rusak: pakai bawaan */ }
    for (const i of ITEMS) if (i.price === 0) this.owned.add(i.id);
    for (const s of SLOTS) if (!this.owned.has(this.outfit[s])) this.outfit[s] = DEFAULT_OUTFIT[s];
  }
  save() {
    try {
      localStorage.setItem('pow.gold', String(this.gold));
      localStorage.setItem('pow.wardrobe', JSON.stringify({ owned: [...this.owned], outfit: this.outfit }));
    } catch { /* penyimpanan diblok */ }
  }
  addGold(n: number) { this.gold += Math.max(0, Math.floor(n)); this.save(); }
  buy(id: string): boolean {
    const it = itemById(id); if (!it || this.owned.has(id) || this.gold < it.price) return false;
    this.gold -= it.price; this.owned.add(id); this.save(); return true;
  }
  equip(id: string): boolean {
    const it = itemById(id); if (!it || !this.owned.has(id)) return false;
    this.outfit[it.slot] = id; this.save(); return true;
  }
}

/** warna jejak bintang; "pelangi" berganti warna tiap percikan */
export function trailColor(id: string): string {
  if (id === 'trail.rainbow') return `hsl(${Math.floor(Math.random() * 360)}, 85%, 70%)`;
  return itemById(id)?.swatch ?? '#fff3b0';
}
