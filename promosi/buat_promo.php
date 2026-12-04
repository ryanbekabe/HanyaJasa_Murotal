<?php
/*
 * Gambar promosi layanan HanyaJasa dengan PHP GD (tanpa browser/Playwright):
 *   php8.3 -d memory_limit=1G buat_promo.php <promo.json>
 * Menghasilkan feed 1080×1080 (FB/IG), story 1080×1920 (IG Story / Status WA, dengan QR), og 1200×630 (pratinjau tautan)
 * ke folder "keluaran" di promo.json. Semua teks, warna, dan isi mockup HP diatur di promo.json (contoh: contoh-promo.json).
 * QR: berkas PNG di "qr" (buat dengan scripts/qr/buat_qr.go, lalu uji dengan baca_qr.go).
 * Digambar 2× lalu diperkecil (antialias). Font: Plus Jakarta Sans (OFL) di font/, simbol: DejaVu Sans.
 */
declare(strict_types=1);

const SS = 2;   // supersampling
$D = __DIR__;
$fileKonfig = $argv[1] ?? exit("penggunaan: php8.3 -d memory_limit=1G buat_promo.php <promo.json>\n");
$K = json_decode((string) file_get_contents($fileKonfig), true) ?? exit("promo.json tidak valid: " . json_last_error_msg() . "\n");
$DK = dirname(realpath($fileKonfig));   // jalur relatif di promo.json dihitung dari folder promo.json
$jalur = fn (string $p) => str_starts_with($p, '/') ? $p : "$DK/$p";
define('URL', $K['url']);
define('AKSEN', $K['warna']['aksen'] ?? '#1d5fd1');   // warna utama (tombol, ikon)
define('SOROT', $K['warna']['sorot'] ?? '#ffd23f');   // warna sorotan (lencana, baris judul terakhir)
define('AKSEN_TUA', $K['warna']['aksen_tua'] ?? AKSEN);   // teks tombol CTA
define('MUDA', $K['warna']['muda'] ?? '#d6e5ff');   // teks alamat situs & lembar ikon belakang
$F = [
    'xb' => "$D/font/PlusJakartaSans-ExtraBold.ttf",
    'b'  => "$D/font/PlusJakartaSans-Bold.ttf",
    'sb' => "$D/font/PlusJakartaSans-SemiBold.ttf",
    'm'  => "$D/font/PlusJakartaSans-Medium.ttf",
    'sym' => '/usr/share/fonts/truetype/dejavu/DejaVuSans-Bold.ttf',
];

function warna($im, string $hex, int $alpha = 0): int
{
    $h = ltrim($hex, '#');
    return imagecolorallocatealpha($im, hexdec(substr($h, 0, 2)), hexdec(substr($h, 2, 2)), hexdec(substr($h, 4, 2)), $alpha);
}

/** Latar gradasi diagonal biru + cahaya lembut (dihitung per titik, tanpa cincin) + pola titik. */
function rgb(string $hex): array { $h = ltrim($hex, '#'); return [hexdec(substr($h, 0, 2)), hexdec(substr($h, 2, 2)), hexdec(substr($h, 4, 2))]; }

