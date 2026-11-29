# PRD Tambahan v0.8 — Jejak Komik Baru, Buff Tombak, Auto-Skip Cepat, Deteksi HP/PC

v0.8 mengganti jejak proyektil dengan **swoosh ala komik Amerika**, menambah efek tembakan busur/tongkat, mem-buff Tombak, mengubah auto-skip (OFF di awal, spawn 3,5× saat ON), dan menambah deteksi perangkat HP/PC dengan pengaturan otomatis.

## H0. Pemahaman Permintaan

| # | Permintaan | Solusi | Bagian |
|---|---|---|---|
| 1 | Animasi serangan & angin panah/sihir kurang komik | Pita swoosh meruncing bergaris tinta + garis kecepatan + kepulan asap/kilau; efek hentak saat menembak | H1 |
| 2 | Tombak terlalu lemah | Laju serang ×1,1; jangkauan 5 → 7,5 m (L8 7 → 10 m), lebar +8% | H2 |
| 3 | Auto-skip jangan langsung ON | Selalu OFF di awal run; tidak disimpan antar run | H2 |
| 4 | Saat auto ON musuh keluar 3–4× lebih cepat | Laju spawn ×3,5 selama AUTO ON | H2 |
| 5 | Optimasi desktop & HP, sistem mendeteksi HP/PC | Modul deteksi perangkat + penyesuaian otomatis; jejak dibangun sekali per frame | H3 |

## H1. Jejak Komik

| Proyektil | Gaya |
|---|---|
| Panah pemain / musuh | Swoosh krem-putih, garis tinta, 2 garis kecepatan, kepulan asap putih |
| Panah api | Swoosh oranye, inti kuning |
| Bola sihir pemain | Swoosh ungu + kilau bintang |
| Bola api Penyihir Labu / bola ungu boss | Swoosh oranye/ungu + asap berwarna |
| Saat menembak | Busur: garis hentak + kepulan. Tongkat: semburan + 3 bintang. Musuh: garis hentak / semburan di moncong |

Semua pita digambar dalam 1 draw call per sistem, dibangun sekali per frame (bukan per langkah simulasi).

## H2. Rebalance

| Item | Sebelum | Sesudah |
|---|---|---|
| Tombak: jeda serang | 1,0 dtk | 0,91 dtk (×1,1 lebih cepat) |
| Tombak: jangkauan | 5 m (L8 7 m) | 7,5 m (L8 10 m) |
| Tombak: lebar | 1,2 m | 1,3 m |
| Auto-skip di awal run | ikut pengaturan tersimpan | selalu OFF |
| Laju spawn saat AUTO ON | ×1 | ×3,5 |

## H3. Deteksi Perangkat & Optimasi

| Perangkat | Deteksi | Penyesuaian |
|---|---|---|
| HP / tablet | UA mobile, iPadOS, atau layar sentuh tanpa mouse & layar kecil | Kontrol sentuh, grafik Rendah (HP kelas atas: Sedang), batas 60 fps di layar 90/120 Hz, jejak lebih sedikit |
| PC / laptop | Ada mouse/touchpad (termasuk laptop layar sentuh) | Kontrol keyboard-mouse, grafik sesuai GPU, fps tanpa batas |

- Terlihat di Pengaturan ("Terdeteksi: HP / tablet" atau "PC / laptop") dan overlay F3. Uji paksa: `?device=mobile` / `?device=desktop`.
- Jejak: titik & arah dihitung sekali per pita lalu dipakai ulang untuk 5 lapis; hanya bagian buffer terpakai yang diunggah.

## H4. Hasil Uji

| Uji | Hasil |
|---|---|
| Fast-forward 20 wave (AUTO ON) | 0 error, 4 boss, 4 luapan |
| E2E emulator Vercel | 17/17 (termasuk auto-skip OFF di awal) |
| Deteksi: PC / HP Android / iPad | PC → desktop; HP & iPad → mobile + kontrol sentuh |
| Input 144 Hz | 200/200 |
| Keybind, Cara Bermain, pilih kelas, sentuh | lulus |
| Simulasi 870 musuh (Tinggi, busur) | 1,67 ms/langkah |
| HP diperlambat 4×, 305 musuh | simulasi 2,7 ms + kirim gambar 12 ms per frame |
| Jejak 210 proyektil aktif | ±0,5 ms per frame |
