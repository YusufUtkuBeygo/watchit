#!/usr/bin/env bash
# İmajları BİLGİSAYARDA derler ve GitHub Container Registry'ye (ghcr.io) gönderir; Azure sunucuları oradan indirir.
# Neden: sunucu 1 GB, Gradle/npm derlemesi orada belleği tüketir. Repo herkese açık, imajlarda şifre yok
# (application-local.properties .dockerignore ile dışarıda), o yüzden imajlar herkese açık olabilir.
#
# Bir kerelik hazırlık (kullanıcı yapar, tarayıcıda onay ister):
#   gh auth refresh --scopes write:packages
#   gh auth token | docker login ghcr.io --username <github-kullanici-adi> --password-stdin
# İlk gönderimden sonra GitHub > Packages'ta üç paketi "Public" yap (sunucular girişsiz indirsin).
#
# Kullanım (repo kökünde):  ops/azure/imajlari-gonder.sh [etiket]     (varsayılan: latest)
# --network host: bu bilgisayarda Docker köprü ağında DNS çalışmıyor (11 Aralık); derleme ana ağdan paket indirir
set -euo pipefail

KOK="$(cd "$(dirname "$0")/../.." && pwd)"
DEPO="${IMAJ_DEPOSU:-ghcr.io/yusufutkubeygo}"
ETIKET="${1:-latest}"

# Azure sunucusu AMD (B2ats_v2): üç imaj da amd64. PLATFORM=linux/arm64 verilirse ARM için derlenir
# (Dockerfile'larda derleme aşaması --platform=$BUILDPLATFORM: backend ve frontend emülatörsüz derlenir).
PLATFORM="${PLATFORM:-linux/amd64}"
docker buildx build --network host --platform "$PLATFORM" -t "$DEPO/watchit-backend:$ETIKET" --push "$KOK/backend"
docker buildx build --network host --platform "$PLATFORM" -t "$DEPO/watchit-frontend:$ETIKET" --push "$KOK/frontend"
docker buildx build --network host --platform "$PLATFORM" -t "$DEPO/watchit-media:$ETIKET" --push "$KOK/whisper-servisi"

echo "Gönderildi: $DEPO/watchit-{backend,frontend,media}:$ETIKET"
