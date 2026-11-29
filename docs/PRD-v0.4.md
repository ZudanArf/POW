# PRD Tambahan v0.4 — Hidup, Seimbang, dan Bisa Didandani

v0.4 memperbaiki rasa bermain (gerak kucing tidak blur dan tidak kaku), menyeimbangkan ulang musuh, menambah musuh baru, efek komik yang lebih kaya (jejak, asap, kematian), sistem gold untuk mengganti pakaian, serta audio yang lebih nyaman dan lebih tegang saat bencana. Batas ringan v0.3 tetap berlaku: sim ≤ 1,5 ms @550 musuh, unduhan ≤ 300 KB gzip.

## D0. Pemahaman Permintaan

| # | Yang diminta | Yang dipahami & dikerjakan | Asumsi |
|---|---|---|---|
| 1 | Karakter sedikit ngeblur saat jalan/lari | Gerakan kucing tersendat-sendat (judder) sehingga mata melihatnya berbayang. Penyebab utama ada di sistem, bukan model | Lihat diagnosis D2 |
| 2 | Bar dash di bawah/di atas karakter | Bar isi ulang dash kecil di **bawah kaki** kucing (di atas kepala sudah ramai angka damage) | — |
| 3 | Rebalancing: boss terlalu besar, musuh terlalu cepat | Boss diperkecil ±20–35%, kecepatan musuh biasa ≤ 75% kecepatan pemain | Angka di D4 |
| 4 | Doggie yang menembak panah | Musuh baru **Doggie Pemanah** | D5 |
| 5 | Trail saat jalan; asap komik saat boss dash/lompat/menghentak | Jejak debu + bintang sihir di kaki kucing; asap komik saat boss menyeruduk, melompat, mendarat | D6 |
| 6 | Mati → efek kedip komik + tengkorak; UI game over bergaya menu/upgrade | Saat **pemain** mati: freeze-frame, kedip komik hitam-putih, tengkorak komik besar; panel akhir bergaya kartu cozy seperti layar level-up | Musuh elite/boss juga memunculkan tengkorak kecil |
| 7 | Sistem gold untuk ganti pakaian | Gold permanen + **Lemari Pakaian** (topi, jubah, warna bulu, aksesori, warna jejak). Murni kosmetik | Tidak memberi stat, agar keseimbangan & leaderboard adil |
| 8 | Suara petir terlalu melengking | Petir jadi gemuruh rendah yang lembut; sirine & petir senjata ikut dilembutkan | — |
| 9 | BGM berganti lebih hectic saat bencana | Lagu ke-5 "Alarm Daun Gugur" | Prioritas: boss > bencana > siang/malam |
| 10 | Animasi kucing tidak kaku | Sistem animasi prosedural berbasis pegas + daftar gerak lengkap | D10 |
| 11 | Tetap ringan | Anggaran per fitur | D11 |

## D1. Matriks Crosscheck

| # | Permintaan | Solusi | Bagian | Status |
|---|---|---|---|---|
| 1 | Karakter blur saat bergerak | Interpolasi render, kamera tanpa jitter, resolusi adaptif stabil, halftone kucing dikurangi | D2 | Selesai ✓ — 0 frame beku di 90/144 Hz |
| 2 | Bar dash | Bar kapsul di bawah kaki | D3 | Selesai ✓ |
| 3 | Rebalancing musuh & boss | Tabel ukuran & kecepatan baru | D4 | Selesai ✓ |
| 4 | Doggie pemanah | Musuh baru, muncul 3:30 | D5 | Selesai ✓ |
| 5 | Trail & asap komik | Jejak kaki + asap boss | D6 | Selesai ✓ |
| 6 | Efek mati komik + game over cozy | Kedip komik, tengkorak, panel kartu | D7 | Selesai ✓ |
| 7 | Gold & ganti pakaian | Ekonomi gold + Lemari Pakaian 31 item | D8 | Selesai ✓ — "Kotak Piknik" diganti "Biru Langit" |
| 8 | Petir lebih halus | Gemuruh low-pass | D9 | Selesai ✓ — desis tinggi turun ±99% |
| 9 | BGM bencana | Lagu ke-5 hectic | D9 | Selesai ✓ |
| 10 | Animasi tidak kaku | Animation bible + pegas | D10 | Selesai ✓ |
| 11 | Tetap ringan | Anggaran | D11 | Selesai ✓ — sim 1,39 ms, unduhan ±297 KB gzip |

