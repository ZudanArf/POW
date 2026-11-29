# PRD Tambahan v0.9 — Bahasa Inggris Bawaan, Verifikasi v0.8, Uji Menyeluruh & Optimasi

v0.9 menjadikan **bahasa Inggris bawaan untuk semua pemain** (kucing kini bernama **Meow**), memverifikasi ulang semua poin v0.8 dengan uji otomatis, dan menjalankan uji menyeluruh (soak, kebocoran memori, semua senjata) plus satu optimasi tambahan.

## I0. Permintaan

| # | Permintaan | Solusi |
|---|---|---|
| 1 | Semua teks game dalam bahasa Inggris; "meow" bukan "meong" | Inggris jadi bawaan untuk semua browser; simpanan bahasa lama dialihkan sekali ke Inggris; layar loading, judul, deskripsi halaman, overlay F3 diterjemahkan; nama kucing "Meow" di semua bahasa |
| 2 | Cek ulang implementasi v0.8 | Diuji otomatis — lihat I1 |
| 3 | Pastikan tidak ada error/bug, optimasi lagi | Uji menyeluruh I2, optimasi I3 |

Bahasa lain (Indonesia, Spanyol, Portugis, Jepang) tetap bisa dipilih manual di Settings.

## I1. Verifikasi v0.8 (uji otomatis)

| Poin | Diukur | Hasil |
|---|---|---|
| Tombak laju serang ×1,1 | tusukan per 10 dtk | 11 (sesuai 10 ÷ 0,91) ✅ |
| Tombak jangkauan jauh | musuh di 7 m / 9,2 m | kena / tidak kena (jangkauan 7,5 m) ✅ |
| Auto-skip OFF di awal | status saat run mulai | OFF ✅ |
| Auto ON → spawn 3–4× | musuh keluar dalam 4 dtk | 4 (OFF) vs 15 (ON) ≈ 3,75× ✅ |
| Jejak komik panah & sihir | mesh jejak aktif + screenshot | 2 sistem (pemain & musuh) ✅ |
| Deteksi HP/PC | PC, HP Android, iPad | PC → desktop; HP & iPad → mobile + kontrol sentuh ✅ |

## I2. Uji Menyeluruh

| Uji | Hasil |
|---|---|
| Pindai teks di 20 layar (pemain lama berbahasa Indonesia) | 0 teks Indonesia; hanya nama opsi "Bahasa Indonesia" di daftar bahasa |
| Fast-forward 15 wave × Tombak, Busur, Tongkat | 0 error, 3 boss tiap senjata, heap 72–76 MB |
| Soak real-time 160 dtk (auto ON) | heap stabil 51→53 MB, DOM & geometri stabil, 0 error |
| Ganti grafik 5× + 3 run ulang | geometri & heap kembali normal (tidak bocor) |
| E2E emulator Vercel | 18/18 (termasuk cek bahasa bawaan Inggris) |
| Input 144 Hz, keybind, Cara Bermain, pilih kelas, sentuh | lulus |

## I3. Optimasi

- Cek "di dalam lembah" tanpa menghitung lengkungan batas bila posisi jauh dari tepi (kasus paling sering) → `isOpen` hilang dari daftar fungsi terberat.
- Simulasi 874 musuh (Tinggi): 1,67 → **1,43 ms** per langkah.
- HP diperlambat 4×, 307 musuh: simulasi 2,3 ms + kirim gambar 12,4 ms per frame.
