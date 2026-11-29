# PRD Tambahan v0.6 — Input Responsif, Keybind, Luapan Kawanan, 5 Musuh Baru

v0.6 memperbaiki tombol yang kadang tidak merespons, menambah pengaturan keybind, event **Luapan Kawanan** di wave tertentu, dan 5 jenis musuh baru yang terikat bioma. Batas ringan tetap: sim ≤ 1,5 ms @550 musuh (target), unduhan ≤ 300 KB gzip.

## F0. Pemahaman Permintaan

| # | Yang dilaporkan / diminta | Diagnosis & solusi | Bagian |
|---|---|---|---|
| 1 | Shift / Q kadang harus ditekan beberapa kali | **Bug**: simulasi berjalan tetap 60 Hz, sedangkan layar 120/144 Hz menggambar lebih sering. Tombol yang ditekan di frame tanpa langkah simulasi ikut dihapus di akhir frame, jadi hilang. Perbaikan: tombol disimpan sampai benar-benar dipakai (maks 0,35 detik) | F2 |
| 2 | E ikut mengaktifkan skill | **Bug**: E terikat diam-diam ke Terkaman (cadangan Q) di kode lama. Dihapus; semua tombol kini lewat sistem keybind | F2 |
| 3 | Opsi keybind | Panel "Kontrol" di Pengaturan: 12 aksi, 2 tombol per aksi, ganti dengan klik lalu tekan tombol, tukar otomatis bila bentrok, reset bawaan | F3 |
| 4 | Luapan swarm di beberapa wave | Event **Luapan Kawanan**: gerombolan besar musuh cepat-lemah dari satu arah dengan peringatan | F4 |
| 5 | Variasi musuh baru, dikonsepkan | 5 musuh baru dengan perilaku berbeda, sebagian khas bioma | F5 |

## F1. Matriks Crosscheck

| # | Permintaan | Solusi | Bagian | Status |
|---|---|---|---|---|
| 1 | Tombol kadang tidak merespons | Antrean tekan, dikonsumsi langkah simulasi | F2 | Selesai |
| 2 | E memicu skill | Ikatan tersembunyi dihapus | F2 | Selesai |
| 3 | Keybind | Panel Kontrol + simpan lokal | F3 | Selesai |
| 4 | Luapan swarm | Event Luapan Kawanan | F4 | Selesai |
| 5 | Musuh baru | 5 jenis | F5 | Selesai |

## F2. Perbaikan Input

- Setiap tekan disimpan dengan waktu. Saat sebuah aksi membaca tombol, tombol langsung **dikonsumsi**, jadi tidak terpicu dua kali walau satu frame menjalankan 2–3 langkah simulasi.
- Tekanan yang tidak dipakai kedaluwarsa setelah 0,35 detik (tidak "nyangkut" ke aksi lain).
- Tombol sentuh (DASH, LOMPAT, Q, R) memakai jalur yang sama.
- Uji: simulasi layar 144 Hz, 200 tekan acak → 100% terbaca tepat sekali.

## F3. Keybind

| Aksi | Bawaan | Cadangan |
|---|---|---|
| Maju / Mundur / Kiri / Kanan | W / S / A / D | ↑ / ↓ / ← / → |
| Lompat | Space | — |
| Dash | Shift kiri | Shift kanan |
| Terkaman | Q | — |
| Mode Singa | R | — |
| Toko | B | — |
| Mulai / panggil wave | N | — |
| Kunci kursor | Alt kiri | Alt kanan |
| Jeda | Esc (tetap) | P |

- Klik slot → "Tekan tombol…" → tekan tombol baru. Esc membatalkan, Backspace mengosongkan slot cadangan.
- Bila tombol sudah dipakai aksi lain, kedua aksi **bertukar** tombol dan muncul pemberitahuan.
- Esc untuk Jeda tidak bisa diubah (agar pemain tidak terkunci).
- Label tombol di HUD (kbd toko/panggil, tombol Q/R, petunjuk bawah) mengikuti keybind.
- Disimpan di `pow.binds`; tombol "Reset bawaan".

## F4. Luapan Kawanan