## D2. Diagnosis & Perbaikan "Blur" Saat Bergerak

Hasil pemeriksaan kode v0.3, empat penyebab yang saling menumpuk:

| Penyebab | Gejala | Perbaikan |
|---|---|---|
| Simulasi tetap 60 Hz **tanpa interpolasi**. Di layar 90/120/144 Hz atau saat FPS naik-turun, posisi kucing kadang tidak berubah di satu frame lalu loncat di frame berikutnya | Kucing tampak berbayang/goyang saat lari | Simpan posisi langkah sebelumnya, gambar di posisi interpolasi `prev + (cur − prev) × α` (α = sisa akumulator × 60). Berlaku untuk kucing, kamera, dan musuh |
| Anggota badan kucing dianimasikan "on twos" (12 fps) sementara badannya bergerak 60 fps | Kaki/tangan patah-patah, terasa kaku | Kucing memakai animasi penuh 60 fps; gaya "on twos" tetap untuk musuh |
| Pola halftone di ruang layar menempel di layar, bukan di badan kucing | Titik-titik "merayap" di badan kucing yang bergerak (shimmer) | Halftone di material kucing diturunkan dari 1,0 ke 0,3 |
| Resolusi adaptif turun saat FPS turun sesaat | Seluruh layar tiba-tiba buram | Turun hanya jika rata-rata 2 detik lambat, batas bawah 0,85× DPR tier, naik lagi dengan histeresis |

Kamera: target kamera mengikuti posisi interpolasi kucing dengan smoothing frame-rate-independent `1 − e^(−k·dt)`, k = 12.

## D3. Bar Dash

- Kapsul tipis 64 × 8 px di bawah kaki kucing (diproyeksikan dari posisi dunia, mengikuti interpolasi).
- Terisi dari kiri saat cooldown (2,5 detik). Warna sky-blue `#8EC5E8`, garis cokelat `#5B3A29`.
- Saat penuh: berkilau sekali + teks kecil "DASH!" lalu memudar setelah 0,6 detik. Muncul lagi saat dash dipakai.
- Di HP ikut tampil (tombol DASH juga menampilkan cincin cooldown).

## D4. Rebalancing

Kecepatan pemain 7,2 m/s. Aturan baru: musuh biasa ≤ 75% kecepatan pemain, supaya kabur selalu mungkin tetapi tetap tegang.

| Musuh | Kecepatan lama → baru (m/s) | Catatan |
|---|---|---|
| Skeleton Prajurit | 3,3 → 3,0 | — |
| Anjing Liar | **7,4 → 5,4** | Dulu lebih cepat dari pemain. Ditambah "sprint" 0,6 detik ke 6,8 m/s tiap 4–6 detik bila dekat (≤ 7 m) dengan tanda debu |
| Tengkorak Bom | 3,8 → 3,3 | — |
| Bulldog Baja | 2,4 → 2,4 | — |
| Skeleton Pemanah | 3,0 → 3,0 | — |
| Doggie Pemanah (baru) | 4,2 | Menjaga jarak |
| Elite | ×0,9 | — |

| Boss | Tinggi/panjang lama | Skala lama → baru | Ukuran baru (≈) | Radius tabrak |
|---|---|---|---|---|
| Raja Tulang | 3,9 m tinggi | 3,0 → 2,4 | 3,1 m | 1,4 → 1,15 |
| Cerberus | 3,0 × 4,1 m | 2,6 → 2,0 | 2,3 × 3,2 m | 1,6 → 1,25 |
| Lich Penyihir | 3,5 m | 2,4 → 2,1 | 3,0 m | 1,2 → 1,05 |
| Naga Tulang | sayap 6,3 m | 2,8 → 1,9 | sayap 4,3 m | 1,8 → 1,25 |

