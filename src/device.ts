// Deteksi perangkat (PRD v0.8): HP/tablet vs PC/laptop. Dipakai untuk grafik bawaan, kontrol sentuh, dan batas fps.
export interface DeviceInfo {
  /** HP / tablet */
  mobile: boolean;
  /** tampilkan kontrol sentuh (HP/tablet tanpa mouse) */
  touchUI: boolean;
  /** HP kelas atas (boleh grafik Sedang) */
  strong: boolean;
  /** batasi 60 fps di layar 90/120 Hz supaya HP tidak panas & hemat baterai */
  fpsCap: number;
  label: 'mobile' | 'desktop';
}

function detect(): DeviceInfo {
  const nav: any = typeof navigator !== 'undefined' ? navigator : {};
  const ua = String(nav.userAgent || '');
  const mm = (q: string) => { try { return matchMedia(q).matches; } catch { return false; } };
  const coarse = mm('(pointer: coarse)'), anyFine = mm('(any-pointer: fine)'), hover = mm('(hover: hover)');
  const touchPts = nav.maxTouchPoints || 0;
  const uaMobile = nav.userAgentData?.mobile === true || /Android|iPhone|iPod|Mobile|Silk|Kindle|Opera Mini|IEMobile/i.test(ua);
  const iPadOS = /Macintosh/.test(ua) && touchPts > 1; // iPad mengaku Mac
  const tablet = /iPad|Tablet/i.test(ua) || iPadOS;
  const small = Math.min(screen.width || 9999, screen.height || 9999) <= 900;
  // laptop layar sentuh: punya mouse/touchpad (any-pointer: fine + hover) → tetap PC
  const mobile = uaMobile || tablet || (coarse && !anyFine && touchPts > 0 && small);
  const touchUI = mobile || (coarse && !anyFine && !hover);
  const cores = nav.hardwareConcurrency || 4, mem = nav.deviceMemory || 4;
  const strong = mobile && cores >= 8 && mem >= 6;
  // ?device=mobile|desktop untuk uji
  const force = new URLSearchParams(location.search).get('device');
  const m = force === 'mobile' ? true : force === 'desktop' ? false : mobile;
  return { mobile: m, touchUI: force ? m : touchUI, strong, fpsCap: m ? 60 : 0, label: m ? 'mobile' : 'desktop' };
}

export const DEVICE: DeviceInfo = detect();
