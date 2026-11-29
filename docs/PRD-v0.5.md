# PRD Tambahan v0.5 — Wave, Toko, dan Dunia yang Terus Terbuka

v0.5 mengganti alur "bertahan sepanjang waktu" menjadi **sistem wave** bergaya Survive a Million Monkeys. Jumlah musuh bertambah tiap wave, ada **auto-skip** untuk pemain yang mau cepat, dan **toko antar-wave** untuk menaikkan tier senjata. Juga ditambah skill **Spell Vamp** (hanya Epic), HP boss diturunkan secukupnya, dan peta diperluas dengan **5 bioma** yang terbuka bertahap setiap boss dikalahkan. Batas ringan tetap: sim ≤ 1,5 ms @550 musuh, unduhan ≤ 300 KB gzip.

## E0. Pemahaman Permintaan

| # | Yang diminta | Yang dipahami & dikerjakan | Keputusan |
|---|---|---|---|
| 1 | Rebalancing masih kurang; pahami konsep Survive a Million Monkeys | Run dibagi menjadi wave bernomor. Tiap wave punya kuota musuh yang harus dihabisi; kuota, HP, dan variasi musuh naik tiap wave tanpa batas | E2 |
| 2 | Wave bertambah terus; kalau mau cepat ada auto-skip | Tombol & pengaturan **Auto-skip**: wave berikut langsung dimulai begitu wave sekarang hampir habis, plus bonus benang | E3 |
| 3 | Gacha skill Spell Vamp, harus tier Epic | Skill baru di kartu level-up yang selalu bertier **EPIK**: sebagian damage menjadi HP | E6 (jawaban: kartu level-up) |
| 4 | Upgrade weapon | **Toko Benang** antar-wave: mata uang run (benang 🧶) untuk menaikkan tier senjata I→V + item pendukung | E5 (jawaban: toko antar-wave) |
| 5 | HP boss dikurangi tapi jangan parah | HP dasar boss −25%, pertumbuhan per putaran dilunakkan | E7 |
| 6 | Peta diperluas, bioma tundra, mesa, swamp, fields, dan lainnya, terbuka seiring wave | Peta 5× lebih luas. 5 bioma: Padang Bunga, Rawa, Ngarai Mesa, Tundra, Hutan Sakura; masing-masing terbuka setelah boss ke-1…5 | E8 |
| 7 | Tetap ringan | Anggaran per fitur | E10 |

## E1. Matriks Crosscheck

| # | Permintaan | Solusi | Bagian | Status |
|---|---|---|---|---|
| 1 | Sistem wave ala SAMM | Kuota & scaling per wave, boss tiap 5 wave | E2 | Selesai ✓ — diuji 31 wave, 6 boss, 0 error |
| 2 | Auto-skip wave | Toggle + tombol panggil wave, bonus benang | E3 | Selesai ✓ — 14 wave ±30% lebih cepat |
| 3 | Skill Spell Vamp tier Epic | Relik khusus kartu Epic | E6 | Selesai ✓ |
| 4 | Upgrade senjata | Toko Benang, tier I–V | E5 | Selesai ✓ |
| 5 | HP boss dikurangi | −25% dasar, putaran ×1,5 | E7 | Selesai ✓ |
| 6 | Peta luas + bioma bertahap | 5 bioma terkunci, terbuka per boss | E8 | Selesai ✓ — terbuka di wave 6/11/16/21/26 |
| 7 | Tetap ringan | Anggaran | E10 | Selesai ✓ — unduhan ±294 KB gzip |

## E2. Sistem Wave

**Alur satu wave**
1. Banner komik "WAVE 7!" + bunyi lonceng.
2. Musuh muncul bertahap selama durasi spawn wave, di sekitar pemain dan hanya di area yang sudah terbuka.
3. Wave beres saat **semua kuota sudah muncul dan semuanya kalah**. Banner "WAVE 7 BERES!" + bonus benang.
4. Jeda 10 detik (tombol "Mulai sekarang ▶" / tombol N bisa memotong). Toko bisa dibuka kapan saja.

