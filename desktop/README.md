# Aplikasi desktop Ruang Kawan (macOS & Windows)

## Menjalankan saat pengembangan

Di Terminal pertama jalankan `npm run dev`. Setelah server siap di `http://localhost:2242`, di Terminal kedua jalankan `npm run desktop:open`.

## Membuat installer

Jalankan `npm install`, lalu:

- `npm run desktop:build` — macOS: `.dmg` untuk Apple Silicon (arm64) dan Intel (x64), minimal macOS 12.
- `npm run desktop:build:win` — Windows 10/11 64-bit: installer `.exe` (bisa dibuat dari Mac).

Hasil build disimpan di `~/ruang-kawan-build`, sengaja di luar folder Documents: folder yang disinkronkan iCloud menambahkan atribut berkas yang membuat tanda tangan aplikasi macOS gagal.

Aplikasi belum ditandatangani dengan sertifikat Apple/Microsoft (macOS memakai tanda tangan ad-hoc). Saat pertama dibuka di komputer lain: di macOS klik kanan aplikasi → **Open**; di Windows pilih **More info → Run anyway**.

## Cara kerja

`desktop/main.cjs` menjalankan server Next (build `standalone`, disalin oleh `scripts/desktop-after-pack.cjs`) di `http://127.0.0.1:2243` dan membuka `/ruang-kawan/`. Shell memakai `contextIsolation` dan `sandbox`; antarmuka web tidak mendapat akses Node.js atau filesystem langsung. Integrasi lokal tersedia lewat `window.ruangKawanDesktop`: pemilih berkas, membuka lokasi berkas, membuka tautan eksternal yang tervalidasi, dan notifikasi.
