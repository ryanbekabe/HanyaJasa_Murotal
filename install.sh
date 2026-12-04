#!/usr/bin/env bash
# Pemasang Murotal Al-Qur'an (situs statis/PWA: Apache + SSL Let's Encrypt, tanpa PHP & database).
#   sudo bash install.sh     pasang / perbarui
# Sertifikat diambil dengan `certbot certonly --webroot` dan vhost :80/:443 ditulis sendiri
# (bukan `certbot --apache`, yang untuk *.bekabe.my.id bisa memasang sertifikat ke vhost NamaIP).
# ALIAS_LAMA: alamat lama yang dialihkan (301) ke FQDN; set kosong (ALIAS_LAMA=) bila tidak ada.
set -Eeuo pipefail
SRC=$(cd "$(dirname "$0")" && pwd)
FQDN=${FQDN:-murotal.bekabe.my.id}
ALIAS_LAMA=${ALIAS_LAMA-murotal.kotapalangkaraya.my.id}
DIR=/var/www/html/web/$FQDN
SERVER_ADMIN=${SERVER_ADMIN:-hanyajasa@gmail.com}
SITES=/etc/apache2/sites-available
[[ $EUID -eq 0 ]] || { echo "Jalankan dengan sudo." >&2; exit 1; }

muat_ulang() { apache2ctl configtest 2>&1 | grep -v AH00558 || true; systemctl reload apache2; }

echo "==> Kode → $DIR"
install -d -m 755 "$DIR"
rsync -a --delete --exclude='/public/.well-known/***' "$SRC/public/" "$DIR/public/"
chown -R root:www-data "$DIR"
find "$DIR" -type d -exec chmod 755 {} + -o -type f -exec chmod 644 {} +

echo "==> Modul Apache"
a2enmod -q headers expires rewrite ssl >/dev/null

# isi vhost situs (dipakai :80 sementara sebelum sertifikat ada, dan :443)
isi_situs() {
cat <<VH
	ServerName $FQDN
	ServerAdmin $SERVER_ADMIN
	DocumentRoot $DIR/public
	LimitRequestBody 65536
	AddType application/manifest+json .webmanifest
	<Directory $DIR/public>
		Options -Indexes
		AllowOverride None
		# hanya GET/HEAD (situs statis); metode lain → 403
		Require method GET HEAD
	</Directory>
	Header always set X-Content-Type-Options "nosniff"
	Header always set Referrer-Policy "strict-origin-when-cross-origin"
	Header always set X-Frame-Options "SAMEORIGIN"
	Header always set Permissions-Policy "camera=(), microphone=(), geolocation=()"
	Header always set Content-Security-Policy "default-src 'self'; media-src 'self' blob: https://download.quranicaudio.com; connect-src 'self' https://download.quranicaudio.com; img-src 'self' data:; style-src 'self'; script-src 'self'; frame-ancestors 'self'; base-uri 'none'; form-action 'none'"
	# halaman, manifest & sw.js selalu dicek ulang; aset bertanda ?v= boleh lama di cache
	<FilesMatch "\.(css|js|png)\$">
		ExpiresActive On
		ExpiresDefault "access plus 7 days"
	</FilesMatch>
	<FilesMatch "(\.html|\.webmanifest|^sw\.js)\$">
		ExpiresActive Off
		Header set Cache-Control "no-cache"
	</FilesMatch>
	ErrorLog \${APACHE_LOG_DIR}/error-$FQDN.log
	CustomLog \${APACHE_LOG_DIR}/access-$FQDN.log combined
VH
}

echo "==> Sertifikat & vhost $FQDN"
if [[ ! -d /etc/letsencrypt/live/$FQDN ]]; then
    { echo '<VirtualHost *:80>'; isi_situs; echo '</VirtualHost>'; } >"$SITES/$FQDN.conf"
    a2ensite -q "$FQDN.conf" >/dev/null; muat_ulang
    ok=
    for i in 1 2 3 4 5 6; do
        certbot certonly --webroot -w "$DIR/public" -d "$FQDN" --non-interactive --agree-tos -m "$SERVER_ADMIN" --keep-until-expiring && { ok=1; break; }
        echo "  certbot belum berhasil; coba lagi 15 detik lagi ($i/6)"; sleep 15
    done
    [[ -n $ok ]] || { echo "Gagal mengambil sertifikat $FQDN (situs tetap jalan di http)." >&2; exit 1; }
fi
cat >"$SITES/$FQDN.conf" <<VH
<VirtualHost *:80>
	ServerName $FQDN
	DocumentRoot $DIR/public
	<Directory $DIR/public>
		Require method GET HEAD
	</Directory>
	ErrorLog \${APACHE_LOG_DIR}/error-$FQDN.log
	CustomLog \${APACHE_LOG_DIR}/access-$FQDN.log combined
	RewriteEngine on
	RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
	RewriteRule ^ https://$FQDN%{REQUEST_URI} [END,NE,R=permanent]
</VirtualHost>
VH
{ echo '<IfModule mod_ssl.c>'; echo '<VirtualHost *:443>'; isi_situs
  cat <<VH
	Header always set Strict-Transport-Security "max-age=31536000"
	SSLCertificateFile /etc/letsencrypt/live/$FQDN/fullchain.pem
	SSLCertificateKeyFile /etc/letsencrypt/live/$FQDN/privkey.pem
	Include /etc/letsencrypt/options-ssl-apache.conf
</VirtualHost>
</IfModule>
VH
} >"$SITES/$FQDN-le-ssl.conf"
a2ensite -q "$FQDN.conf" "$FQDN-le-ssl.conf" >/dev/null
muat_ulang

if [[ -n $ALIAS_LAMA && $ALIAS_LAMA != "$FQDN" && -f $SITES/$ALIAS_LAMA.conf ]]; then
    echo "==> Alihkan $ALIAS_LAMA → $FQDN (301)"
    pengalihan="	RewriteEngine on
	RewriteCond %{REQUEST_URI} !^/\.well-known/acme-challenge/
	RewriteRule ^ https://$FQDN%{REQUEST_URI} [END,NE,R=permanent]
	ErrorLog \${APACHE_LOG_DIR}/error-$ALIAS_LAMA.log
	CustomLog \${APACHE_LOG_DIR}/access-$ALIAS_LAMA.log combined"
    printf '<VirtualHost *:80>\n\tServerName %s\n%s\n</VirtualHost>\n' "$ALIAS_LAMA" "$pengalihan" >"$SITES/$ALIAS_LAMA.conf"
    if [[ -d /etc/letsencrypt/live/$ALIAS_LAMA ]]; then
        L=/etc/letsencrypt/live/$ALIAS_LAMA
        printf '<IfModule mod_ssl.c>\n<VirtualHost *:443>\n\tServerName %s\n%s\n\tSSLCertificateFile %s/fullchain.pem\n\tSSLCertificateKeyFile %s/privkey.pem\n\tInclude /etc/letsencrypt/options-ssl-apache.conf\n</VirtualHost>\n</IfModule>\n' \
            "$ALIAS_LAMA" "$pengalihan" "$L" "$L" >"$SITES/$ALIAS_LAMA-le-ssl.conf"
    fi
    # kode lama tidak dipakai lagi
    rm -rf "/var/www/html/web/$ALIAS_LAMA"
    muat_ulang
fi
code=$(curl -s -o /dev/null -m 15 -w '%{http_code}' "https://$FQDN/" || true)
echo "==> Selesai. https://$FQDN (HTTP $code)"
