// Uji logika pemutar dengan jsdom (tanpa browser). Pemakaian:
//   cd /tmp/uji && npm i jsdom@24 && node /path/uji/uji_pemutar.js /var/www/html/web/murotal.bekabe.my.id/public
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
  d.getElementById('tombolUlang').click();
  cek('mode berganti ke Ulang', d.getElementById('tombolUlang').textContent.includes('Ulang'));
  setT(299); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('mode Ulang: surat sama diulang dari awal', audio.src === url(37) && audio.currentTime === 0 && !audio.paused);
  d.getElementById('tombolUlang').click(); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('mode Sekali: tidak pindah surat', audio.src === url(37));
  d.getElementById('tombolUlang').click(); // kembali ke Lanjut
  handler.play(); d.getElementById('tombolTimer').click();
  cek('timer 15 menit aktif', d.getElementById('tombolTimer').textContent.includes('15'));
  const now = Date.now; w.Date.now = () => now() + 16 * 60000; Date.now = w.Date.now;
  audio.dispatchEvent(new w.Event('timeupdate'));
  cek('timer habis → berhenti (dicek lewat timeupdate)', audio.paused && d.getElementById('tombolTimer').textContent.includes('Mati'));
  Date.now = now; w.Date.now = now;
  for (let i = 0; i < 4; i++) d.getElementById('tombolTimer').click(); // → Akhir surat
  handler.play(); audio.dispatchEvent(new w.Event('ended')); await tunggu();
  cek('timer "Akhir surat": berhenti, tidak lanjut', audio.src === url(37) && d.getElementById('tombolTimer').textContent.includes('Mati'));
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
  console.log('  t=', a2.currentTime, 'status=', JSON.stringify(d.getElementById('statusPutar').textContent));
  cek('buka ulang: posisi 95 detik', a2.currentTime === 95 && d.getElementById('statusPutar').textContent.includes('1:35'));
  console.log(`\n${lulus} lulus, ${gagal} gagal`); process.exit(gagal ? 1 : 0);
})();