function latar($im, int $w, int $h): void
{
    global $K;
    $g = $K['warna']['gradasi'] ?? ['#236fe0', AKSEN, '#15459e', '#0c2b66'];
    $stop = [[0, rgb($g[0])], [0.4, rgb($g[1])], [0.75, rgb($g[2])], [1, rgb($g[3])]];
    // cahaya: [pusat x, pusat y, jari-jari, warna, kekuatan]
    $cahaya = [[$w * .86, $h * .1, $w * .5, [255, 210, 63], .30], [$w * .06, $h * .94, $w * .6, [120, 190, 255], .35]];
    $maks = $w + $h;
    $blok = 2;
    for ($y = 0; $y < $h; $y += $blok) {
        for ($x = 0; $x < $w; $x += $blok) {
            $tt = ($x * 45 + $y * 100) / (145 * $maks) * 2.2;
            $tt = min(1, $tt);
            for ($i = 1; $i < 3 && $tt > $stop[$i][0]; $i++);
            [$a0, $c0] = $stop[$i - 1]; [$a1, $c1] = $stop[$i];
            $k = ($tt - $a0) / ($a1 - $a0);
            $r = $c0[0] + ($c1[0] - $c0[0]) * $k; $g = $c0[1] + ($c1[1] - $c0[1]) * $k; $b = $c0[2] + ($c1[2] - $c0[2]) * $k;
            foreach ($cahaya as [$cx, $cy, $rad, $c, $kuat]) {
                $d = sqrt(($x - $cx) ** 2 + ($y - $cy) ** 2) / $rad;
                if ($d < 1) {
                    $f = $kuat * (1 - $d) * (1 - $d) * (3 - 2 * (1 - $d)) ;   // jatuh halus (smoothstep)
                    $r += ($c[0] - $r) * $f; $g += ($c[1] - $g) * $f; $b += ($c[2] - $b) * $f;
                }
            }
            imagefilledrectangle($im, $x, $y, $x + $blok - 1, $y + $blok - 1, imagecolorallocate($im, (int) $r, (int) $g, (int) $b));
        }
    }
    $titik = imagecolorallocatealpha($im, 255, 255, 255, 112);
    $jarak = 34 * SS;
    for ($y = $jarak / 2; $y < $h * .55; $y += $jarak) {
        for ($x = $jarak / 2; $x < $w; $x += $jarak) imagefilledellipse($im, (int) $x, (int) $y, 3 * SS, 3 * SS, $titik);
    }
}

function kotak($im, int $x, int $y, int $w, int $h, int $r, int $c): void
{
    $r = min($r, intdiv($w, 2), intdiv($h, 2));
    imagefilledrectangle($im, $x + $r, $y, $x + $w - $r, $y + $h, $c);
    imagefilledrectangle($im, $x, $y + $r, $x + $w, $y + $h - $r, $c);
    foreach ([[$x + $r, $y + $r], [$x + $w - $r, $y + $r], [$x + $r, $y + $h - $r], [$x + $w - $r, $y + $h - $r]] as [$cx, $cy]) {
        imagefilledellipse($im, $cx, $cy, 2 * $r, 2 * $r, $c);
    }
}

/** Bayangan lembut di bawah kotak: banyak lapisan sangat tipis, makin ke luar makin pudar. */
function bayangan($im, int $x, int $y, int $w, int $h, int $r, int $tebal, int $turun): void
{
    $langkah = max(1, intdiv($tebal, 14));
    for ($i = $tebal; $i > 0; $i -= $langkah) {
        kotak($im, $x - $i, $y - $i + $turun, $w + 2 * $i, $h + 2 * $i, $r + $i, imagecolorallocatealpha($im, 4, 18, 50, 124));
    }
}

/** Tulis teks; $x,$y = pojok kiri atas kotak teks. Mengembalikan lebar. */
function tulis($im, string $teks, int $x, int $y, float $px, string $font, int $c, string $rata = 'kiri'): int
{
    $s = $px * SS * 0.75;   // px → pt
    $b = imagettfbbox($s, 0, $font, $teks);
    $lebar = $b[2] - $b[0];
    $naik = -imagettfbbox($s, 0, $font, 'Hg')[7];
    if ($rata === 'tengah') $x -= intdiv($lebar, 2);
    if ($rata === 'kanan') $x -= $lebar;
    imagettftext($im, $s, 0, $x - $b[0], $y + $naik, $c, $font, $teks);
    return $lebar;
}

function lebar(string $teks, float $px, string $font): int { $b = imagettfbbox($px * SS * 0.75, 0, $font, $teks); return $b[2] - $b[0]; }

/** Bungkus teks ke beberapa baris selebar $maks; mengembalikan tinggi total. */
function paragraf($im, string $teks, int $x, int $y, int $maks, float $px, string $font, int $c, float $jarak = 1.4): int
{
    $baris = []; $kini = '';
    foreach (explode(' ', $teks) as $k) {
        $coba = $kini === '' ? $k : "$kini $k";
        if (lebar($coba, $px, $font) > $maks && $kini !== '') { $baris[] = $kini; $kini = $k; } else { $kini = $coba; }
    }
    $baris[] = $kini;
    foreach ($baris as $i => $b) tulis($im, $b, $x, (int) ($y + $i * $px * $jarak * SS), $px, $font, $c);
    return (int) (count($baris) * $px * $jarak * SS);
}

