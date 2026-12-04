<?php
// Membuat ikon PWA (PHP GD): latar hijau, bulan sabit emas, segitiga putar.
// Pemakaian: php alat/buat_ikon.php public/ikon
$keluar = rtrim($argv[1] ?? __DIR__ . '/../public/ikon', '/');
@mkdir($keluar, 0755, true);

function gambar_ikon(int $u, bool $maskable): GdImage {
    $s = 4; $U = $u * $s;                          // gambar 4x lalu perkecil (anti-alias)
    $im = imagecreatetruecolor($U, $U);
    imagesavealpha($im, true);
    imagefill($im, 0, 0, imagecolorallocatealpha($im, 0, 0, 0, 127));
    $hijau = imagecolorallocate($im, 0x0b, 0x3d, 0x2e);
    $hijau2 = imagecolorallocate($im, 0x14, 0x68, 0x4d);
    $emas = imagecolorallocate($im, 0xd4, 0xa8, 0x3a);
    $putih = imagecolorallocate($im, 0xff, 0xff, 0xff);
    if ($maskable) {
        imagefilledrectangle($im, 0, 0, $U, $U, $hijau);
    } else {                                        // persegi membulat
        $r = (int)($U * 0.22);
        imagefilledrectangle($im, $r, 0, $U - $r, $U, $hijau);
        imagefilledrectangle($im, 0, $r, $U, $U - $r, $hijau);
        foreach ([[$r, $r], [$U - $r, $r], [$r, $U - $r], [$U - $r, $U - $r]] as [$x, $y]) imagefilledellipse($im, $x, $y, 2 * $r, 2 * $r, $hijau);
    }
    $c = $U / 2; $k = $maskable ? 0.78 : 1.0;      // maskable: isi di zona aman
    imagefilledellipse($im, (int)$c, (int)$c, (int)($U * 0.70 * $k), (int)($U * 0.70 * $k), $hijau2);
    // bulan sabit emas
    $d = (int)($U * 0.56 * $k);
    imagefilledellipse($im, (int)$c, (int)$c, $d, $d, $emas);
    imagefilledellipse($im, (int)($c + $U * 0.10 * $k), (int)($c - $U * 0.04 * $k), (int)($d * 0.86), (int)($d * 0.86), $hijau2);
    // segitiga putar
    $t = $U * 0.15 * $k; $px = $c - $U * 0.02 * $k;
    imagefilledpolygon($im, [(int)($px - $t * 0.6), (int)($c - $t), (int)($px - $t * 0.6), (int)($c + $t), (int)($px + $t), (int)$c], $putih);
    $hasil = imagecreatetruecolor($u, $u);
    imagesavealpha($hasil, true);
    imagefill($hasil, 0, 0, imagecolorallocatealpha($hasil, 0, 0, 0, 127));
    imagecopyresampled($hasil, $im, 0, 0, 0, 0, $u, $u, $U, $U);
    return $hasil;
}
foreach ([['ikon-192.png', 192, false], ['ikon-512.png', 512, false], ['ikon-maskable-512.png', 512, true]] as [$f, $u, $m]) {
    imagepng(gambar_ikon($u, $m), "$keluar/$f", 9);
    echo "$keluar/$f\n";
}
