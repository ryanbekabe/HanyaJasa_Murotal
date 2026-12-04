// Uji logika pemutar dengan jsdom (tanpa browser). Pemakaian:
//   cd /tmp/uji && npm i jsdom@24 && NODE_PATH=/tmp/uji/node_modules node /path/uji/uji_pemutar.js /var/www/html/web/murotal.bekabe.my.id/public
const { JSDOM } = require('jsdom'); const fs = require('fs');
const P = process.argv[2];
const html = fs.readFileSync(P + '/index.html', 'utf8').replace(/<script[^>]*><\/script>/g, '');
let lulus = 0, gagal = 0; const cek = (n, ok) => { ok ? lulus++ : gagal++; console.log((ok ? 'LULUS ' : 'GAGAL ') + n); };
function buat(storage) {
  const dom = new JSDOM(html, { url: 'https://murotal.kotapalangkaraya.my.id/', runScripts: 'outside-only', pretendToBeVisual: true });
  const w = dom.window;
  if (storage) w.localStorage.setItem('murotal-status-v1', storage);
  const handler = {}; const ms = { metadata: null, playbackState: 'none', setActionHandler: (a, f) => handler[a] = f, setPositionState: (s) => ms.pos = s };
  Object.defineProperty(w.navigator, 'mediaSession', { value: ms });
  w.MediaMetadata = function (m) { Object.assign(this, m); };
  w.Element.prototype.scrollIntoView = () => {}; w.alert = () => {}; w.confirm = () => true;
  const A = w.HTMLMediaElement.prototype; let dur = 300, t = 0;
  Object.defineProperty(A, 'duration', { get: () => dur, configurable: true });
  Object.defineProperty(A, 'currentTime', { get: () => t, set: (v) => t = v, configurable: true });
  let paused = true; Object.defineProperty(A, 'paused', { get: () => paused, configurable: true });
  A.play = function () { paused = false; this.dispatchEvent(new w.Event('play')); return Promise.resolve(); };
  A.pause = function () { paused = true; this.dispatchEvent(new w.Event('pause')); };
  A.load = function () {};
  w.eval(fs.readFileSync(P + '/data/surah.js', 'utf8'));
  w.eval(fs.readFileSync(P + '/app.js', 'utf8'));
  return { w, d: w.document, ms, handler, setT: (v) => t = v };
}
const tunggu = (ms = 30) => new Promise((r) => setTimeout(r, ms));
(async () => {
  let { w, d, ms, handler, setT } = buat();
  await tunggu();
  const audio = d.getElementById('audio'), url = (n) => 'https://download.quranicaudio.com/quran/mishaari_raashid_al_3afaasee/' + String(n).padStart(3, '0') + '.mp3';
  Object.defineProperty(audio, 'readyState', { value: 1 });
  cek('daftar berisi 114 surat', d.querySelectorAll('.surat').length === 114);
  d.getElementById('cari').value = 'yasin'; d.getElementById('cari').dispatchEvent(new w.Event('input'));
  const tampil = [...d.querySelectorAll('.surat')].filter((l) => !l.hidden).map((l) => +l.dataset.n);
  cek('pencarian "yasin" → surat 36', tampil.length === 1 && tampil[0] === 36);
  d.getElementById('cari').value = 'al kahf'.replace(' ', '-'); d.getElementById('cari').dispatchEvent(new w.Event('input'));
  cek('pencarian "al-kahf" → surat 18', [...d.querySelectorAll('.surat')].filter((l) => !l.hidden).map((l) => +l.dataset.n).join() === '18');
  d.getElementById('cari').value = 'zzz'; d.getElementById('cari').dispatchEvent(new w.Event('input'));
  cek('pencarian kosong → pesan tampil', !d.getElementById('kosong').hidden);
  d.getElementById('cari').value = ''; d.getElementById('cari').dispatchEvent(new w.Event('input'));
  d.querySelector('.surat[data-n="36"] .isi').click(); await tunggu();
  cek('klik Yasin → src benar', audio.src === url(36));
  cek('klik Yasin → sedang diputar', !audio.paused && ms.playbackState === 'playing');
  cek('Media Session: judul layar kunci', ms.metadata && ms.metadata.title === '36. Yasin (يس)' && ms.metadata.artist === 'Mishary Rashid Alafasy');
  cek('Media Session: semua tombol terpasang', ['play','pause','previoustrack','nexttrack','seekto','seekforward','seekbackward'].every((a) => typeof handler[a] === 'function'));
  audio.dispatchEvent(new w.Event('loadedmetadata'));
  cek('Media Session: posisi diset', ms.pos && ms.pos.duration === 300);
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('mode Lanjut: selesai → surat 37 otomatis', audio.src === url(37) && !audio.paused);
  handler.nexttrack(); await tunggu(); cek('tombol Next layar kunci → 38', audio.src === url(38));
  setT(2); handler.previoustrack(); await tunggu(); cek('tombol Prev layar kunci → 37', audio.src === url(37));
  handler.pause(); cek('tombol Pause layar kunci', audio.paused && ms.playbackState === 'paused');
  setT(100); handler.seekforward({}); cek('maju 10 detik', audio.currentTime === 110);
  const pilihMode = (v) => { const r = d.querySelector(`#pilihanMode input[value="${v}"]`); r.checked = true; r.dispatchEvent(new w.Event('change', { bubbles: true })); };
  const teks = (id) => d.getElementById(id).textContent;
  d.getElementById('tombolUlang').click();
  cek('tombol mode membuka lembar Daftar Putar', !d.getElementById('lembarPutar').hidden);
  pilihMode('satu');
  cek('mode Ulang dipilih → label & info berikut', teks('tombolUlang').includes('Ulang') && teks('berikutPutar').includes('diulang'));
  setT(299); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('mode Ulang: surat sama diulang dari awal', audio.src === url(37) && audio.currentTime === 0 && !audio.paused);
  pilihMode('berhenti'); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('mode Sekali: tidak pindah surat', audio.src === url(37) && teks('berikutPutar').includes('Berhenti'));
  pilihMode('lanjut');
  cek('mode Lanjut: info "Berikutnya: 38"', teks('berikutPutar') === 'Berikutnya: 38. Sad');
  d.querySelector('#lembarPutar .tutup-lembar').click();
  cek('lembar ditutup', d.getElementById('lembarPutar').hidden);

  // ---- hitung mundur ----
  const now = Date.now; const geserJam = (ms) => { w.Date.now = () => now() + ms; Date.now = w.Date.now; };
  handler.play(); d.getElementById('tombolTimer').click();
  cek('tombol timer membuka lembar hitung mundur', !d.getElementById('lembarTimer').hidden);
  d.querySelector('.pilihan-timer [data-menit="30"]').click();
  cek('timer 30 menit: lembar tertutup, label hitung mundur', d.getElementById('lembarTimer').hidden && /⏾ (30:00|29:59)/.test(teks('tombolTimer')));
  geserJam(30 * 60000 - 5000); audio.volume = 1; audio.dispatchEvent(new w.Event('timeupdate'));
  cek('5 detik terakhir: suara mengecil, masih berputar', !audio.paused && audio.volume < 0.6 && audio.volume > 0);
  geserJam(30 * 60000 + 1000); audio.dispatchEvent(new w.Event('timeupdate'));
  cek('hitung mundur habis → berhenti, volume pulih, label kembali', audio.paused && audio.volume === 1 && teks('tombolTimer') === '⏾ Timer' && teks('statusPutar').includes('hitung mundur'));
  Date.now = now; w.Date.now = now;
  d.querySelector('.pilihan-timer [data-menit="15"]').click(); d.getElementById('tambahLima').click();
  cek('+5 menit: 15 → 20 menit', /⏾ (20:00|19:59)/.test(teks('tombolTimer')));
  d.getElementById('batalTimer').click();
  cek('batalkan timer', teks('tombolTimer') === '⏾ Timer' && d.getElementById('batalTimer').hidden);
  d.getElementById('menitSendiri').value = '25'; d.getElementById('formTimer').dispatchEvent(new w.Event('submit', { cancelable: true }));
  cek('menit sendiri 25', /⏾ (25:00|24:59)/.test(teks('tombolTimer')));
  let diperingatkan = false; w.alert = () => { diperingatkan = true; };
  d.getElementById('batalTimer').click();
  d.getElementById('menitSendiri').value = '0'; d.getElementById('formTimer').dispatchEvent(new w.Event('submit', { cancelable: true }));
  cek('menit tidak sah (0) ditolak', diperingatkan && teks('tombolTimer') === '⏾ Timer');
  d.querySelector('.pilihan-timer [data-menit="akhir"]').click();
  cek('timer "Akhir surat": info berikut', teks('berikutPutar').includes('akhir surat'));
  handler.play(); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('timer "Akhir surat": berhenti, tidak lanjut', audio.src === url(37) && teks('tombolTimer') === '⏾ Timer');

  // ---- tanda ☆ & mode bertanda ----
  for (const n of [36, 2, 18]) d.querySelector(`.surat[data-n="${n}"] .tandai`).click();
  cek('☆ menandai 3 surat (tersimpan urut)', JSON.parse(w.localStorage.getItem('murotal-status-v1')).tandai.join() === '2,18,36' && teks('daftarTandai').includes('18. Al-Kahf'));
  d.getElementById('hanyaTandai').checked = true; d.getElementById('hanyaTandai').dispatchEvent(new w.Event('change'));
  cek('saring "Hanya ☆ ditandai" → 3 surat', [...d.querySelectorAll('.surat')].filter((l) => !l.hidden).length === 3);
  d.getElementById('hanyaTandai').checked = false; d.getElementById('hanyaTandai').dispatchEvent(new w.Event('change'));
  pilihMode('tandai');
  cek('mode bertanda dari 37 → berikutnya 2 (berputar ke awal)', teks('berikutPutar') === 'Berikutnya: 2. Al-Baqarah ★');
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('selesai → lompat ke surat bertanda 2', audio.src === url(2));
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('selesai → surat bertanda 18', audio.src === url(18));
  handler.nexttrack(); await tunggu(); cek('⏭ di mode bertanda → 36', audio.src === url(36));
  setT(2); handler.previoustrack(); await tunggu(); cek('⏮ di mode bertanda → 18', audio.src === url(18));

  // ---- antrean ----
  d.getElementById('pilihAntrean').value = '112'; d.getElementById('formAntrean').dispatchEvent(new w.Event('submit', { cancelable: true }));
  d.getElementById('pilihAntrean').value = '113'; d.getElementById('formAntrean').dispatchEvent(new w.Event('submit', { cancelable: true }));
  cek('antrean: 2 surat, label +2, info berikut antrean', teks('tombolUlang').includes('+2') && teks('berikutPutar') === 'Berikutnya: 112. Al-Ikhlas (antrean)');
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('antrean diprioritaskan: 18 selesai → 112', audio.src === url(112) && teks('tombolUlang').includes('+1'));
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('antrean berikutnya → 113', audio.src === url(113) && !teks('tombolUlang').includes('+'));
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('antrean habis → kembali ke mode bertanda (2)', audio.src === url(2));
  d.getElementById('pilihAntrean').value = '50'; d.getElementById('formAntrean').dispatchEvent(new w.Event('submit', { cancelable: true }));
  d.querySelector('#daftarAntrean .hapus').click();
  cek('hapus item antrean', teks('daftarAntrean').includes('kosong'));
  d.querySelector('#daftarTandai [data-hapus="2"]').click();
  cek('hapus tanda dari Daftar Putar', d.querySelector('.surat[data-n="2"] .tandai').textContent === '☆');
  pilihMode('lanjut');
  handler.nexttrack(); await tunggu(); // 38
  setT(3); handler.nexttrack(); await tunggu();
  d.querySelector('.surat[data-n="114"] .isi').click(); await tunggu();
  audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('An-Nas selesai (mode Lanjut) → berhenti, tidak ulang ke 1', audio.src === url(114));
  setT(123); audio.dispatchEvent(new w.Event('pause'));
  const st = JSON.parse(w.localStorage.getItem('murotal-status-v1'));
  cek('posisi tersimpan (surat & detik)', st.surah === 114 && st.posisi === 123);
  // buka ulang aplikasi → lanjutkan dari posisi terakhir
  ({ w, d } = buat(JSON.stringify({ surah: 18, posisi: 95, mode: 'lanjut' }))); await tunggu();
  const a2 = d.getElementById('audio');
  w.dispatchEvent(new w.Event('pagehide'));   // ditutup sebelum metadata termuat
  cek('posisi tidak tertimpa 0 sebelum metadata termuat', JSON.parse(w.localStorage.getItem('murotal-status-v1')).posisi === 95);
  Object.defineProperty(a2, 'readyState', { value: 1 });
  a2.dispatchEvent(new w.Event('loadedmetadata'));
  cek('buka ulang: surat terakhir dimuat tanpa autoplay', a2.src === url(18) && a2.paused);
  cek('buka ulang: posisi 95 detik', a2.currentTime === 95 && d.getElementById('statusPutar').textContent.includes('1:35'));
  ({ w, d } = buat(JSON.stringify({ surah: 5, posisi: 0, mode: 'tandai', tandai: [18, 36], antrean: [7] }))); await tunggu();
  cek('buka ulang: tanda ★, mode & antrean dipulihkan', d.querySelector('.surat[data-n="36"] .tandai').textContent === '★' && d.getElementById('tombolUlang').textContent === '☆ Bertanda +1' && d.getElementById('berikutPutar').textContent.includes('7. Al-A'));
  ({ w, d } = buat(JSON.stringify({ surah: 1, mode: 'aneh', tandai: [0, 999, 'x', 5, 5, 3.5], antrean: 'x' }))); await tunggu();
  const st2 = JSON.parse(w.localStorage.getItem('murotal-status-v1'));
  cek('data tersimpan rusak dibersihkan', st2.mode === 'lanjut' && st2.tandai.join() === '5' && Array.isArray(st2.antrean) && st2.antrean.length === 0);
  console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
})();