function ikon_pdf($im, int $x, int $y, int $u): void   // u = sisi kotak ikon
{
    kotak($im, $x, $y, $u, $u, (int) ($u * .27), warna($im, '#ffffff'));
    $k = $u / 32;
    kotak($im, (int) ($x + 6 * $k), (int) ($y + 3 * $k), (int) (15 * $k), (int) (20 * $k), (int) (3 * $k), warna($im, MUDA));
    kotak($im, (int) ($x + 10 * $k), (int) ($y + 8 * $k), (int) (15 * $k), (int) (20 * $k), (int) (3 * $k), warna($im, AKSEN));
    foreach ([[13, 22], [17, 22], [21, 19]] as $i => [$y0, $x1]) {
        imagesetthickness($im, max(1, (int) (2 * $k)));
        imageline($im, (int) ($x + 13 * $k), (int) ($y + ($y0 - 1 + $i * 0) * $k + $i * 0), (int) ($x + $x1 * $k), (int) ($y + ($y0 - 1) * $k), warna($im, '#ffffff'));
    }
    imagesetthickness($im, 1);
}

/** Mockup HP berisi tampilan aplikasi (isi dari bagian "hp" di promo.json; pakai data contoh fiktif). */
function hp_gabung($im, array $F, int $x, int $y, int $w): array
{
    global $K;
    $M = $K['hp'];
    $h = (int) ($w * 2.05);
    $s = $w / (300 * SS);   // skala relatif desain 300px
    $p = fn (float $v) => (int) round($v * $s * SS);
    bayangan($im, $x, $y, $w, $h, $p(44), $p(26), $p(22));
    kotak($im, $x, $y, $w, $h, $p(44), warna($im, '#0d0f12'));
    $lx = $x + $p(12); $ly = $y + $p(12); $lw = $w - 2 * $p(12); $lh = $h - 2 * $p(12);
    kotak($im, $lx, $ly, $lw, $lh, $p(34), warna($im, '#f4f6fa'));
    // bar atas aplikasi
    kotak($im, $lx, $ly, $lw, $p(78), $p(34), warna($im, '#ffffff'));
    imagefilledrectangle($im, $lx, $ly + $p(40), $lx + $lw, $ly + $p(78), warna($im, '#ffffff'));
    imageline($im, $lx, $ly + $p(78), $lx + $lw, $ly + $p(78), warna($im, '#dde3ec'));
    kotak($im, $x + intdiv($w, 2) - $p(36), $y + $p(20), $p(72), $p(18), $p(9), warna($im, '#0d0f12'));   // poni
    ikon_pdf($im, $lx + $p(16), $ly + $p(46), $p(22));
    $wb = tulis($im, $M['merek'][0] . ' ', $lx + $p(44), $ly + $p(47), 13 * $s, $F['b'], warna($im, '#1b2430'));
    tulis($im, $M['merek'][1] ?? '', $lx + $p(44) + $wb, $ly + $p(47), 13 * $s, $F['xb'], warna($im, AKSEN));
    // panel
    $px = $lx + $p(12); $py = $ly + $p(94); $pw = $lw - 2 * $p(12);
    kotak($im, $px, $py, $pw, $lh - $p(110), $p(14), warna($im, '#ffffff'));
    $ix = $px + $p(14); $iw = $pw - 2 * $p(14);
    tulis($im, $M['judul'], $ix, $py + $p(14), 20 * $s, $F['xb'], warna($im, '#1b2430'));
    kotak($im, $ix, $py + $p(50), $iw, $p(26), $p(7), warna($im, '#f4f6fa'));
    tulis($im, $M['info'], $ix + $p(8), $py + $p(56), 9.5 * $s, $F['m'], warna($im, '#5f6b7a'));
    // zona unggah putus-putus
    $zy = $py + $p(88);
    imagesetstyle($im, array_merge(array_fill(0, $p(8), warna($im, '#b9c4d4')), array_fill(0, $p(6), IMG_COLOR_TRANSPARENT)));
    imagesetthickness($im, max(2, $p(2)));
    foreach ([[$ix, $zy, $ix + $iw, $zy], [$ix, $zy + $p(60), $ix + $iw, $zy + $p(60)], [$ix, $zy, $ix, $zy + $p(60)], [$ix + $iw, $zy, $ix + $iw, $zy + $p(60)]] as $l) imageline($im, ...array_merge($l, [IMG_COLOR_STYLED]));
    imagesetthickness($im, 1);
    tulis($im, $M['unggah'][0], $ix + intdiv($iw, 2), $zy + $p(14), 11 * $s, $F['b'], warna($im, AKSEN), 'tengah');
    tulis($im, $M['unggah'][1], $ix + intdiv($iw, 2), $zy + $p(34), 9 * $s, $F['m'], warna($im, '#5f6b7a'), 'tengah');
    // daftar berkas (urutan bisa diubah)
    $berkas = array_slice($M['baris'], 0, 3);
    $by = $zy + $p(76);
    foreach ($berkas as $i => [$nama, $uk]) {
        $yy = $by + $i * $p(44);
        kotak($im, $ix, $yy, $iw, $p(36), $p(8), warna($im, '#f4f6fa'));
        tulis($im, ($i + 1) . '.', $ix + $p(9), $yy + $p(10), 11 * $s, $F['xb'], warna($im, AKSEN));
        tulis($im, $nama, $ix + $p(28), $yy + $p(6), 10 * $s, $F['sb'], warna($im, '#1b2430'));
        tulis($im, $uk, $ix + $p(28), $yy + $p(20), 8.5 * $s, $F['m'], warna($im, '#5f6b7a'));
        foreach (['▲', '▼'] as $j => $g) {
            $bx = $ix + $iw - $p(54) + $j * $p(26);
            kotak($im, $bx, $yy + $p(7), $p(22), $p(22), $p(5), warna($im, '#ffffff'));
            tulis($im, $g, $bx + $p(11), $yy + $p(11), 8 * $s, $F['sym'], warna($im, '#5f6b7a'), 'tengah');
        }
    }
    $ty = $by + count($berkas) * $p(44) + $p(6);
    kotak($im, $ix, $ty, $iw, $p(40), $p(10), warna($im, AKSEN));
    tulis($im, $M['tombol'], $ix + intdiv($iw, 2), $ty + $p(11), 13 * $s, $F['xb'], warna($im, '#ffffff'), 'tengah');
    // kartu hasil
    $hy = $ty + $p(54);
    kotak($im, $ix, $hy, $iw, $p(96), $p(12), warna($im, '#0f7b45'));
    kotak($im, $ix + $p(2), $hy + $p(2), $iw - $p(4), $p(92), $p(11), warna($im, '#f3fbf6'));
    tulis($im, $M['hasil'], $ix + intdiv($iw, 2), $hy + $p(12), 10.5 * $s, $F['b'], warna($im, '#0f7b45'), 'tengah');
    kotak($im, $ix + $p(16), $hy + $p(38), $iw - $p(32), $p(34), $p(9), warna($im, AKSEN));
    tulis($im, $M['hasil_tombol'], $ix + intdiv($iw, 2), $hy + $p(47), 10.5 * $s, $F['b'], warna($im, '#ffffff'), 'tengah');
    return [$x, $y, $w, $h];
}

