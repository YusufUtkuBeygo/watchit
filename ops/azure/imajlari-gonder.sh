#!/usr/bin/env bash
# İmajları BİLGİSAYARDA derler ve GitHub Container Registry'ye (ghcr.io) gönderir; Azure sunucuları oradan indirir.
# Neden: sunucular 1 GB, Gradle/npm derlemesi orada belleği tüketir. Repo herkese açık, imajlarda şifre yok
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

# Sunucu 1 ARM (B2pts_v2): backend ve frontend arm64. Derleme aşaması bu bilgisayarda (Dockerfile'larda
# --platform=$BUILDPLATFORM), son aşamada komut çalışmadığı için emülatör gerekmez.
docker buildx build --network host --platform linux/arm64 -t "$DEPO/watchit-backend:$ETIKET" --push "$KOK/backend"
docker buildx build --network host --platform linux/arm64 -t "$DEPO/watchit-frontend:$ETIKET" --push "$KOK/frontend"
# Sunucu 2 AMD (B2ats_v2): medya servisi amd64 (bu bilgisayarla aynı mimari)
docker buildx build --network host --platform linux/amd64 -t "$DEPO/watchit-media:$ETIKET" --push "$KOK/whisper-servisi"

echo "Gönderildi: $DEPO/watchit-{backend,frontend,media}:$ETIKET"
