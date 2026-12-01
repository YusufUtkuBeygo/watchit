# Sunucu işleri

## Sunucuya kurulum

Gerekenler: Ubuntu sunucu (en az 4 GB bellek, 32 GB disk), bir alan adı, e-posta servisi bilgileri (Brevo vb.).
Yayın paketi 1 Aralık 2026'da yerelde ölçüldü: boşta ~2,8 GB, aynı anda transkript + video dönüştürme ~3,4 GB. 4 GB'lık
makinede takas alanı (swap) açılmalı.

1. **DNS:** `alanadi.com` ve `dosya.alanadi.com` için A kaydı, ikisi de sunucunun IP'si.
2. **Güvenlik duvarı:** yalnız 80 ve 443 herkese açık; 22 (SSH) yalnız kendi IP'ne.
3. Sunucuda Docker ve takas alanı:

```bash
curl -fsSL https://get.docker.com | sudo sh && sudo usermod -aG docker $USER   # sonra çıkıp yeniden bağlan
sudo fallocate -l 4G /swapfile && sudo chmod 600 /swapfile && sudo mkswap /swapfile && sudo swapon /swapfile
echo '/swapfile none swap sw 0 0' | sudo tee -a /etc/fstab
```

4. Kod ve ayarlar (şifreler sunucuda üretilir, kimseye gönderilmez):

```bash
sudo mkdir -p /opt/watchit && sudo chown $USER /opt/watchit && git clone <repo adresi> /opt/watchit && cd /opt/watchit
cp .env.prod.example .env.prod && chmod 600 .env.prod
for a in DB_PASSWORD JWT_SECRET MINIO_SECRET_KEY TOKEN_PEPPER; do sed -i "s|^$a=.*|$a=$(openssl rand -hex 32)|" .env.prod; done
nano .env.prod    # SITE_HOST, FILE_HOST, GEMINI_API_KEY, MAIL_* doldurulur
docker compose -f compose.prod.yaml --env-file .env.prod up -d --build
```

5. Kontrol: `curl -s https://alanadi.com/api/actuator/health` → `{"status":"UP"}`. Sertifikayı Caddy kendisi alır (ilk açılışta
   birkaç saniye sürer; DNS henüz yayılmadıysa `docker compose ... logs caddy` hatayı gösterir).

Dışarıya açık tek servis Caddy'dir (`ops/caddy/Caddyfile`). Veritabanı, MinIO, medya servisi ve backend'in dış kapısı yoktur.

## Bilgisayardaki veriyi sunucuya taşımak

Bilgisayarda yedek alınır, sunucuya kopyalanır, sunucuda kurulur. **Sunucudaki WatchIt verisinin yerine geçer.**

```bash
# bilgisayarda, repo kökünde (geliştirme konteynerleri açıkken)
PROJE=backend DB_SERVISI=watchit_db MINIO_SERVISI=watchit_storage ops/yedek.sh
rsync -av --progress yedekler/ kullanici@sunucu:/opt/watchit/yedekler/
# sunucuda, /opt/watchit içinde
ops/tasi.sh yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump yedekler/dosyalar
```

Betik dosya adreslerini yeni alan adına çevirir ve `@demo.watchit` hesaplarının şifresini geçersiz kılar (şifreleri repoda
yazıyor; yayında herkes girip videoları silebilirdi).

## Sunucuyu yalnız gerektiğinde açmak (Azure)

Makine `deallocate` edilince makine ücreti durur; disk ve sabit IP ücreti sürer. Açılınca konteynerler kendiliğinden başlar.

```bash
az vm start -g watchit -n watchit
az vm deallocate -g watchit -n watchit
```

(`-g` / `--resource-group`: kaynak grubu, `-n` / `--name`: makinenin adı.) Aynısı Azure portalındaki Start / Stop düğmeleriyle yapılır.
İşletim sisteminin içinden kapatmak (`shutdown`) ücreti **durdurmaz**.

## Yedek (`yedek.sh`)

Veritabanının tam dökümünü (`yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump`, son 14 tanesi tutulur) alır
ve MinIO dosyalarını `yedekler/dosyalar/` klasörüne eşitler (yalnız yeni/değişen dosyalar kopyalanır; depoda silinen
dosya yedekten de silinir, böylece silinen hesabın videoları yedekte kalmaz).

```bash
ops/yedek.sh
```

Her gece 04:00'te otomatik (`crontab -e`):

```
0 4 * * * cd /opt/watchit && ops/yedek.sh >> yedekler/yedek.log 2>&1
```

> Yedek aynı sunucunun diskinde durursa disk bozulunca yedek de gider. `yedekler/` klasörünü ara sıra
> başka bir yere (kendi bilgisayarın, harici disk, başka bir depolama servisi) kopyala.

## Geri yükleme

Uygulama durdurulur, veritabanı boşaltılıp dökümden kurulur, dosyalar MinIO'nun diskine geri kopyalanır:

```bash
docker compose -f compose.prod.yaml --env-file .env.prod stop backend frontend
docker compose -f compose.prod.yaml --env-file .env.prod exec -T db \
  psql -U postgres -c "DROP DATABASE watchit WITH (FORCE)" -c "CREATE DATABASE watchit"
docker compose -f compose.prod.yaml --env-file .env.prod exec -T db \
  pg_restore -U postgres -d watchit --no-owner < yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump

docker compose -f compose.prod.yaml --env-file .env.prod stop minio
docker run --rm -v <proje>_minio_kasa:/data -v "$PWD/yedekler/dosyalar":/yedek:ro alpine:3.20 \
  sh -c 'cp -R /yedek/. /data/ && chown -R 65532:65532 /data'
docker compose -f compose.prod.yaml --env-file .env.prod up -d
```

`<proje>` compose proje adıdır (repo klasörünün adı; `docker volume ls` ile görülür).

## İlk yönetici hesabı

Sitede yönetici olmanın düğmesi yok (bilerek: biri kendini yönetici yapamasın). Yayından sonra bir kez:

1. Sitede normal şekilde kayıt ol ve e-postanı doğrula.
2. Sunucuda, repo kökünde (e-postayı kendininkiyle değiştir):

```bash
docker compose -f compose.prod.yaml --env-file .env.prod exec -T db \
  psql -U postgres -d watchit -c "UPDATE users SET role = 'ADMIN' WHERE email = 'senin@epostan.com'"
```

3. Çıktı `UPDATE 1` olmalı. Sayfayı yenile: hesap menüsünde "Yönetim paneli" çıkar (rol her istekte veritabanından
   okunur, yeniden giriş gerekmez). Yöneticiliği geri almak için aynı komutta `'ADMIN'` yerine `'USER'`.

## Hatalara bakmak

- **Kullanıcıların ekranındaki hatalar:** Yönetim paneli → **Hatalar** sekmesi (sayfa, tarayıcı, ayrıntı; 30 gün tutulur).
  Panelin özet ucu (`/admin/summary`) son 24 saatteki sayıyı da verir.
- **Sunucu hataları ve tarayıcı hatalarının kopyası:** backend'in logu.

```bash
docker compose -f compose.prod.yaml --env-file .env.prod logs --since 24h backend | grep -E "ERROR|WARN"
```

- **Servis ayakta mı:** `curl -s https://alanadi.com/api/actuator/health` → `{"status":"UP"}`.