**Rumus (n = nomor wave)**

| Parameter | Rumus | Wave 1 | Wave 5 | Wave 10 | Wave 20 | Wave 30 |
|---|---|---|---|---|---|---|
| Kuota musuh | 14 + 7n + 0,5n² | 22 | 62 | 134 | 354 | 674 |
| Durasi spawn (s) | min(50, 18 + 1,4n) | 19 | 25 | 32 | 46 | 50 |
| HP musuh × | (1 + 0,11(n−1))^1,35 | 1,0 | 1,6 | 2,5 | 4,6 | 6,9 |
| Damage musuh × | (1 + 0,08(n−1))^1,1 | 1,0 | 1,3 | 1,8 | 2,7 | 3,7 |
| Kecepatan musuh × | min(1,2; 1 + 0,01(n−1)) | 1,0 | 1,04 | 1,09 | 1,19 | 1,2 |
| Peluang elite | 2% + 0,3%·n (maks 12%) | 2,3% | 3,5% | 5% | 8% | 11% |

- Jumlah musuh hidup bersamaan tetap dibatasi tier kualitas (rendah/sedang/tinggi). Jika penuh, sisa kuota menunggu.
- **Musuh baru per wave**: Skeleton (1), Anjing Liar (2), Tengkorak Bom (3), Skeleton Pemanah (4), Bulldog Baja (6), Doggie Pemanah (7). Banner perkenalan muncul sekali saat jenis itu pertama keluar.
- **Wave boss**: tiap wave kelipatan 5 (5, 10, 15, 20, …). Urutan boss: Raja Tulang → Cerberus → Lich → Naga, lalu berulang dengan putaran +1. Kuota pengawal 40% dari rumus. Wave beres saat boss + pengawal habis.
- **Sisa sedikit**: saat semua kuota sudah muncul dan sisa ≤ 8, musuh sisa berlari +40% ke arah pemain dan muncul panah penunjuk komik di tepi layar (maks 5), agar tidak ada wave macet.
- **Pengaman**: bila wave berjalan > durasi spawn + 90 detik, wave berikut otomatis dimulai (sisa musuh tetap ada).
- **Bencana alam**: pertama di wave 6, berikutnya tiap 4–6 wave, tidak pernah di wave boss. Mulai di tengah wave.
- **Siang-malam & cuaca** tetap berjalan berdasarkan waktu nyata.
- Peti kayu, peti dungeon, dan crate tetap muncul berdasarkan waktu. Tiap 3 wave beres → 1 peti perak muncul dekat pemain.

## E3. Auto-skip & Panggil Wave

| Mode | Perilaku |
|---|---|
| Auto-skip MATI (bawaan) | Wave berikut dimulai setelah jeda 10 detik, atau saat menekan "Mulai sekarang ▶" (N) |
| Panggil lebih cepat (manual) | Setelah semua kuota wave muncul dan sisa ≤ 25%, tombol "Panggil wave ⏩" aktif. Wave berikut langsung mulai bertumpuk dengan sisa wave sekarang. Bonus **+15% benang** wave itu |
| Auto-skip HIDUP | Sama seperti panggil lebih cepat, tetapi otomatis. Jeda setelah wave beres hanya 2 detik |

- Wave boss tidak bisa dilewati: wave berikutnya menunggu boss kalah.
- Toggle ada di HUD (⏩ ON/OFF), di menu jeda, dan di Pengaturan; tersimpan di `pow.settings.autoSkip`.
- Wave yang bertumpuk tetap dihitung terpisah; HUD menampilkan wave tertinggi yang aktif + sisa musuh total.

## E4. HUD & Skor

