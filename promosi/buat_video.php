<?php
/*
 * Video promosi (Story/Reels/Status WA 1080×1920, MP4 H.264) dari promo.json yang sama dengan buat_promo.php.
 *   php8.3 -d memory_limit=1G buat_video.php <promo.json> [durasi-detik, bawaan 12]
 * Cara kerja (ringan untuk VPS kecil, tanpa browser/GPU):
 *   1. PHP GD menggambar lapisan SEKALI: latar, kepala, judul, poin, CTA, mockup HP, 2 kartu, blok QR, kaki (PNG transparan).
 *   2. FFmpeg menganimasikan lapisan (luncur + memudar dengan easing) dan menyandikan H.264.
 * Pembatas sumber daya: FFmpeg dikunci ke 1 CPU (taskset → maks. 50% dari 2 core), 1 thread per tahap, nice 19, IO idle. FFmpeg dicari di FFMPEG, /opt/ffmpeg/ffmpeg, PATH.
 * Hasil: <keluaran>/<awalan>-video-1080x1920.mp4 + 4 frame contoh (untuk diperiksa; Claude tidak bisa menonton video).
 */
declare(strict_types=1);

$konfig = $argv[1] ?? exit("penggunaan: php8.3 -d memory_limit=1G buat_video.php <promo.json> [durasi]\n");
$DURASI = max(8, min(30, (int) ($argv[2] ?? 12)));
define('PROMO_PUSTAKA', true);
require __DIR__ . '/buat_promo.php';   // memuat $K, $F, $jalur, fungsi gambar (tanpa merender gambar statis)

$FFMPEG = getenv('FFMPEG') ?: (is_executable('/opt/ffmpeg/ffmpeg') ? '/opt/ffmpeg/ffmpeg' : trim((string) shell_exec('command -v ffmpeg')));
if ($FFMPEG === '' || !is_executable($FFMPEG)) exit("FFmpeg tidak ditemukan (pasang biner statis ke /opt/ffmpeg atau atur FFMPEG=…)\n");

$keluar = $jalur($K['keluaran'] ?? '.');
@mkdir($keluar, 0755, true);
$awal = $K['awalan'] ?? 'promo';
$kerja = sys_get_temp_dir() . '/promo-video-' . getmypid();
@mkdir($kerja, 0700, true);
$W = 1080; $H = 1920;

/** Kanvas transparen (digambar 2×). */
function lapisan(int $w, int $h)
{
    $im = imagecreatetruecolor($w * SS, $h * SS);
    imagealphablending($im, false);
    imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
    imagealphablending($im, true);
    return $im;
}

/** Perkecil ke ukuran akhir dan simpan PNG (alfa dipertahankan); bisa memotong wilayah [x,y,w,h] (piksel akhir). */
function simpan_png($im, string $f, int $w, int $h, ?array $potong = null): void
{
    [$px, $py, $pw, $ph] = $potong ?? [0, 0, $w, $h];
    $out = imagecreatetruecolor($pw, $ph);
    imagealphablending($out, false);
    imagesavealpha($out, true);
    imagefill($out, 0, 0, imagecolorallocatealpha($out, 0, 0, 0, 127));
    imagecopyresampled($out, $im, 0, 0, $px * SS, $py * SS, $pw, $ph, $pw * SS, $ph * SS);
    imagepng($out, $f, 6);
}

$L = [];   // nama → [berkas, x, y]
// 1) latar (gradasi + titik) — opak
$bg = kanvas($W, $H);
simpan_png($bg, "$kerja/latar.png", $W, $H);

// 2) blok teks kiri (kepala, judul, sub+poin, CTA+url) dari isi(), lalu dipotong per bagian
$teks = lapisan($W, $H);
$yAkhir = (int) (isi($teks, $F, 80 * SS, 110 * SS, 860 * SS, 1.18) / SS);
$B = array_map(fn ($v) => (int) round($v / SS), $GLOBALS['BATAS']);
$bagian = ['kepala' => [$B['awal'] - 20, $B['judul'] - 4], 'judul' => [$B['judul'] - 4, $B['sub'] - 2], 'poin' => [$B['sub'] - 2, $B['cta'] - 6], 'cta' => [$B['cta'] - 20, $B['akhir'] + 10]];
foreach ($bagian as $n => [$y0, $y1]) {
    simpan_png($teks, "$kerja/$n.png", $W, $H, [0, $y0, $W, $y1 - $y0]);
    $L[$n] = ["$kerja/$n.png", 0, $y0];
}
// 3) mockup HP (dengan ruang untuk bayangan)
$hpW = 380; $hpH = (int) ($hpW * 2.05); $tepi = 60;
$hp = lapisan($hpW + 2 * $tepi, $hpH + 2 * $tepi + 30);
hp_gabung($hp, $F, $tepi * SS, $tepi * SS, $hpW * SS);
simpan_png($hp, "$kerja/hp.png", $hpW + 2 * $tepi, $hpH + 2 * $tepi + 30);
$L['hp'] = ["$kerja/hp.png", 620 - $tepi, $yAkhir + 10 - $tepi];
// 4) dua kartu label
foreach ([0, 1] as $i) {
    $lb = lapisan(560, 150);
    label($lb, $F, 30 * SS, 30 * SS, $K['label'][$i][0], $K['label'][$i][1], 1.0, $K['label'][$i][2] ?? '✓', $K['label'][$i][3] ?? '#16a34a');
    simpan_png($lb, "$kerja/label$i.png", 560, 150);
    $L["label$i"] = ["$kerja/label$i.png", 80 - 30, $yAkhir + 20 + $i * 110 - 30];
}
// 5) blok QR (ajakan + kode QR)
$qr = imagecreatefrompng($jalur($K['qr'] ?? 'qr.png'));
$qb = lapisan(460, 500);
tulis($qb, $K['qr_teks'][0] ?? 'Pindai untuk', 0, 0, 28, $F['b'], warna($qb, '#ffffff', 20));
tulis($qb, $K['qr_teks'][1] ?? 'coba gratis', 0, 38 * SS, 44, $F['xb'], warna($qb, SOROT));
kotak($qb, 0, 110 * SS, 340 * SS, 340 * SS, 28 * SS, warna($qb, '#ffffff'));
imagecopyresampled($qb, $qr, 20 * SS, 130 * SS, 0, 0, 300 * SS, 300 * SS, imagesx($qr), imagesy($qr));
simpan_png($qb, "$kerja/qr.png", 460, 500);
$L['qr'] = ["$kerja/qr.png", 80, $yAkhir + 260];
// 6) kaki
$kk = lapisan($W, $H);
kaki($kk, $F, $W * SS, $H * SS, 80 * SS, 1.15);
simpan_png($kk, "$kerja/kaki.png", $W, $H, [0, $H - 130, $W, 130]);
$L['kaki'] = ["$kerja/kaki.png", 0, $H - 130];