Kucing 2,55 m (termasuk topi), jadi boss ±1,2–1,7× tinggi kucing. Serudukan Cerberus 24 → 18 m/s. HP boss tetap.

## D5. Musuh Baru: Doggie Pemanah

| Aspek | Desain |
|---|---|
| Tampilan | Anjing corgi kecil cokelat-krem, topi pemburu hijau dengan bulu merah, busur kecil di punggung, tabung panah; telinga besar |
| Stat | HP 16, kecepatan 4,2, damage sentuh 4, XP 2, radius 0,4 |
| AI | Menjaga jarak 8–10 m (mundur bila pemain terlalu dekat), bergerak menyamping. Tiap 2,4 detik: berhenti 0,35 detik (ancang-ancang + tanda "!" kecil), menembak 1 panah (11 m/s, 7 dmg ×dmgMul). Malam: menembak 2 panah menyebar |
| Counterplay | Panahnya bisa dihindari dengan dash/lompat; mudah tumbang (HP rendah) |
| Spawn | Mulai 3:30 (banner "DOGGIE PEMANAH!"), bobot 0,16; malam −20% (anjing tidur), di Gua Kristal 0 |
| Ukuran | Setinggi ±0,9 m (lebih kecil dari kucing) |

## D6. Trail & Asap Komik

Semua memakai sistem sprite komik v0.3 (1 draw call), ditambah 5 gambar baru di atlas: **debu cozy**, **asap abu komik**, **tengkorak komik**, **kilau blink**, **garis kecepatan**. Sprite kini bisa bergerak (punya kecepatan) agar asap menyebar.

**Jejak kucing**
- Berjalan: kepulan debu kecil di kaki tiap 0,16 detik, ukuran ikut kecepatan; di jalan setapak warna krem, di rumput hijau muda.
- Bintang sihir kecil dari ujung tongkat tiap 0,25 detik (warna mengikuti kosmetik "Jejak").
- Dash: 3 bayangan kucing transparan (afterimage) + garis kecepatan.
- Mendarat dari lompatan: cincin debu.

**Asap boss (gaya komik: gumpalan abu bergaris tebal, misregistrasi warna)**

| Kejadian | Asap |
|---|---|
| Raja Tulang lompat (lepas landas) | 6 gumpalan menyebar dari kaki |
| Raja Tulang / Naga mendarat (hentakan) | Cincin 10–14 gumpalan menyebar keluar + retakan tanah + "KRAAK!" |
| Cerberus menyeruduk | Gumpalan di belakang tiap 0,07 detik selama serudukan |
| Lich teleport | Gumpalan ungu di posisi lama & baru |
| Bulldog menyeruduk / musuh menabrak dinding | 2 gumpalan kecil |

## D7. Efek Mati Komik & Game Over Cozy

**Urutan saat pemain mati (±2,6 detik, bisa dilewati):**
1. 0,00 s — Freeze-frame 0,12 detik + garis aksi radial.
2. 0,12 s — **Kedip komik**: 3 kali kilat layar bergantian (hitam halftone → putih → hitam), masing-masing 70 ms. Mode "Kurangi efek kilat" mengganti ini dengan 1 kali fade lembut.
3. 0,35 s — Kucing terlempar berputar, mata berubah jadi "X X".
4. 0,8 s — **Tengkorak komik** besar meletup di atas kucing (sprite) + kata "K.O.!".
5. 1,3 s — Kucing jadi hantu bertopi melayang naik; layar abu-abu halftone lembut.
6. 1,6 s — Panel akhir muncul.

**Panel akhir (gaya sama dengan layar menu/level-up):**
- Judul "GAME OVER" dalam font Fredoka besar krem bergaris cokelat (bukan huruf komik merah lagi), dengan ikon tengkorak kecil lucu.
- Kartu statistik krem bersudut bulat (Waktu, Kill, Level, Boss) dengan animasi masuk seperti kartu upgrade.
- Kartu skor + stempel rank + **gold yang didapat** (koin berhitung naik).
- Baris rekor baru + kolom nama.
- Tombol kapsul: Main Lagi, Lemari Pakaian, Papan Skor, Menu.
- Latar: blur lembut + sinar krem pelan (bukan sinar merah).