/** Kartu melayang, mis. "✓ Pisah 1-3, 5, 8-9 → ZIP". */
function label($im, array $F, int $x, int $y, string $judul, string $kecil, float $u, string $ikon = '✓', string $warnaIkon = '#16a34a'): void
{
    $px = fn (float $v) => (int) round($v * SS * $u);
    $w = max(lebar($judul, 21 * $u, $F['b']), lebar($kecil, 15 * $u, $F['sb'])) + $px(92);
    bayangan($im, $x, $y, $w, $px(76), $px(22), $px(16), $px(12));
    kotak($im, $x, $y, $w, $px(76), $px(22), warna($im, '#ffffff'));
    imagefilledellipse($im, $x + $px(38), $y + $px(38), $px(44), $px(44), warna($im, $warnaIkon));
    tulis($im, $ikon, $x + $px(38), $y + $px(25), 20 * $u, $F['sym'], warna($im, '#ffffff'), 'tengah');
    tulis($im, $judul, $x + $px(72), $y + $px(13), 21 * $u, $F['b'], warna($im, '#0b2416'));
    tulis($im, $kecil, $x + $px(72), $y + $px(44), 15 * $u, $F['sb'], warna($im, '#4b5d53'));
}

/** Blok teks utama (brand, lencana, judul, sub, poin, CTA, url). Mengembalikan y akhir. */
function isi($im, array $F, int $x, int $y, int $lebarKolom, float $u, bool $ringkas = false): int
{
    global $K;
    $px = fn (float $v) => (int) round($v * SS * $u);
    $putih = warna($im, '#ffffff');
    $kuning = warna($im, SOROT);
    $GLOBALS['BATAS'] = ['awal' => $y];
    ikon_pdf($im, $x, $y, $px(58));
    tulis($im, $K['nama'], $x + $px(74), $y + $px(14), 27 * $u, $F['xb'], $putih);
    $y += $px(58 + 34);
    $lenc = $K['lencana'];
    $lw = lebar($lenc, 18 * $u, $F['xb']) + $px(36);
    kotak($im, $x, $y, $lw, $px(40), $px(20), $kuning);
    tulis($im, $lenc, $x + $px(18), $y + $px(9), 18 * $u, $F['xb'], warna($im, '#0b2416'));
    $y += $px(40 + 22);
    $GLOBALS['BATAS']['judul'] = $y;
    $h1 = 66 * $u;
    foreach ($K['judul'] as $i => $baris) {   // baris terakhir diberi warna sorotan
        tulis($im, $baris, $x, $y, $h1, $F['xb'], $i === count($K['judul']) - 1 ? $kuning : $putih);
        $y += (int) ($h1 * 1.08 * SS);
    }
    $y += $px(14);
    $GLOBALS['BATAS']['sub'] = $y;
    if (!$ringkas) {
        $y += paragraf($im, $K['sub'], $x, $y, $lebarKolom, 23 * $u, $F['m'], warna($im, '#ffffff', 16)) + $px(20);
        foreach (array_slice($K['poin'], 0, 3) as $poin) {
            imagefilledellipse($im, $x + $px(17), $y + $px(17), $px(34), $px(34), $kuning);
            tulis($im, '✓', $x + $px(17), $y + $px(7), 17 * $u, $F['sym'], warna($im, '#0b2416'), 'tengah');
            tulis($im, $poin, $x + $px(48), $y + $px(4), 22 * $u, $F['b'], $putih);
            $y += $px(47);
        }
        $y += $px(16);
    }
    $GLOBALS['BATAS']['cta'] = $y;
    $cta = $K['cta'];
    $cw = lebar($cta, 26 * $u, $F['xb']) + $px(30 + 16 + 48 + 15);
    bayangan($im, $x, $y, $cw, $px(74), $px(37), $px(14), $px(12));
    kotak($im, $x, $y, $cw, $px(74), $px(37), $putih);
    tulis($im, $cta, $x + $px(30), $y + $px(20), 26 * $u, $F['xb'], warna($im, AKSEN_TUA));
    imagefilledellipse($im, $x + $cw - $px(39), $y + $px(37), $px(48), $px(48), warna($im, AKSEN));
    tulis($im, '→', $x + $cw - $px(39), $y + $px(22), 22 * $u, $F['sym'], $putih, 'tengah');
    $y += $px(74 + 14);
    tulis($im, URL, $x, $y, 20 * $u, $F['b'], warna($im, MUDA));
    $GLOBALS['BATAS']['akhir'] = $y + $px(30);
    return $y + $px(30);
}

