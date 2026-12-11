#!/usr/bin/env bash
# Bilgisayardaki WatchIt yedeğini (ops/yedek.sh çıktısı) Azure kurulumuna taşır. ops/tasi.sh'in Azure karşılığı:
# veritabanı Azure PostgreSQL'e, dosyalar sunucudaki MinIO'ya. Oradaki WatchIt verisinin YERİNE geçer.
#
# Sunucuda, repo kökünde:
#   ops/azure/tasi-azure.sh veritabani yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump
#   ops/azure/tasi-azure.sh dosyalar   yedekler/dosyalar
#
#   ESKI_ADRES  yedekteki dosya adreslerinin başı (varsayılan http://localhost:9000)
set -euo pipefail

KOK="$(cd "$(dirname "$0")/../.." && pwd)"
ESKI_ADRES="${ESKI_ADRES:-http://localhost:9000}"
KOVA=watchit-images
ISLEM="${1:?kullanım: tasi-azure.sh veritabani <dokum> | dosyalar <klasör>}"
KAYNAK="${2:?kaynak dosya/klasör gerekli}"

# .env dosyasından tek değer okur (şifre ekrana yazılmaz); sifre-gir.sh'in koyduğu tek tırnaklar atılır
oku() { sed -n "s/^$1=//p" "$2" | tail -n1 | sed "s/^'\(.*\)'\$/\1/"; }

onay() {
  if [ "${ONAY:-}" != "evet" ]; then
    read -r -p "$1 Devam için 'evet' yaz: " cevap
    [ "$cevap" = "evet" ] || { echo "Vazgeçildi."; exit 1; }
  fi
}

case "$ISLEM" in
veritabani)
  ENV="$KOK/.env.azure"
  [ -f "$KAYNAK" ] || { echo "HATA: döküm yok: $KAYNAK" >&2; exit 1; }
  DOKUM="$(cd "$(dirname "$KAYNAK")" && pwd)/$(basename "$KAYNAK")"
  DB_HOST="$(oku DB_HOST "$ENV")"; DB_USER="$(oku DB_USER "$ENV")"
  FILE_HOST="$(oku FILE_HOST "$ENV")"
  export PGPASSWORD; PGPASSWORD="$(oku DB_PASSWORD "$ENV")"
  onay "Azure'daki watchit veritabanı SİLİNİP yedek kurulacak."
  dc() { docker compose -f "$KOK/ops/azure/compose.azure.yaml" --env-file "$ENV" "$@"; }
  # Azure PostgreSQL 16; istemci aynı sürüm. Şifre ortam değişkeniyle geçer, komut satırında görünmez
  psql_() { docker run --rm -i -e PGPASSWORD -e PGSSLMODE=require -v "$(dirname "$DOKUM")":/yedek:ro postgres:16 "$@"; }

  echo "1/3 Backend durduruluyor"
  dc stop caddy frontend backend media >/dev/null 2>&1 || true
  echo "2/3 Veritabanı kuruluyor"
  psql_ psql -h "$DB_HOST" -U "$DB_USER" -d postgres -q -v ON_ERROR_STOP=1 \
    -c "DROP DATABASE IF EXISTS watchit WITH (FORCE)" -c "CREATE DATABASE watchit"
  psql_ pg_restore -h "$DB_HOST" -U "$DB_USER" -d watchit --no-owner --no-privileges --exit-on-error "/yedek/$(basename "$DOKUM")"
  # ops/tasi.sh ile aynı: adresler yeni dosya adresine, demo şifreleri geçersiz, kısa ömürlü kayıtlar silinir
  psql_ psql -h "$DB_HOST" -U "$DB_USER" -d watchit -q -v ON_ERROR_STOP=1 \
    -v eski="$ESKI_ADRES/" -v yeni="https://$FILE_HOST/" <<'SQL'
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
  echo "3/3 Uygulama başlatılıyor"
  dc up -d
  ;;
dosyalar)
  ENV="$KOK/.env.azure"
  DOSYALAR="$(cd "$KAYNAK" && pwd)"
  [ -d "$DOSYALAR/$KOVA" ] || { echo "HATA: $DOSYALAR içinde $KOVA yok" >&2; exit 1; }
  onay "Sunucudaki MinIO dosyaları SİLİNİP yedektekiler kopyalanacak."
  dc() { docker compose -f "$KOK/ops/azure/compose.azure.yaml" --env-file "$ENV" "$@"; }
  dc up -d minio >/dev/null
  VOLUME="$(docker inspect -f '{{range .Mounts}}{{if eq .Destination "/data"}}{{.Name}}{{end}}{{end}}' "$(dc ps -q minio)")"
  dc stop caddy frontend backend media minio >/dev/null
  # Yalnız kovanın klasörü; MinIO'nun kendi ayarları (.minio.sys) sunucudaki kalır. 65532: chainguard imajının kullanıcısı
  docker run --rm -v "$VOLUME":/data -v "$DOSYALAR/$KOVA":/yedek:ro alpine:3.20 \
    sh -c "rm -rf /data/$KOVA && mkdir /data/$KOVA && cp -R /yedek/. /data/$KOVA/ && chown -R 65532:65532 /data/$KOVA"
  dc up -d
  ;;
*)
  echo "bilinmeyen işlem: $ISLEM (veritabani | dosyalar)" >&2; exit 1 ;;
esac
echo "Tamam."