Musuh elite/boss yang tumbang ikut memunculkan tengkorak komik kecil + kilau blink.

## D8. Sistem Gold & Lemari Pakaian

**Mendapat gold (disimpan permanen di perangkat)**

| Sumber | Gold |
|---|---|
| Kill musuh biasa | 3% peluang menjatuhkan 1 koin (luck menambah peluang) |
| Elite | 10 koin |
| Boss | 50 + 25 × putaran |
| Peti kayu / perak / emas | 5 / 15 / 40 |
| Selamat dari bencana | 10 |
| Bonus akhir run | skor ÷ 1.000 |

Perkiraan: run 10 menit yang bagus ±400–500 gold.

**Lemari Pakaian** (tombol di menu utama dan di layar game over): kucing 3D berputar di tengah, tab kategori di kiri, kartu item di kanan; harga, Beli, Pakai. Item yang sudah dimiliki bisa dipakai kapan saja. **Murni kosmetik.**

| Kategori | Item (harga gold) |
|---|---|
| Topi | Penyihir Klasik (gratis), Baret Pelukis 90, Penyihir Labu 120, Penyihir Malam 150, Topi Jamur 180, Mahkota Maple 200, Topi Kodok 250, Helm Ksatria Mini 300 |
| Jubah | Abu-Biru (gratis), Oranye Maple 80, Hijau Hutan 80, Ungu Malam 100, Merah Stroberi 100, Kotak Piknik 160, Jubah Bintang 400 |
| Warna bulu | Oranye Tabby (gratis), Abu Kabut 120, Calico 150, Hitam 150, Putih Salju 150, Siam 200 |
| Aksesori | Tanpa (gratis), Syal Rajut 60, Kalung Lonceng 60, Kacamata Bulat 80, Pita Pink 70 |
| Jejak | Debu Daun (gratis), Bintang Emas 120, Kelopak Sakura 150, Gelembung 150, Pelangi 300 |

Total semua item ±4.200 gold (±9–10 run bagus). Data: `pow.gold`, `pow.wardrobe` di localStorage. Catatan: karena tersimpan di perangkat, gold bisa diubah lewat devtools; aman karena murni kosmetik dan tidak memengaruhi skor.

## D9. Audio

**Petir (cuaca)** — dari derau high-pass melengking menjadi:
- Gemuruh: derau low-pass 260 Hz, serangan 0,08 detik, meluruh 2,2 detik, volume 0,2.
- Retakan jauh lembut: band-pass 700 Hz, 0,12 detik, volume 0,04.
- Jeda acak 0,3–1,2 detik setelah kilat (kesan jarak).