- Kiri atas: chip **"WAVE 7"** besar + "sisa 34", waktu jadi kecil di bawahnya.
- Chip 🧶 benang (mata uang run) dan 🪙 gold (permanen).
- Kanan: tombol **Toko 🧶** (B) dan **⏩ Auto**. Di HP: tombol bulat di samping tombol aksi.
- Skor = 10 × kill + 5 × detik + 1.000 × poin boss + 50 × level + **300 × wave**. Leaderboard menampilkan kolom **Wave**.
- `leaderboard.php` diperbarui: menerima `wave`, rumus skor baru, cek kewajaran boss ≤ wave/5 + 1. **File PHP di hosting perlu diunggah ulang.**

## E5. Toko Benang (upgrade senjata antar-wave)

**Benang 🧶 (mata uang run, hilang saat run berakhir)**
- Didapat otomatis saat musuh kalah (tanpa pickup, agar ringan): sesuai XP musuh (skeleton 1, anjing 1, bom 2, pemanah 2, doggie 2, bulldog 6); elite ×5; boss 120 × putaran.
- Bonus wave beres: 10 + 3n. Dipanggil lebih cepat: +15%.
- Gold 🪙 permanen tetap berjalan seperti v0.4 (tidak bisa dipakai di toko).

**Membuka toko**: tombol B / tombol HUD kapan saja; game dijeda selama toko terbuka. Saat jeda antar-wave, tombol toko berdenyut.

**Tier senjata** (per senjata yang dimiliki, di atas level 1–8 & evolusi):

| Tier | Efek kumulatif | Harga 🧶 |
|---|---|---|
| I | Damage +12% | 40 |
| II | Damage +12%, cooldown −8% | 80 |
| III | +1 proyektil (senjata tanpa proyektil: area +15%) | 150 |
| IV | Damage +15%, cooldown −8% | 260 |
| V (MAX) | Damage +25%, kilau emas pada senjata | 420 |

Total satu senjata sampai V = 950 🧶. Perkiraan pendapatan: wave 10 kumulatif ±1.200 🧶; wave 20 ±5.000 🧶.

**Item pendukung**

| Item | Efek | Harga 🧶 |
|---|---|---|
| Susu Hangat | Pulihkan 40% HP | 30, +15 tiap beli |
| Jahitan Ekstra | +10 HP maks | 90, ×1,5 tiap beli |
| Kantong Wol | Tarik semua XP di peta | 25 |

**Tampilan**: panel cozy seperti layar level-up; satu kartu per senjata (ikon, tier ★ I–V, efek berikutnya, harga, tombol BELI), baris item pendukung di bawah, saldo 🧶 di atas, tombol "Tutup".

## E6. Skill Spell Vamp (khusus Epic)

- Relik baru **Spell Vamp** (ikon taring + hati ungu).
- Muncul **hanya di kartu bertier EPIK** (ungu). Bila kartu yang diundi bertier Epik atau Legendaris, ada peluang 35% kartu itu diganti Spell Vamp, dan kartunya selalu ditampilkan sebagai EPIK.
- Efek: setiap damage ke musuh memulihkan HP sebesar persentase damage, dengan batas per detik agar tidak membuat abadi.

| Level | Pulih dari damage | Batas pulih/detik |
|---|---|---|
| 1 | 3% | 2 HP/s |
| 2 | 5% | 3 HP/s |
| 3 (maks) | 7% | 4 HP/s |

- Efek visual: hati ungu kecil melayang dari kucing tiap ±0,5 detik saat memulihkan (dibatasi anggaran sprite).

## E7. Rebalancing HP Boss

| Boss | HP dasar v0.4 | HP dasar v0.5 |
|---|---|---|
| Raja Tulang | 6.000 | 4.500 |
| Cerberus | 9.000 | 6.750 |
| Lich Penyihir | 11.000 | 8.250 |
| Naga Tulang | 15.000 | 11.250 |

- Tidak lagi memakai pengali HP waktu musuh biasa. Diganti × (1 + 0,5 × (putaran − 1)) × (1 + 0,1 × jumlah senjata ber-tier ≥ III), agar boss tetap terasa saat build sudah kuat.
- Damage boss tetap; kecepatan & ukuran dari v0.4 tetap.