| Parameter | Nilai |
|---|---|
| Kapan | Wave 3, 7, 11, 19, 23, … (n mod 4 = 3) kecuali wave boss (15, 35, … dilewati); mulai wave 20 juga 25% peluang di wave biasa lain |
| Peringatan | Detik ke-8 wave: banner "LUAPAN KAWANAN!" + nama arah, panah merah di tepi layar, bunyi terompet; musik berganti ke lagu genting |
| Jeda | 2,5 detik setelah peringatan |
| Isi | 20 + 5n musuh (wave 7 = 55, wave 15 = 95), keluar dalam 3 detik dari busur 60° berjarak 26–30 m |
| Komposisi | Kelelawar Daun; mulai wave 15 + 20% Anjing Liar |
| Hadiah | Dihitung ke sisa wave; tiap musuh memberi benang seperti biasa; bonus +20 🧶 bila luapan habis |
| Batas | Tidak melebihi kapasitas musuh tier kualitas |

## F5. Musuh Baru

| Musuh | Muncul | Stat dasar | Perilaku | Khas bioma |
|---|---|---|---|---|
| **Kelelawar Daun** | Luapan Kawanan; kelompok 5 saat malam mulai wave 8 | HP 5, kecepatan 6,0, damage 3, XP 1 | Terbang (melewati rintangan), mengepak naik-turun | — |
| **Penyihir Labu** | Wave 9 | HP 30, kecepatan 3,0, damage 4, XP 3 | Menjaga jarak 9–12 m, tiap 3,2 detik melempar 3 bola api lambat (7 m/s) menyebar; tanda "!" sebelum melempar | ×3 di Padang Bunga |
| **Rubah Salju** | Wave 11 | HP 26, kecepatan 5,4, damage 6, XP 3 | Lari zig-zag; tiap 3 detik menerjang 0,3 detik (9 m/s) | ×3 di Tundra |
| **Golem Lumut** | Wave 12 | HP 260, kecepatan 1,7, damage 14, XP 10, besar | Kebal dorongan, kulit keras: pukulan < 20 damage berkurang 35%; tanah bergetar saat berjalan | ×3 di Ngarai Mesa |
| **Hantu Lentera** | Wave 14 | HP 40, kecepatan 3,6, damage 7, XP 4 | Terbang; tiap 5 detik berteleportasi 5 m di belakang pemain dengan asap + "BOO!" | ×2 malam, ×2 di Rawa |

- Satu InstancedMesh + outline per jenis (+10 draw call bila semua tampil).
- Banner perkenalan saat pertama muncul, nama di 5 bahasa.

## F6. Uji

1. Input 144 Hz: 200 tekan acak, 0 hilang, 0 ganda.
2. Keybind: ganti Dash ke F, Terkaman ke E, tukar bentrok, simpan setelah reload, reset.
3. Fast-forward 20 wave: luapan di wave 3/7/11/19, semua jenis baru muncul, tidak ada wave macet, 0 error.
4. Screenshot tiap musuh baru + luapan + panel Kontrol (desktop & HP).
5. Stress 550 musuh; ukuran bundle; uji e2e v0.5 diulang.

## F7. Hasil Uji (v0.6)

| Uji | Hasil |
|---|---|
| Input 144 Hz, 200 tekan Q | 200/200 terbaca, 0 ganda |
| Input 60 Hz / 240 Hz | 100/100 · 100/100 (240 Hz: sebagian terbaca 1 langkah sim kemudian, ≤ 17 ms) |
| E dengan keybind bawaan | 0 dari 50 memicu Terkaman |
| Ganti Terkaman → E, Dash → F | E memicu, Q tidak lagi; tersimpan setelah reload; label HUD ikut berubah |
| Bentrok (Terkaman ← R) | Mode Singa otomatis memakai Q, pemberitahuan tampil |
| Fast-forward 20 wave | Luapan di wave 3, 7, 11, 19 (35/55/75/115 musuh), semua habis (+20 🧶), musik genting aktif; 5 jenis baru muncul; tidak ada wave macet; 0 error |
| Stress 550 musuh campuran jenis baru | Sim 2,1–2,3 ms vs 1,8–2,6 ms campuran lama (headless, berfluktuasi) |
| E2E di emulator Vercel | 17/17 lulus, 0 error konsol, 0 pelanggaran CSP |
| HP (sentuh) | Joystick, kamera, LOMPAT, Q, jeda berfungsi |
| Ukuran unduhan awal | JS 232 KB gzip (+5 KB dari v0.5); total ±302 KB (sedikit di atas target 300 KB) |