function kaki($im, array $F, int $w, int $h, int $tepi, float $u): void
{
    global $K;
    $px = fn (float $v) => (int) round($v * SS * $u);
    $y = $h - $px(38) - $px(19 * 1.3);
    imageline($im, $tepi, $y - $px(18), $w - $tepi, $y - $px(18), warna($im, '#ffffff', 98));
    $wb = tulis($im, 'Powered by ', $tepi, $y, 19 * $u, $F['sb'], warna($im, '#ffffff', 26));
    tulis($im, 'HanyaJasa.Com', $tepi + $wb, $y, 19 * $u, $F['xb'], warna($im, '#ffffff'));
    tulis($im, $K['kontak'], $w - $tepi, $y, 19 * $u, $F['b'], warna($im, '#ffffff'), 'kanan');
}

function simpan($im, int $w, int $h, array $tujuan): void
{
    $out = imagecreatetruecolor($w, $h);
    imagecopyresampled($out, $im, 0, 0, 0, 0, $w, $h, $w * SS, $h * SS);
    foreach ($tujuan as $f) { imagejpeg($out, $f, 90); echo "  ✓ $f\n"; }
}

function kanvas(int $w, int $h)
{
    $im = imagecreatetruecolor($w * SS, $h * SS);
    imagealphablending($im, true);
    imageantialias($im, false);
    latar($im, $w * SS, $h * SS);
    return $im;
}

