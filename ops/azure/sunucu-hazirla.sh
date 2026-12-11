#!/usr/bin/env bash
# Yeni Azure sanal makinesini (Ubuntu 24.04) WatchIt için hazırlar: Docker + takas alanı (swap) + otomatik güvenlik güncellemesi.
# Sunucuda bir kez çalıştırılır:  sudo bash ops/azure/sunucu-hazirla.sh
#
# Takas alanı neden: makine 1 GB. Bellek dolunca Linux az kullanılan sayfaları diske yazar; program
# öldürülmez, yalnız yavaşlar. Bütün servisler (backend, MinIO, Whisper) 1 GB'a ancak böyle sığar.
set -euo pipefail
[ "$(id -u)" -eq 0 ] || { echo "sudo ile çalıştır" >&2; exit 1; }

TAKAS_GB="${TAKAS_GB:-3}"

echo "1/4 Docker kuruluyor"
apt-get update -q
apt-get install -y -q docker.io docker-compose-v2 unattended-upgrades
systemctl enable --now docker
# Betiği çalıştıran kullanıcı sudo'suz docker kullanabilsin (yeniden girişten sonra geçerli)
[ -n "${SUDO_USER:-}" ] && usermod -aG docker "$SUDO_USER"

echo "2/4 ${TAKAS_GB} GB takas alanı"
if ! swapon --show | grep -q /swapfile; then
  fallocate -l "${TAKAS_GB}G" /swapfile
  chmod 600 /swapfile
  mkswap /swapfile >/dev/null
  swapon /swapfile
  grep -q '^/swapfile' /etc/fstab || echo '/swapfile none swap sw 0 0' >> /etc/fstab
fi
# Düşük değer: bellek gerçekten dolmadan diske yazma (site hızlı kalsın)
echo 'vm.swappiness=10' > /etc/sysctl.d/99-watchit.conf
sysctl -q --system

echo "3/4 Docker log sınırı (disk dolmasın)"
cat > /etc/docker/daemon.json <<'JSON'
{ "log-driver": "json-file", "log-opts": { "max-size": "10m", "max-file": "3" } }
JSON
systemctl restart docker

echo "4/4 Otomatik güvenlik güncellemeleri"
dpkg-reconfigure -f noninteractive unattended-upgrades

free -h
echo "Tamam. Docker grubunun geçerli olması için oturumu kapatıp yeniden gir."