## E8. Peta Diperluas & 5 Bioma Bertahap

**Tata letak**: Lembah Daun Maple (±66 m) tetap di tengah. Peta diperluas ke ±150 m (±5× luas lama). Empat "lengan" di sisi lembah + empat sudut:

| Urutan buka | Bioma | Letak | Terbuka setelah | Ciri | Efek ringan |
|---|---|---|---|---|---|
| 1 | **Padang Bunga** (fields) | Barat | Boss ke-1 (wave 5) | Rumput hijau-kuning, ladang bunga, tumpukan jerami, pagar, kincir kecil | — |
| 2 | **Rawa Kabut** (swamp) | Selatan | Boss ke-2 (wave 10) | Tanah zaitun gelap, kolam air, teratai, pohon mati, jamur bercahaya, alang-alang | Lumpur memperlambat 20% |
| 3 | **Ngarai Mesa** (mesa) | Timur | Boss ke-3 (wave 15) | Tanah oranye-merah, pilar batu berlapis, kaktus, batu besar | — |
| 4 | **Tundra Salju** | Utara | Boss ke-4 (wave 20) | Tanah putih-biru, pinus bersalju, batu es, manusia salju | Salju turun di area ini |
| 5 | **Hutan Sakura** (lainnya) | 4 sudut | Boss ke-5 (wave 25) | Pohon sakura, lentera batu, kelopak berjatuhan | Peta lengkap melingkar |

**Penguncian**: tiap bioma yang terkunci dibatasi **pagar duri ajaib** (semak berduri + rune ungu bercahaya) di perbatasannya. Pemain & musuh tidak bisa masuk. Saat boss kalah: banner "BIOMA BARU TERBUKA: PADANG BUNGA!", pagar meletup jadi asap komik, panah penunjuk arah di HUD selama 25 detik ("Padang Bunga → 48 m"), dan **3 peti emas** menunggu di bioma baru.

**Spawn & batas**: musuh hanya muncul di area yang terbuka. Area gerak = gabungan persegi-persegi bioma yang terbuka; posisi di luar diproyeksikan ke titik terdekat.

## E9. Teks & Bahasa

Semua teks baru (wave, toko, item, tier, bioma, auto-skip, Spell Vamp) di 5 bahasa.

## E10. Anggaran Performa

| Fitur | Biaya | Batas |
|---|---|---|
| Logika wave | Beberapa penghitung per frame | < 0,02 ms |
| Benang otomatis | Tanpa pickup | 0 objek |
| Bioma | Prop digabung per bioma & per potongan (chunk) 4–6 mesh, pohon instanced | +≤ 24 draw call, hanya yang terlihat yang digambar |
| Tanah | 1 plane dengan warna vertex per bioma | 1 draw call |
| Pagar terkunci | 1 InstancedMesh | +2 draw call |
| Grid tabrakan | Grid 4 m untuk ±160 m | ±6.400 sel, memori kecil |
| Penanda musuh sisa | ≤ 5 elemen DOM | — |
| Target | sim ≤ 1,5 ms @550 musuh; unduhan ≤ 300 KB gzip | — |

## E11. Rencana Uji

1. Fast-forward 30 wave dengan god-mode: tidak ada wave macet, 6 boss muncul di wave kelipatan 5, 5 bioma terbuka berurutan, 0 error.
2. Auto-skip: wave bertumpuk, bonus benang masuk, wave boss tidak terlewati.
3. Toko: beli tier I–V, cek damage naik; item pendukung bekerja; game terjeda saat toko terbuka.
4. Spell Vamp: hanya muncul sebagai kartu EPIK; HP pulih dengan batas per detik.
5. Screenshot tiap bioma, pagar terkunci, banner terbuka, panel toko (desktop & HP), HUD wave.
6. Stress 550 musuh: sim ≤ 1,5 ms; draw call wajar.
7. Uji PHP: skor dengan wave diterima, rumus lama ditolak.