// ---------------------------------------------------------------- animasi FFmpeg
/** Ekspresi posisi dengan easing ease-out cubic dari $a ke $b mulai detik $s selama $d. */
function gerak(float $s, float $d, int $a, int $b): string
{
    $p = "min(1,max(0,(t-$s)/$d))";
    return "$a+($b-$a)*(1-pow(1-$p,3))";
}
// [lapisan, mulai, lama, geser x, geser y]
$jadwal = [
    ['kaki', 0.2, 0.6, 0, 40], ['kepala', 0.3, 0.6, -120, 0], ['judul', 0.8, 0.7, 0, 80], ['poin', 1.6, 0.7, 0, 60],
    ['hp', 2.2, 0.9, 520, 0], ['cta', 3.0, 0.6, 0, 40], ['label0', 3.6, 0.5, -160, 0], ['label1', 4.1, 0.5, -160, 0],
    ['qr', 5.0, 0.7, 0, 60],
];
// tiap PNG dibaca SEKALI (satu frame) lalu diulang di memori dengan filter loop → tanpa dekode ulang & tanpa antrean frame per input
$nFrame = $DURASI * 30;
$masuk = ['-threads 1 -i ' . escapeshellarg("$kerja/latar.png")];
$graf = ["[0:v]loop=loop=$nFrame:size=1:start=0,setpts=N/30/TB,format=yuv420p,setsar=1[v0]"];
$sebelum = 'v0';
foreach ($jadwal as $i => [$n, $s, $d, $dx, $dy]) {
    [$f, $x, $y] = $L[$n];
    $masuk[] = '-threads 1 -i ' . escapeshellarg($f);
    $k = $i + 1;
    $graf[] = "[$k:v]loop=loop=$nFrame:size=1:start=0,setpts=N/30/TB,format=rgba,fade=t=in:st=$s:d=$d:alpha=1[l$k]";
    $graf[] = "[$sebelum][l$k]overlay=x='" . gerak($s, $d, $x + $dx, $x) . "':y='" . gerak($s, $d, $y + $dy, $y) . "':eof_action=repeat:repeatlast=1[v$k]";
    $sebelum = "v$k";
}
$graf[] = "[$sebelum]fade=t=out:st=" . ($DURASI - 0.6) . ":d=0.6:color=black,format=yuv420p[keluar]";
file_put_contents("$kerja/graf.txt", implode(";\n", $graf));
$mp4 = "$keluar/$awal-video-1080x1920.mp4";
$cmd = 'taskset -c 0 nice -n 19 ionice -c3 ' . escapeshellarg($FFMPEG) . ' -hide_banner -loglevel error -y -threads 1 -filter_threads 1 -filter_complex_threads 1 '
    . implode(' ', $masuk) . ' -/filter_complex ' . escapeshellarg("$kerja/graf.txt") . ' -map "[keluar]" -r 30 -t ' . $DURASI
    . ' -c:v libx264 -x264-params threads=1:lookahead-threads=1 -preset veryfast -crf 22 -profile:v high -pix_fmt yuv420p -movflags +faststart ' . escapeshellarg($mp4) . ' 2>&1';
$t0 = microtime(true);
exec($cmd, $log, $kode);
if ($kode !== 0) { echo implode("\n", $log), "\n"; exit("FFmpeg gagal (kode $kode)\n"); }
printf("  ✓ %s (%.1f MB, %d detik, dirender %.0f detik)\n", $mp4, filesize($mp4) / 1048576, $DURASI, microtime(true) - $t0);
// frame contoh untuk diperiksa
foreach ([1.0, 3.0, 5.5, $DURASI - 1.0] as $i => $ts) {
    exec(escapeshellarg($FFMPEG) . ' -hide_banner -loglevel error -y -ss ' . $ts . ' -i ' . escapeshellarg($mp4) . ' -frames:v 1 -vf scale=540:-1 ' . escapeshellarg("$keluar/$awal-video-frame$i.jpg"));
}
echo "  frame contoh: $keluar/$awal-video-frame{0..3}.jpg\n";
array_map('unlink', glob("$kerja/*")); @rmdir($kerja);