if (defined('PROMO_PUSTAKA')) return;   // dipakai buat_video.php: hanya fungsi & konfigurasi
$keluar = $jalur($K['keluaran'] ?? '.');
@mkdir($keluar, 0755, true);
$awal = $K['awalan'] ?? 'promo';
$qr = imagecreatefrompng($jalur($K['qr'] ?? 'qr.png'));
$L = $K['label'];   // dua kartu melayang: [judul, keterangan, ikon, warna]
$lbl = fn ($im, $x, $y, $i, $u) => label($im, $GLOBALS['F'], $x, $y, $L[$i][0], $L[$i][1], $u, $L[$i][2] ?? '✓', $L[$i][3] ?? '#16a34a');

// ---- feed 1080×1080
$im = kanvas(1080, 1080);
isi($im, $F, 64 * SS, 56 * SS, 470 * SS, 1.0);
hp_gabung($im, $F, 690 * SS, 150 * SS, 330 * SS);
$lbl($im, 560 * SS, 840 * SS, 0, 1.0);
kaki($im, $F, 1080 * SS, 1080 * SS, 64 * SS, 1.0);
simpan($im, 1080, 1080, ["$keluar/$awal-feed-1080x1080.jpg"]);

// ---- story 1080×1920 (dengan QR)
$im = kanvas(1080, 1920);
$y = (int) (isi($im, $F, 80 * SS, 110 * SS, 860 * SS, 1.18) / SS);   // ±990 px
// kanan: HP; kiri: dua kartu, ajakan pindai, lalu QR (tidak saling menimpa, berakhir di atas garis kaki)
hp_gabung($im, $F, 620 * SS, ($y + 10) * SS, 380 * SS);
$lbl($im, 80 * SS, ($y + 20) * SS, 0, 1.0);
$lbl($im, 80 * SS, ($y + 130) * SS, 1, 1.0);
$qy = ($y + 260) * SS;
tulis($im, $K['qr_teks'][0] ?? 'Pindai untuk', 80 * SS, $qy, 28, $F['b'], warna($im, '#ffffff', 20));
tulis($im, $K['qr_teks'][1] ?? 'coba gratis', 80 * SS, $qy + 38 * SS, 44, $F['xb'], warna($im, SOROT));
$qy += 110 * SS; $qs = 300 * SS;
kotak($im, 80 * SS, $qy, $qs + 40 * SS, $qs + 40 * SS, 28 * SS, warna($im, '#ffffff'));
imagecopyresampled($im, $qr, 100 * SS, $qy + 20 * SS, 0, 0, $qs, $qs, imagesx($qr), imagesy($qr));
kaki($im, $F, 1080 * SS, 1920 * SS, 80 * SS, 1.15);
simpan($im, 1080, 1920, ["$keluar/$awal-story-1080x1920.jpg"]);

// ---- og 1200×630 (pratinjau tautan WA/FB/Telegram & gambar di hanyajasa.com)
$im = kanvas(1200, 630);
isi($im, $F, 56 * SS, 44 * SS, 560 * SS, 0.78, true);
tulis($im, $K['og_baris'] ?? '', 56 * SS, 440 * SS, 19, $F['sb'], warna($im, '#ffffff', 22));
hp_gabung($im, $F, 800 * SS, 40 * SS, 270 * SS);
$lbl($im, 56 * SS, 488 * SS, 1, 0.85);
tulis($im, 'Powered by HanyaJasa.Com', 1200 * SS - 40 * SS, 590 * SS, 15, $F['b'], warna($im, '#ffffff', 30), 'kanan');
simpan($im, 1200, 630, ["$keluar/og-1200x630.jpg"]);
