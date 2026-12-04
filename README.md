# HanyaJasa Murotal

Pemutar murotal Al-Qur'an berbasis web (PWA) — **https://murotal.bekabe.my.id** (alamat lama murotal.kotapalangkaraya.my.id dialihkan 301)

- 114 surat, qari **Mishary Rashid Alafasy** (audio dari [QuranicAudio.com](https://quranicaudio.com), diputar langsung dari penyedia — VPS hanya menyajikan aplikasi statis).
- **Tetap berputar saat layar HP mati**: satu elemen `<audio>` + Media Session API (kontrol di layar kunci & notifikasi: putar/jeda, surat sebelum/berikut, geser posisi).
- Mode putar: lanjut ke surat berikutnya, ulangi surat, atau sekali.
- Timer tidur: 15/30/60 menit atau sampai akhir surat (diperiksa lewat `timeupdate`, sehingga tetap jalan saat layar mati).
- Melanjutkan dari surat & posisi terakhir.
- **Unduh surat** ke HP (Cache Storage) → bisa didengar tanpa internet; kerangka aplikasi disimpan service worker.
- Bisa dipasang ke layar utama (PWA).

## Struktur

| Berkas | Isi |
|---|---|
| `public/index.html`, `style.css`, `app.js` | antarmuka & logika pemutar |
| `public/data/surah.js` | daftar 114 surat (nama, arti, jumlah ayat, Makkiyah/Madaniyah) |
| `public/sw.js`, `manifest.webmanifest` | PWA (offline & pasang) |
| `alat/buat_ikon.php` | membuat ikon PWA dengan PHP GD |
| `install.sh` | pemasang Apache + SSL (certbot certonly --webroot + vhost sendiri; situs statis, tanpa PHP/database) |
| `uji/uji_pemutar.js` | uji logika pemutar dengan jsdom |

## Memasang / memperbarui

```bash
sudo bash install.sh            # FQDN=... untuk domain lain, ALIAS_LAMA= untuk tanpa pengalihan
```

Setelah mengubah `style.css`/`app.js`/`surah.js`, naikkan `?v=` di `index.html` **dan** `sw.js` serta `VERSI` di `sw.js`.

## Mengganti qari

Ubah `QARI` dan `SUMBER` di `public/app.js` (berkas `001.mp3`–`114.mp3`), lalu tambahkan host baru ke `media-src`/`connect-src` Content-Security-Policy di `install.sh`. Penyedia harus mengirim header CORS agar fitur unduh bekerja.

---
HanyaJasa.Com — WA 0822-5420-5110
