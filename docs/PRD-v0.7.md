# PRD Tambahan v0.7 — Ringan, KO Boss Meledak, Cara Bermain, Jejak Angin, Rebalance, Bioma Berkelok

v0.7 membuat game lebih ringan di HP dan desktop, mengganti tampilan KO boss dengan animasi mati lalu ledakan komik, dan menambah tombol Cara Bermain. Proyektil kini punya jejak angin komik. Pemain wajib memilih kelas sendiri, Mode Singa dihapus, Spell Vamp dan drop peti dikurangi. Batas bioma dibuat berkelok dan isi tiap bioma ditambah.

## G0. Pemahaman Permintaan

| # | Permintaan | Solusi | Bagian |
|---|---|---|---|
| 1 | Game tetap ringan sekali di browser desktop & HP | Gabung prop per petak (frustum culling), model musuh lebih ringan di tier rendah, penjaga performa otomatis, font disubset, kamera jauh 150 m | G1 |
| 2 | KO boss jelek → animasi mati lalu meledak ala komik | Boss goyang-berkedip-bengkak 1,7 dtk lalu ledakan KA-BOOM; panel K.O. dihapus | G2 |
| 3 | Tulisan boss tanpa "Putaran 1" | Label putaran dihapus; putaran ≥ 2 ditandai ★ | G2 |
| 4 | Tombol Cara Bermain | 7 halaman tutorial di menu judul & jeda, 5 bahasa | G3 |
| 5 | Proyektil diberi angin kartun komik | Jejak garis kecepatan + gumpalan angin, bergaris tinta | G4 |
| 6 | Kelas tidak terpilih otomatis | Tidak ada kelas terpilih; tombol Mulai abu-abu sampai kartu dipilih | G5 |
| 7 | Rebalance, nerf vamp | Lihat tabel G5 | G5 |
| 8 | Drop peti dikurangi | Lihat tabel G5 | G5 |
| 9 | Hapus Mode Singa | Dihapus dari HUD, keybind, gamepad, logika | G5 |
| 10 | Batas bioma berkelok, isi bioma lebih ramai | Batas bergelombang ±7,5 m; 4–5 landmark + penutup tanah per bioma | G6 |

## G1. Performa

- Prop dunia & bioma digabung per petak 48 m (80 m di tier rendah) → bagian di luar layar tidak digambar.
- Model musuh di tier rendah ±30% segitiga lebih sedikit; jejak angin tanpa outline di tier rendah.
- Penjaga performa: bila rata-rata < ±33 fps selama 8 detik → grafik turun satu tingkat otomatis (sekali, hanya jika pemain belum memilih grafik sendiri); di tier rendah batas musuh turun bertahap sampai 60% lalu naik lagi saat lancar. Resolusi adaptif boleh turun sampai 70%.
- Font Bangers & Fredoka disubset ke Latin (id/en/es/pt); berkas .woff cadangan tidak lagi dikirim.

## G2. KO Boss

| Fase | Durasi | Isi |
|---|---|---|
| Sekarat | 1,7 dtk | "UGHH…!", boss diam, goyang makin cepat, berkedip putih, membengkak 28%, letupan kecil komik di sekitar tubuh |
| Ledakan | — | Semburan putih + kuning + oranye bertumpuk, garis kecepatan radial, 8 awan asap halftone, bintang terpental, tulisan **KA-BOOM!**, 2 gelombang cincin, guncangan |
| Hadiah | saat ledakan | XP, magnet, gold, peti emas, pagar bioma terbuka, banner "Nama Boss — BOSS TUMBANG!" |

## G3. Cara Bermain

Halaman: Tujuan · Kontrol (mengikuti keybind / versi sentuh) · Wave & Luapan · Naik Level & Kartu · Benang, Toko & Peti · Boss & Bioma · Tips. Titik merah "baru" di tombol sampai pertama kali dibuka.

## G4. Jejak Angin Proyektil

Berlaku untuk proyektil musuh (panah, bola api Penyihir Labu, bola ungu) dan proyektil pemain (panah, bola sihir, panah hujan). Panjang jejak mengikuti kecepatan, berkibas halus.

