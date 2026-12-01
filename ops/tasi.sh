#!/usr/bin/env bash
# Yedeği (ops/yedek.sh çıktısı) yeni bir sunucuya kurar: veritabanı + dosyalar + dosya adresleri.
# Bilgisayardaki WatchIt'i yayın sunucusuna taşımak için. Sunucudaki WatchIt verisinin YERİNE geçer.
#
# Kullanım (sunucuda, repo kökünde; yayın paketi en az bir kez kurulmuş olmalı):
#   ops/tasi.sh yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump yedekler/dosyalar
#
#   ENV_DOSYASI   ayar dosyası (varsayılan .env.prod; yalnız FILE_HOST okunur)
#   ESKI_ADRES    yedekteki dosya adreslerinin başı (varsayılan http://localhost:9000)
#   PROJE         compose proje adı (varsayılan: klasörün adı)
set -euo pipefail

KOK="$(cd "$(dirname "$0")/.." && pwd)"
DOKUM="${1:?kullanım: ops/tasi.sh <dokum> <dosyalar klasörü>}"
DOSYALAR="$(cd "${2:?kullanım: ops/tasi.sh <dokum> <dosyalar klasörü>}" && pwd)"
ENV_DOSYASI="${ENV_DOSYASI:-$KOK/.env.prod}"
ESKI_ADRES="${ESKI_ADRES:-http://localhost:9000}"
PROJE="${PROJE:-$(basename "$KOK" | tr '[:upper:]' '[:lower:]')}"
KOVA=watchit-images

[ -f "$DOKUM" ] || { echo "HATA: döküm bulunamadı: $DOKUM" >&2; exit 1; }
[ -d "$DOSYALAR/$KOVA" ] || { echo "HATA: $DOSYALAR içinde $KOVA klasörü yok" >&2; exit 1; }
FILE_HOST="$(sed -n 's/^FILE_HOST=//p' "$ENV_DOSYASI" | tail -n1)"
[ -n "$FILE_HOST" ] || { echo "HATA: $ENV_DOSYASI içinde FILE_HOST yok" >&2; exit 1; }
YENI_ADRES="https://$FILE_HOST"

dc() { docker compose -p "$PROJE" -f "$KOK/compose.prod.yaml" ${EK_COMPOSE:+-f "$EK_COMPOSE"} --env-file "$ENV_DOSYASI" "$@"; }

if [ "${ONAY:-}" != "evet" ]; then
  read -r -p "'$PROJE' projesindeki WatchIt verisi SİLİNİP yedek kurulacak. Devam için 'evet' yaz: " cevap
  [ "$cevap" = "evet" ] || { echo "Vazgeçildi."; exit 1; }
fi

echo "1/4 Uygulama durduruluyor"
dc stop caddy frontend backend media >/dev/null
dc up -d --wait db >/dev/null

echo "2/4 Veritabanı kuruluyor"
dc exec -T db psql -q -U postgres -v ON_ERROR_STOP=1 -c "DROP DATABASE IF EXISTS watchit WITH (FORCE)" -c "CREATE DATABASE watchit"
dc exec -T db pg_restore -U postgres -d watchit --no-owner --exit-on-error < "$DOKUM"
# Dosya adresleri yeni sunucuya çevrilir. Tek transaction: yarıda kalırsa hiçbiri değişmez.
# Demo hesapların şifresi repoda yazıyor: yayında kimse giremesin diye geçersiz kılınır (BCrypt'e uymayan değer).
# Kısa ömürlü kayıtlar (doğrulama kodları, hata kayıtları, yükleme defteri) taşınmaz.
dc exec -T db psql -q -U postgres -d watchit -v ON_ERROR_STOP=1 -v eski="$ESKI_ADRES/" -v yeni="$YENI_ADRES/" <<'SQL'
BEGIN;
UPDATE videos SET video_url      = replace(video_url, :'eski', :'yeni'),
                  thumbnail_url  = replace(thumbnail_url, :'eski', :'yeni'),
                  hls_url        = replace(hls_url, :'eski', :'yeni'),
                  hls_source_url = replace(hls_source_url, :'eski', :'yeni');
UPDATE channels SET profile_picture_url = replace(profile_picture_url, :'eski', :'yeni'),
                    banner_image_url    = replace(banner_image_url, :'eski', :'yeni');
UPDATE video_chapters SET thumbnail_url = replace(thumbnail_url, :'eski', :'yeni');
UPDATE users SET password = '!kapali' WHERE email LIKE '%@demo.watchit';
DELETE FROM email_tokens;
DELETE FROM client_errors;
DELETE FROM upload_reservations;
COMMIT;
SQL

echo "3/4 Dosyalar kopyalanıyor"
# Yalnız kovanın klasörü: MinIO'nun kendi ayarları (.minio.sys) şifresine bağlı, sunucununki kalır
dc up -d minio >/dev/null
MINIO="$(dc ps -q minio)"
VOLUME="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$MINIO")"
dc stop minio >/dev/null
docker run --rm -v "$VOLUME":/data -v "$DOSYALAR/$KOVA":/yedek:ro alpine:3.20 \
  sh -c "rm -rf /data/$KOVA && mkdir /data/$KOVA && cp -R /yedek/. /data/$KOVA/ && chown -R 65532:65532 /data/$KOVA"

echo "4/4 Uygulama başlatılıyor"
dc up -d
echo "Tamam. Açılması bir iki dakika sürebilir."