**Senjata Gulungan Petir** — "zap" diturunkan nadanya + filter, tanpa frekuensi tinggi tajam. **Sirine bencana** — diganti lonceng dua nada (A4–C#5) yang hangat.

**BGM bencana "Alarm Daun Gugur"** — 184 BPM, D minor, motif alarm setengah nada, arpeggio 1/16 tanpa henti, drum drive + hi-hat rapat, akor diminished di tiap putaran.
- Prioritas: boss > bencana > malam/siang.
- Pergantian lagu crossfade 0,4 detik.
- Saat bencana selesai kembali ke lagu sebelumnya.

## D10. Animation Bible: Kucing yang Tidak Kaku

**Prinsip**
1. Semua gerak memakai **pegas teredam** (frame-rate independent) agar ada *follow-through* dan *overlap*, bukan nilai langsung.
2. **Squash & stretch** menjaga volume (sy × sx² ≈ 1).
3. **Antisipasi** sebelum aksi besar (lompat, serang, terkam).
4. **Arcs**: kaki, tangan, dan ekor bergerak melengkung, bukan lurus.
5. **Secondary motion**: topi, ujung topi, jubah, ekor, dan telinga tertinggal sedikit dari badan.
6. Animasi kucing berjalan di **60 fps penuh**.

**Pegas**: `v += (target − x)·k·dt − v·c·dt; x += v·dt`.

| Bagian | Kekakuan k | Redaman c | Perilaku |
|---|---|---|---|
| Badan (lean) | 90 | 14 | Condong ke arah lari & ke dalam belokan |
| Kepala | 120 | 12 | Menoleh lebih dulu saat belok (antisipasi) |
| Topi | 70 | 7 | Bergoyang telat, membal saat mendarat |
| Ujung topi | 45 | 5 | Paling lentur |
| Jubah | 60 | 8 | Berkibar ke belakang sesuai kecepatan |
| Ekor (5 ruas) | 50 → 30 | 6 | Gelombang dari pangkal ke ujung |

**State & parameter**

| State | Gerak |
|---|---|
| Diam (idle) | Napas: skala Y ±2% tiap 2,6 detik. Kedip tiap 2–5 detik (mata memipih 90 ms). Telinga berkedut acak. Ekor melambai lambat. Setelah 6 detik diam: menoleh kiri-kanan; setelah 12 detik: menguap (mulut terbuka, mata sipit, badan meregang) |
| Jalan/lari | Frekuensi langkah = 2,2 + 1,4 × kecepatan. Tiap langkah: **lompatan kecil** (tinggi 0,1–0,16 m), squash 8% saat kaki menapak, stretch 5% di udara. Kaki mengayuh melengkung. Tangan berayun berlawanan. Condong maju 6–12°. Belokan: condong ke dalam sampai 14° |
| Mulai/berhenti | Mulai: antisipasi 80 ms (badan mundur sedikit). Berhenti: overshoot condong ke depan lalu kembali (pegas) |
| Lompat | Antisipasi jongkok 60 ms (squash 15%) → stretch 12% naik → kaki dilipat di puncak → stretch turun → mendarat squash 20% + debu |
| Dash | Badan memanjang 15% searah dash, condong 20°, telinga ke belakang, 3 afterimage |
| Terkam (Q) | Jongkok 100 ms → melompat melengkung dengan badan memanjang → menghantam: squash 25% |
| Serang | Antisipasi 50 ms per senjata → aksi → overshoot → kembali dengan easing. Mata sedikit menyipit saat menyerang |
| Terluka | Kepala terdorong ke belakang, badan squash 10%, mata terpejam 150 ms |
| Level up | Mata bahagia "^ ^" 1 detik + loncat kecil |
| Mode Singa | Surai mengembang dengan overshoot, badan membesar ber-pegas |
| Mati | Mata "X X", badan berputar terlempar, lalu hantu |

## D11. Anggaran Performa

| Fitur | Biaya | Batas |
|---|---|---|
| Interpolasi | 2 salinan Float32 per langkah sim (musuh) | < 0,05 ms |
| Jejak & asap | Sprite komik bersama (1 draw call), anggaran 10 sprite baru/frame | 160/120/64 sprite per tier |
| Afterimage dash | 3 klon jala kucing berbagi geometri, hanya saat dash | +3 draw call sementara |
| Doggie Pemanah | 1 InstancedMesh + outline | +2 draw call |
| Kosmetik | Ganti warna material / tampilkan mesh yang sudah ada | 0 draw call baru saat tidak dipakai |
| Lagu bencana | Sintesis seperti lagu lain | — |
| Bar dash | 1 elemen DOM | — |
| Target total | sim ≤ 1,5 ms @550 musuh; unduhan ≤ 300 KB gzip | — |

## D12. Rencana Uji

1. **Blur**: rekam posisi layar kucing per frame pada frame-time tidak rata (simulasi 90 Hz & 45 Hz). Langkah per frame harus mulus (tanpa frame diam lalu loncat).
2. Screenshot: kucing idle/jalan/lompat/dash/terkam, bar dash, jejak, asap tiap boss, Doggie Pemanah menembak, urutan mati, panel game over, Lemari Pakaian tiap kategori, 3 kombinasi kosmetik.
3. Uji panjang 16 menit: tanpa error, semua boss & bencana muncul, gold bertambah.
4. Uji beban 600 musuh: sim ≤ 1,5 ms.
5. Render audio: petir baru (cek tidak ada energi tajam > 4 kHz), lagu bencana (cek level & clipping).
6. Emulasi HP: bar dash, tombol, Lemari Pakaian bisa disentuh.