## G5. Kelas, Rebalance, Peti

| Item | Sebelum | Sesudah |
|---|---|---|
| Spell Vamp L1/L2/L3 | 3/5/7% damage, maks 2/3/4 HP/dtk | 1,5/2,5/3,5%, maks 0,8/1,3/2 HP/dtk |
| Peluang kartu Vamp muncul | 35% | 20% |
| Peti perak dari elite | selalu | 25%, maks 1 per 25 dtk |
| Peti kayu berkala | tiap 75 dtk | tiap 120 dtk |
| Peti gua | tiap 55 dtk | tiap 90 dtk |
| Peti perak wave beres | tiap 3 wave | tiap 5 wave |
| Peti saat bioma terbuka | 3 emas | 1 emas + 1 perak |
| Mode Singa | ada (R) | dihapus |
| Pilih kelas | Penyihir terpilih otomatis | wajib pilih; tombol Mulai aktif setelah memilih |

## G6. Bioma

- Batas lembah ↔ bioma dan antarbioma bergelombang (dua gelombang sinus, ±7,5 m); pagar duri mengikuti lengkungan. Tepi luar dunia tetap.
- Tambahan: Padang Bunga (orang-orangan sawah, petak labu-kubis, sarang lebah, gerobak jerami, rumput), Rawa (jamur raksasa bercahaya, titian papan, pondok penyihir, batang lapuk, alang-alang), Mesa (menara air, kerangka raksasa, roda & tong, tumbleweed, kerikil), Tundra (igloo, kereta luncur, batu bersalju, gundukan salju), Sakura (gerbang torii, rumpun bambu, kolam koi + jembatan, rumput).

## G7. Hasil Uji

| Uji | Hasil |
|---|---|
| Fast-forward 20 wave | 0 error, tidak ada wave macet, 4 boss meledak, luapan wave 3/7/11/19 |
| Animasi KO boss | Sekarat 1,7 dtk → ledakan → peti emas + bioma terbuka |
| Pilih kelas | Mulai nonaktif sebelum memilih; Enter tidak memulai; setelah memilih → main |
| Cara Bermain | 7 halaman, titik "baru" hilang setelah dibuka |
| Input 144 Hz | 200/200; E tidak memicu apa pun |
| Keybind | ganti, tukar, simpan, reset lulus |
| E2E emulator Vercel | 17/17, 0 error, 0 pelanggaran CSP |
| HP (sentuh) | joystick, kamera, lompat, Q, jeda berfungsi |
| CPU HP diperlambat 4×, 310 musuh | simulasi 4,6–4,9 ms + kirim gambar ±16 ms per frame |
| Unduhan awal | ±306 KB gzip (JS 241 KB + CSS 11 KB + font 49 KB + HTML) |

## G8. v0.7.1 — Optimasi & Pembersihan

| Item | Sebelum | Sesudah |
|---|---|---|
| Waktu simulasi per langkah, 870 musuh, grafik Tinggi | 4,03 ms | 1,61 ms (−60%) |
| Simulasi per langkah, HP diperlambat 4×, 315 musuh | 4,9 ms | 2,5 ms |
| Kirim gambar per frame, HP diperlambat 4× | ±16 ms | ±13 ms |
| Penyebab utama | Tulisan komik memaksa layout ulang tiap muncul; pencarian spasial memeriksa 25 sel per proyektil | Animasi diganti tanpa layout ulang + dibatasi ±20/detik; bantalan pencarian = radius musuh terbesar (±9 sel) |

Pembersihan: `src/lofi.ts` (mesin lofi eksperimen), folder `tools/` (pratinjau model), sisa kode Mode Singa (surai, pegas, tombol), 24 kunci teks tak terpakai di 5 bahasa, impor tak terpakai, dependensi `@fontsource/*`. Bagian README yang merujuk file yang sudah tidak ada dihapus.

Uji ulang: fast-forward 25 wave (5 boss, 5 luapan, 0 error), E2E emulator Vercel 17/17, input 144 Hz 200/200, keybind, Cara Bermain, pilih kelas, kontrol sentuh — semua lulus.
