/* Murotal Al-Qur'an — HanyaJasa.Com
 * Pemutar memakai SATU elemen <audio> + Media Session API supaya tetap berputar
 * saat layar mati dan bisa dikendalikan dari layar kunci/notifikasi.
 * Surat yang diunduh disimpan di Cache Storage dan diputar tanpa internet.
 */
(() => {
'use strict';

const QARI = 'Mishary Rashid Alafasy';
const SUMBER = 'https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/';
const CACHE_AUDIO = 'murotal-audio-v1';
const KUNCI_SIMPAN = 'murotal-status-v1';  // tetap v1: status lama (surat, posisi, mode) ikut terbaca
const SURAH = window.DAFTAR_SURAH;

const $ = (id) => document.getElementById(id);
const audio = $('audio');
const el = {
  daftar: $('daftar'), cari: $('cari'), hanyaUnduhan: $('hanyaUnduhan'), info: $('infoPenyimpanan'),
  judul: $('judulPutar'), status: $('statusPutar'), geser: $('geser'), kini: $('waktuKini'), total: $('waktuTotal'),
  putar: $('tombolPutar'), sebelum: $('tombolSebelum'), sesudah: $('tombolSesudah'),
  mundur: $('tombolMundur'), maju: $('tombolMaju'), ulang: $('tombolUlang'), timer: $('tombolTimer'),
  hanyaTandai: $('hanyaTandai'), berikut: $('berikutPutar'), sisaTimer: $('sisaTimer'),
  tambahLima: $('tambahLima'), batalTimer: $('batalTimer'), menitSendiri: $('menitSendiri'),
  pilihAntrean: $('pilihAntrean'), daftarAntrean: $('daftarAntrean'), daftarTandai: $('daftarTandai'),
  kosongkanAntrean: $('kosongkanAntrean'),
};

const urlSurah = (n) => SUMBER + String(n).padStart(3, '0') + '.mp3';
const namaSurah = (n) => `${n}. ${SURAH[n - 1][0]}`;
const formatWaktu = (d) => {
  if (!isFinite(d) || d < 0) return '0:00';
  d = Math.floor(d);
  const j = Math.floor(d / 3600), m = Math.floor((d % 3600) / 60), s = String(d % 60).padStart(2, '0');
  return j ? `${j}:${String(m).padStart(2, '0')}:${s}` : `${m}:${s}`;
};
const formatUkuran = (b) => b >= 1e9 ? (b / 1e9).toFixed(2) + ' GB' : (b / 1e6).toFixed(1) + ' MB';

/* ---------- status tersimpan ---------- */
const MODE = {
  lanjut: '⇢ Lanjut',      // lanjut ke surat berikutnya (urut)
  tandai: '☆ Bertanda',    // hanya surat bertanda, berulang
  satu: '🔂 Ulang',         // ulangi surat ini
  berhenti: '⏹ Sekali',    // berhenti di akhir surat
};
const PELAN = 10;             // detik terakhir hitung mundur: suara mengecil perlahan

let simpan = { surah: 0, posisi: 0, mode: 'lanjut', tandai: [], antrean: [] };
try { Object.assign(simpan, JSON.parse(localStorage.getItem(KUNCI_SIMPAN) || '{}')); } catch (_) {}
const sahNomor = (n) => Number.isInteger(n) && n >= 1 && n <= 114;
if (!MODE[simpan.mode]) simpan.mode = 'lanjut';
simpan.tandai = [...new Set((Array.isArray(simpan.tandai) ? simpan.tandai : []).filter(sahNomor))].sort((a, b) => a - b);
simpan.antrean = (Array.isArray(simpan.antrean) ? simpan.antrean : []).filter(sahNomor).slice(0, 200);
let kini = 0;                 // nomor surat yang dimuat
let urlObjek = null;          // URL blob untuk surat yang diunduh
let batasTimer = 0;           // waktu (ms) hitung mundur habis; 0 = tidak aktif
let timerAkhirSurat = false;  // berhenti di akhir surat yang sedang diputar
let cobaUlang = 0;
let posisiTertunda = 0;       // posisi yang akan dituju setelah metadata termuat
const terunduh = new Set();
const sedangUnduh = new Map(); // n -> AbortController

const simpanStatus = () => {
  simpan.surah = kini;
  // sebelum metadata termuat currentTime masih 0: jangan timpa posisi yang sedang dipulihkan
  simpan.posisi = Math.floor(audio.readyState >= 1 ? audio.currentTime || 0 : posisiTertunda);
  try { localStorage.setItem(KUNCI_SIMPAN, JSON.stringify(simpan)); } catch (_) {}
};

/* ---------- daftar surat ---------- */
function buatDaftar() {
  const frag = document.createDocumentFragment();
  SURAH.forEach(([latin, arab, arti, ayat, tempat], i) => {
    const n = i + 1;
    const li = document.createElement('li');
    li.className = 'surat';
    li.dataset.n = n;
    li.dataset.cari = `${n} ${latin} ${arti}`.toLowerCase().replace(/['\-]/g, '');
    li.innerHTML =
      `<span class="nomor">${n}</span>` +
      `<div class="isi" role="button" tabindex="0"><div class="nama"></div><div class="arti"></div></div>` +
      `<span class="arab"></span>` +
      `<button class="tandai" aria-label="Tandai surat">☆</button>` +
      `<button class="unduh" title="Unduh untuk didengar tanpa internet">⬇</button>`;
    li.querySelector('.nama').textContent = latin;
    li.querySelector('.arti').textContent = `${arti} · ${ayat} ayat · ${tempat === 'M' ? 'Makkiyah' : 'Madaniyah'}`;
    li.querySelector('.arab').textContent = arab;
    frag.appendChild(li);
  });
  el.daftar.appendChild(frag);
  const kosong = document.createElement('li');
  kosong.className = 'kosong'; kosong.id = 'kosong'; kosong.hidden = true;
  kosong.textContent = 'Tidak ada surat yang cocok.';
  el.daftar.appendChild(kosong);
}

function saring() {
  const q = el.cari.value.toLowerCase().replace(/['\-]/g, '').trim();
  const hanya = el.hanyaUnduhan.checked, hanyaTandai = el.hanyaTandai.checked;
  let tampil = 0;
  el.daftar.querySelectorAll('.surat').forEach((li) => {
    const n = +li.dataset.n;
    const ok = (!q || li.dataset.cari.includes(q)) && (!hanya || terunduh.has(n)) && (!hanyaTandai || simpan.tandai.includes(n));
    li.hidden = !ok; if (ok) tampil++;
  });
  $('kosong').hidden = tampil > 0;
}

const barisSurah = (n) => el.daftar.querySelector(`.surat[data-n="${n}"]`);
function tandaiAktif() {
  el.daftar.querySelectorAll('.surat.aktif').forEach((li) => li.classList.remove('aktif'));
  const li = kini && barisSurah(kini);
  if (li) li.classList.add('aktif');
}
function perbaruiTombolUnduh(n, teks) {
  const b = barisSurah(n)?.querySelector('.unduh');
  if (!b) return;
  if (teks) { b.textContent = teks; b.classList.remove('ada'); b.title = 'Ketuk untuk membatalkan'; return; }
  const ada = terunduh.has(n);
  b.textContent = ada ? '✓' : '⬇';
  b.classList.toggle('ada', ada);
  b.title = ada ? 'Sudah diunduh — ketuk untuk menghapus' : 'Unduh untuk didengar tanpa internet';
}

/* ---------- tanda ☆ & antrean ---------- */
function perbaruiTanda(n) {
  const b = barisSurah(n)?.querySelector('.tandai');
  if (!b) return;
  const ada = simpan.tandai.includes(n);
  b.textContent = ada ? '★' : '☆';
  b.classList.toggle('ada', ada);
  b.setAttribute('aria-label', ada ? `Hapus tanda ${namaSurah(n)}` : `Tandai ${namaSurah(n)}`);
}
function aturTanda(n, ada = !simpan.tandai.includes(n)) {
  simpan.tandai = simpan.tandai.filter((x) => x !== n);
  if (ada) simpan.tandai = [...simpan.tandai, n].sort((a, b) => a - b);
  perbaruiTanda(n); simpanStatus(); perbaruiDaftarPutar(); saring();
}
function tambahAntrean(n) {
  if (!sahNomor(n) || simpan.antrean.length >= 200) return;
  simpan.antrean.push(n); simpanStatus(); perbaruiDaftarPutar();
}
function hapusAntrean(i) { simpan.antrean.splice(i, 1); simpanStatus(); perbaruiDaftarPutar(); }

/* Surat yang diputar berikutnya. otomatis = dipanggil saat surat selesai (bukan tombol ⏭).
 * Urutan: antrean → mode. Hasil {n, antrean} atau null (berhenti). */
function surahBerikutnya(otomatis) {
  if (otomatis && simpan.mode === 'satu') return kini ? { n: kini } : null;
  if (simpan.antrean.length) return { n: simpan.antrean[0], antrean: true };
  if (simpan.mode === 'tandai' && simpan.tandai.length) {
    return { n: simpan.tandai.find((x) => x > kini) || simpan.tandai[0] };
  }
  if (otomatis && simpan.mode === 'berhenti') return null;
  if (kini >= 114) return otomatis ? null : { n: 1 };
  return { n: kini + 1 };
}
function surahSebelumnya() {
  if (simpan.mode === 'tandai' && simpan.tandai.length) {
    const sblm = simpan.tandai.filter((x) => x < kini);
    return sblm.length ? sblm[sblm.length - 1] : simpan.tandai[simpan.tandai.length - 1];
  }
  return kini <= 1 ? 114 : kini - 1;
}
function putarBerikutnya(otomatis) {
  const b = surahBerikutnya(otomatis);
  if (!b) return false;
  if (b.antrean) { simpan.antrean.shift(); perbaruiDaftarPutar(); }
  if (b.n === kini && otomatis) { audio.currentTime = 0; mainkan(); return true; }
  muatSurah(b.n);
  return true;
}

function perbaruiBerikut() {
  let teks = '';
  if (kini) {
    if (timerAkhirSurat) teks = '⏾ Berhenti di akhir surat ini';
    else if (simpan.mode === 'satu') teks = '🔂 Surat ini diulang';
    else {
      const b = surahBerikutnya(true);
      if (!b) teks = simpan.mode === 'berhenti' ? '⏹ Berhenti setelah surat ini' : 'Surat terakhir';
      else teks = 'Berikutnya: ' + namaSurah(b.n) + (b.antrean ? ' (antrean)' : simpan.mode === 'tandai' ? ' ★' : '');
    }
    if (simpan.mode === 'tandai' && !simpan.tandai.length && !simpan.antrean.length) teks += ' — belum ada surat bertanda, diputar urut';
  }
  el.berikut.textContent = teks;
}

function perbaruiDaftarPutar() {
  el.ulang.textContent = MODE[simpan.mode];
  el.ulang.classList.toggle('aktif', simpan.mode !== 'lanjut' || simpan.antrean.length > 0);
  if (simpan.antrean.length) el.ulang.textContent += ` +${simpan.antrean.length}`;
  document.querySelectorAll('#pilihanMode input').forEach((r) => { r.checked = r.value === simpan.mode; });
  const isiDaftar = (ol, nomor, kosong, hapus) => {
    ol.replaceChildren();
    if (!nomor.length) {
      const li = document.createElement('li'); li.className = 'kosong-kecil'; li.textContent = kosong; ol.appendChild(li); return;
    }
    nomor.forEach((n, i) => {
      const li = document.createElement('li');
      const nm = document.createElement('button'); nm.className = 'nama-kecil'; nm.dataset.putar = n; nm.textContent = namaSurah(n);
      const x = document.createElement('button'); x.className = 'hapus'; x.dataset.hapus = hapus === 'antrean' ? i : n;
      x.setAttribute('aria-label', 'Hapus ' + namaSurah(n)); x.textContent = '✕';
      li.append(nm, x); ol.appendChild(li);
    });
  };
  isiDaftar(el.daftarAntrean, simpan.antrean, 'Antrean kosong.', 'antrean');
  isiDaftar(el.daftarTandai, simpan.tandai, 'Belum ada. Ketuk ☆ di daftar surat untuk menandai.', 'tandai');
  el.kosongkanAntrean.hidden = !simpan.antrean.length;
  el.daftar.querySelectorAll('.surat.antre').forEach((li) => li.classList.remove('antre'));
  simpan.antrean.forEach((n) => barisSurah(n)?.classList.add('antre'));
  perbaruiBerikut();
}

/* ---------- unduhan (Cache Storage) ---------- */
async function muatDaftarUnduhan() {
  if (!('caches' in window)) return;
  const cache = await caches.open(CACHE_AUDIO);
  for (const req of await cache.keys()) {
    const m = req.url.match(/\/(\d{3})\.mp3$/);
    if (m) terunduh.add(+m[1]);
  }
  for (let n = 1; n <= 114; n++) perbaruiTombolUnduh(n);
  tampilkanPenyimpanan();
}

async function tampilkanPenyimpanan() {
  if (!navigator.storage?.estimate) return;
  const { usage = 0, quota = 0 } = await navigator.storage.estimate();
  el.info.textContent = terunduh.size
    ? `${terunduh.size} surat diunduh · terpakai ${formatUkuran(usage)} dari ${formatUkuran(quota)}`
    : '';
}

async function unduh(n) {
  if (!('caches' in window)) { alert('Peramban ini tidak mendukung unduhan offline.'); return; }
  if (sedangUnduh.has(n)) { sedangUnduh.get(n).abort(); return; }
  if (terunduh.has(n)) {
    if (!confirm(`Hapus unduhan ${namaSurah(n)} dari HP?`)) return;
    await (await caches.open(CACHE_AUDIO)).delete(urlSurah(n));
    terunduh.delete(n); perbaruiTombolUnduh(n); tampilkanPenyimpanan(); saring();
    return;
  }
  if (navigator.storage?.persist) navigator.storage.persist().catch(() => {});
  const ctrl = new AbortController();
  sedangUnduh.set(n, ctrl);
  perbaruiTombolUnduh(n, '0%');
  try {
    const res = await fetch(urlSurah(n), { mode: 'cors', signal: ctrl.signal });
    if (!res.ok || !res.body) throw new Error('HTTP ' + res.status);
    const total = +res.headers.get('Content-Length') || 0;
    let diterima = 0;
    // hitung kemajuan sambil mengalirkan langsung ke cache (tidak ditampung di RAM)
    const penghitung = new TransformStream({
      transform(potongan, c) {
        diterima += potongan.byteLength;
        if (total) perbaruiTombolUnduh(n, Math.floor(diterima * 100 / total) + '%');
        c.enqueue(potongan);
      },
    });
    const kepala = { 'Content-Type': 'audio/mpeg' };
    if (total) kepala['Content-Length'] = String(total);
    const cache = await caches.open(CACHE_AUDIO);
    await cache.put(urlSurah(n), new Response(res.body.pipeThrough(penghitung), { headers: kepala }));
    if (total && diterima < total) { await cache.delete(urlSurah(n)); throw new Error('unduhan terpotong'); }
    terunduh.add(n);
  } catch (e) {
    if (e.name !== 'AbortError') {
      const penuh = e.name === 'QuotaExceededError';
      alert(penuh ? 'Ruang penyimpanan HP penuh. Hapus beberapa unduhan lalu coba lagi.'
                  : `Gagal mengunduh ${namaSurah(n)}. Periksa koneksi internet lalu coba lagi.`);
    }
    caches.open(CACHE_AUDIO).then((c) => c.delete(urlSurah(n))).catch(() => {});
  } finally {
    sedangUnduh.delete(n);
    perbaruiTombolUnduh(n); tampilkanPenyimpanan();
  }
}

/* ---------- pemutar ---------- */
async function sumberAudio(n) {
  if (terunduh.has(n) && 'caches' in window) {
    try {
      const r = await caches.match(urlSurah(n));
      if (r) return { url: URL.createObjectURL(await r.blob()), lokal: true };
    } catch (_) {}
  }
  return { url: urlSurah(n), lokal: false };
}

async function muatSurah(n, putar = true, posisi = 0) {
  if (n < 1 || n > 114) return;
  kini = n; cobaUlang = 0;
  const { url, lokal } = await sumberAudio(n);
  if (kini !== n) { if (lokal) URL.revokeObjectURL(url); return; } // sudah pindah surat lagi
  if (urlObjek) URL.revokeObjectURL(urlObjek);
  urlObjek = lokal ? url : null;
  posisiTertunda = posisi > 0 ? posisi : 0;
  audio.src = url;
  if (posisi > 0) audio.addEventListener('loadedmetadata', () => { audio.currentTime = Math.min(posisi, audio.duration - 1 || posisi); }, { once: true });
  el.judul.textContent = namaSurah(n) + ' — ' + SURAH[n - 1][2];
  el.status.textContent = lokal ? 'offline' : '';
  el.geser.value = 0; el.kini.textContent = '0:00'; el.total.textContent = '0:00';
  timerAkhirSurat = false;     // "akhir surat" berlaku untuk surat yang sedang diputar saja
  tandaiAktif(); aturMetadata(n); simpanStatus(); perbaruiTimer(); perbaruiBerikut();
  if (putar) mainkan();
}

function mainkan() {
  if (!kini) { muatSurah(1); return; }
  const p = audio.play();
  if (p) p.catch((e) => { if (e.name !== 'AbortError') el.status.textContent = 'ketuk ▶ untuk memutar'; });
}
const jeda = () => audio.pause();
const berikut = () => { if (!kini) { muatSurah(1); return; } putarBerikutnya(false); };
const sebelum = () => (audio.currentTime > 5 || !kini ? (audio.currentTime = 0) : muatSurah(surahSebelumnya()));
const geserWaktu = (d) => { if (isFinite(audio.duration)) audio.currentTime = Math.max(0, Math.min(audio.duration - 0.5, audio.currentTime + d)); };

/* ---------- Media Session (layar kunci & notifikasi) ---------- */
function aturMetadata(n) {
  if (!('mediaSession' in navigator)) return;
  const [latin, arab, arti] = SURAH[n - 1];
  navigator.mediaSession.metadata = new MediaMetadata({
    title: `${n}. ${latin} (${arab})`,
    artist: QARI,
    album: `Murotal Al-Qur'an — ${arti}`,
    artwork: [
      { src: '/ikon/ikon-192.png', sizes: '192x192', type: 'image/png' },
      { src: '/ikon/ikon-512.png', sizes: '512x512', type: 'image/png' },
    ],
  });
}
function aturPosisi() {
  if (!('mediaSession' in navigator) || !navigator.mediaSession.setPositionState) return;
  if (!isFinite(audio.duration) || audio.duration <= 0) return;
  try {
    navigator.mediaSession.setPositionState({
      duration: audio.duration, playbackRate: audio.playbackRate || 1,
      position: Math.min(audio.currentTime, audio.duration),
    });
  } catch (_) {}
}
if ('mediaSession' in navigator) {
  const ms = navigator.mediaSession;
  const pasang = (aksi, fn) => { try { ms.setActionHandler(aksi, fn); } catch (_) {} };
  pasang('play', mainkan);
  pasang('pause', jeda);
  pasang('stop', jeda);
  pasang('previoustrack', sebelum);
  pasang('nexttrack', berikut);
  pasang('seekbackward', (d) => geserWaktu(-(d.seekOffset || 10)));
  pasang('seekforward', (d) => geserWaktu(d.seekOffset || 10));
  pasang('seekto', (d) => { if (d.fastSeek && audio.fastSeek) audio.fastSeek(d.seekTime); else audio.currentTime = d.seekTime; aturPosisi(); });
}

/* ---------- hitung mundur (timer tidur) ---------- */
function mulaiTimer(menit) {
  if (menit === 'akhir') { batasTimer = 0; timerAkhirSurat = true; }
  else {
    menit = Math.round(+menit);
    if (!(menit >= 1 && menit <= 600)) { alert('Isi jumlah menit antara 1 dan 600.'); return; }
    batasTimer = Date.now() + menit * 60000; timerAkhirSurat = false;
  }
  audio.volume = 1;
  perbaruiTimer(); perbaruiBerikut();
}
function batalkanTimer() {
  batasTimer = 0; timerAkhirSurat = false; audio.volume = 1;
  perbaruiTimer(); perbaruiBerikut();
}
const sisaDetik = () => Math.max(0, Math.ceil((batasTimer - Date.now()) / 1000));
// Dipanggil tiap detik (setInterval) dan dari timeupdate — timeupdate tetap berjalan saat layar mati.
function periksaTimer() {
  if (!batasTimer) return;
  const sisa = (batasTimer - Date.now()) / 1000;
  if (sisa <= 0) {
    jeda(); batasTimer = 0; audio.volume = 1;
    el.status.textContent = '⏾ berhenti (hitung mundur selesai)';
    perbaruiTimer(); perbaruiBerikut(); return;
  }
  if (!audio.paused) audio.volume = sisa < PELAN ? Math.max(0.05, sisa / PELAN) : 1;
  perbaruiTimer();
}
function perbaruiTimer() {
  const aktif = batasTimer > 0 || timerAkhirSurat;
  el.timer.classList.toggle('aktif', aktif);
  el.timer.textContent = batasTimer ? '⏾ ' + formatWaktu(sisaDetik()) : timerAkhirSurat ? '⏾ Akhir surat' : '⏾ Timer';
  el.sisaTimer.hidden = !aktif;
  el.sisaTimer.textContent = batasTimer ? formatWaktu(sisaDetik()) : timerAkhirSurat ? 'Akhir surat ini' : '';
  el.tambahLima.hidden = !batasTimer;
  el.batalTimer.hidden = !aktif;
}
setInterval(periksaTimer, 1000);

/* ---------- peristiwa audio ---------- */
let simpanTerakhir = 0;
audio.addEventListener('timeupdate', () => {
  if (!el.geser.matches(':active')) el.geser.value = Math.floor(audio.currentTime);
  el.kini.textContent = formatWaktu(audio.currentTime);
  periksaTimer();
  const t = Date.now();
  if (t - simpanTerakhir > 5000) { simpanTerakhir = t; simpanStatus(); }
});
audio.addEventListener('loadedmetadata', () => {
  el.geser.max = Math.floor(audio.duration) || 0;
  el.total.textContent = formatWaktu(audio.duration);
  aturPosisi();
});
audio.addEventListener('play', () => {
  el.putar.textContent = '⏸'; el.putar.setAttribute('aria-label', 'Jeda');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'playing';
});
audio.addEventListener('playing', () => { if (el.status.textContent === 'memuat…' || el.status.textContent.startsWith('gagal')) el.status.textContent = urlObjek ? 'offline' : ''; aturPosisi(); });
audio.addEventListener('waiting', () => { el.status.textContent = 'memuat…'; });
audio.addEventListener('pause', () => {
  el.putar.textContent = '▶'; el.putar.setAttribute('aria-label', 'Putar');
  if ('mediaSession' in navigator) navigator.mediaSession.playbackState = 'paused';
  simpanStatus();
});
audio.addEventListener('ratechange', aturPosisi);
audio.addEventListener('ended', () => {
  simpan.posisi = 0;
  if (timerAkhirSurat) {
    timerAkhirSurat = false; el.status.textContent = '⏾ berhenti di akhir surat';
    perbaruiTimer(); perbaruiBerikut(); simpanStatus(); return;
  }
  if (!putarBerikutnya(true)) simpanStatus();
});
audio.addEventListener('error', () => {
  if (!kini || !audio.src) return;
  const posisi = audio.currentTime || simpan.posisi || 0;
  if (cobaUlang < 3) {
    cobaUlang++;
    el.status.textContent = `gagal memuat, mencoba lagi (${cobaUlang}/3)…`;
    setTimeout(() => {
      const n = kini, c = cobaUlang;
      muatSurah(n, true, posisi).then(() => { cobaUlang = c; });
    }, 3000 * cobaUlang);
  } else {
    el.status.textContent = 'gagal memuat — periksa internet';
  }
});

/* ---------- kontrol antarmuka ---------- */
el.putar.addEventListener('click', () => (audio.paused ? mainkan() : jeda()));
el.sesudah.addEventListener('click', berikut);
el.sebelum.addEventListener('click', sebelum);
el.mundur.addEventListener('click', () => geserWaktu(-10));
el.maju.addEventListener('click', () => geserWaktu(10));
el.geser.addEventListener('input', () => { el.kini.textContent = formatWaktu(+el.geser.value); });
el.geser.addEventListener('change', () => { audio.currentTime = +el.geser.value; aturPosisi(); });
const bukaLembar = (id) => { $(id).hidden = false; };
document.querySelectorAll('.lembar').forEach((l) => l.addEventListener('click', (e) => {
  if (e.target === l || e.target.closest('.tutup-lembar')) l.hidden = true;
}));
el.ulang.addEventListener('click', () => { perbaruiDaftarPutar(); bukaLembar('lembarPutar'); });
el.timer.addEventListener('click', () => { perbaruiTimer(); bukaLembar('lembarTimer'); });
document.querySelectorAll('.pilihan-timer button').forEach((b) => b.addEventListener('click', () => {
  mulaiTimer(b.dataset.menit); $('lembarTimer').hidden = true;
}));
$('formTimer').addEventListener('submit', (e) => {
  e.preventDefault();
  if (!el.menitSendiri.value) { el.menitSendiri.focus(); return; }
  mulaiTimer(el.menitSendiri.value); el.menitSendiri.value = '';
  if (batasTimer) $('lembarTimer').hidden = true;
});
el.tambahLima.addEventListener('click', () => { if (batasTimer) { batasTimer += 5 * 60000; audio.volume = 1; perbaruiTimer(); } });
el.batalTimer.addEventListener('click', batalkanTimer);
$('pilihanMode').addEventListener('change', (e) => {
  if (e.target.name !== 'mode' || !MODE[e.target.value]) return;
  simpan.mode = e.target.value; simpanStatus(); perbaruiDaftarPutar();
});
$('formAntrean').addEventListener('submit', (e) => { e.preventDefault(); tambahAntrean(+el.pilihAntrean.value); });
el.kosongkanAntrean.addEventListener('click', () => { simpan.antrean = []; simpanStatus(); perbaruiDaftarPutar(); });
el.daftarAntrean.addEventListener('click', (e) => {
  const x = e.target.closest('[data-hapus]'); if (x) { hapusAntrean(+x.dataset.hapus); return; }
  const p = e.target.closest('[data-putar]');
  if (p) { simpan.antrean.splice([...el.daftarAntrean.children].indexOf(p.parentElement), 1); muatSurah(+p.dataset.putar); perbaruiDaftarPutar(); }
});
el.daftarTandai.addEventListener('click', (e) => {
  const x = e.target.closest('[data-hapus]'); if (x) { aturTanda(+x.dataset.hapus, false); return; }
  const p = e.target.closest('[data-putar]'); if (p) muatSurah(+p.dataset.putar);
});
el.cari.addEventListener('input', saring);
el.hanyaUnduhan.addEventListener('change', saring);
el.hanyaTandai.addEventListener('change', saring);
el.daftar.addEventListener('click', (e) => {
  const li = e.target.closest('.surat'); if (!li) return;
  const n = +li.dataset.n;
  if (e.target.closest('.unduh')) { unduh(n); return; }
  if (e.target.closest('.tandai')) { aturTanda(n); return; }
  if (n === kini && audio.src) { audio.paused ? mainkan() : jeda(); } else muatSurah(n);
});
el.daftar.addEventListener('keydown', (e) => {
  if ((e.key === 'Enter' || e.key === ' ') && e.target.classList.contains('isi')) { e.preventDefault(); e.target.click(); }
});
$('tombolBantuan').addEventListener('click', () => { $('bantuan').hidden = false; });
$('tutupBantuan').addEventListener('click', () => { $('bantuan').hidden = true; });
$('bantuan').addEventListener('click', (e) => { if (e.target.id === 'bantuan') e.target.hidden = true; });
document.addEventListener('visibilitychange', () => { if (document.hidden) simpanStatus(); });
window.addEventListener('pagehide', simpanStatus);

/* ---------- pasang sebagai aplikasi (PWA) ---------- */
let promptPasang = null;
window.addEventListener('beforeinstallprompt', (e) => { e.preventDefault(); promptPasang = e; $('tombolPasang').hidden = false; });
$('tombolPasang').addEventListener('click', async () => {
  if (!promptPasang) return;
  promptPasang.prompt(); await promptPasang.userChoice.catch(() => {});
  promptPasang = null; $('tombolPasang').hidden = true;
});
window.addEventListener('appinstalled', () => { $('tombolPasang').hidden = true; });
if ('serviceWorker' in navigator) navigator.serviceWorker.register('/sw.js').catch(() => {});

/* ---------- mulai ---------- */
buatDaftar();
el.pilihAntrean.append(...SURAH.map((_, i) => new Option(namaSurah(i + 1), i + 1)));
for (let n = 1; n <= 114; n++) perbaruiTanda(n);
perbaruiDaftarPutar(); perbaruiTimer();
muatDaftarUnduhan().catch(() => {}).finally(async () => {
  if (simpan.surah >= 1 && simpan.surah <= 114) {
    await muatSurah(simpan.surah, false, simpan.posisi);
    if (simpan.posisi) el.status.textContent = 'lanjutkan dari ' + formatWaktu(simpan.posisi);
    barisSurah(simpan.surah)?.scrollIntoView({ block: 'center' });
  }
});
})();
