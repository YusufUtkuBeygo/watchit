# WatchIt'i Azure'a kurmak (öğrenci hesabı, 1 yıl, ~44 $)

WatchIt, Azure for Students hesabındaki **12 ay bedava** hizmetlerle çalışır. Tek ücretli kalem sunucunun sabit dış
IP'si (ayda ~3,65 $). 100 $ kredi bir yılı karşılar. Tek sunuculu genel kurulum (`compose.prod.yaml`, `ops/README.md`)
4 GB'lık bir makine ister; Azure'da bu ~30 $/ay tutar ve kredi 3 ay yeter.

```
              İnternet
                 │  80 / 443 (tek dış IP)
┌──────── SUNUCU  watchit  B2ats_v2 (AMD, 2 çekirdek, 1 GB + 3 GB swap) ────────┐
│  Caddy (HTTPS) → frontend (nginx) → backend ──► MinIO (dosyalar)               │
│                                        └──────► medya servisi (Whisper, ffmpeg)│
└───────────────────────────────┬────────────────────────────────────────────────┘
                                │ 5432, şifreli (yalnız bu sunucunun IP'si)
                     Azure PostgreSQL  watchit-db  (B1ms, 2 GB, 32 GB)
```

| Parça | Azure hizmeti | Aylık |
|---|---|---|
| Bütün uygulama | Linux VM B2ats_v2, 750 saat bedava | 0 $ |
| Veritabanı (pgvector, unaccent) | PostgreSQL Flexible Server B1ms, 750 saat + 32 GB bedava | 0 $ |
| İşletim sistemi diski | 64 GB P6 SSD bedava | 0 $ |
| Trafik | ilk 100 GB/ay bedava | 0 $ |
| Sabit IP | Standard statik IPv4 | ~3,65 $ |

**Öğrenci aboneliğinin sınırları (11 Aralık 2026'da görüldü):**
- Kaynaklar yalnız 5 bölgede açılabiliyor: `belgiumcentral`, `germanywestcentral`, `switzerlandnorth`,
  `spaincentral`, `denmarkeast` (`az policy assignment list` ile görülür).
- Bedava ARM türü (B2pts_v2) bunların hiçbirinde açılamıyor; bedava AMD türü (B2ats_v2) Danimarka, İspanya ve
  Belçika'da açılıyor. Bu yüzden her şey tek sunucuda, bölge **Danimarka Doğu**.
- Her VM türünden yalnız **bir** tane bedava (750 saat = bir ay sürekli açık). Ek VM, ek disk, ek IP açma.

**1 GB'ın bedeli:** servislerin toplamı belleği aşar, takas alanı (swap) devreye girer. Az kullanılan site için sorun
değil; ilk açılışlar ara ara yavaş olabilir. Whisper küçük modelle (`small`) çalışır, büyük model burada çok yavaştır.

---

## Kurulan kaynaklar (11 Aralık 2026, Cloud Shell)
Portal → sağ üstte `>_` **Cloud Shell** (Bash, depolama gerekmez). Kurulum bu komutlarla yapıldı; yeniden kurmak gerekirse:

```bash
KEY='<~/.ssh/watchit_azure.pub içeriği>'
az group create -n watchit -l swedencentral            # kaynak grubu yalnız bir kayıt; içindekiler Danimarka'da
az network vnet create -g watchit -l denmarkeast -n watchit-ag --address-prefixes 10.0.0.0/16
az network vnet subnet create -g watchit --vnet-name watchit-ag -n sunucular --address-prefixes 10.0.0.0/24 --default-outbound true
az vm create -g watchit -l denmarkeast -n watchit --image Ubuntu2404 --size Standard_B2ats_v2 \
  --admin-username watchit --ssh-key-values "$KEY" --vnet-name watchit-ag --subnet sunucular \
  --public-ip-address watchit-ip --public-ip-sku Standard --public-ip-address-allocation static \
  --os-disk-size-gb 64 --storage-sku Premium_LRS --nsg watchit-nsg --nsg-rule SSH
az vm open-port -g watchit -n watchit --port 80,443 --priority 1010
az postgres flexible-server create -g watchit -l denmarkeast -n watchit-db --tier Burstable --sku-name Standard_B1ms \
  --storage-size 32 --version 16 --admin-user watchitadmin --admin-password "<rastgele>" \
  --public-access <SUNUCU_IP> --backup-retention 7
az postgres flexible-server parameter set -g watchit -s watchit-db -n azure.extensions -v VECTOR,UNACCENT
az postgres flexible-server db create -g watchit -s watchit-db -n watchit
```
Ayrıca: Cost Management → Budgets → `watchit-aylik`: aylık 9 $, %80'de e-posta.

**Veritabanı şifresi:** rastgele üretildi, kimse bilmiyor. Portal → `watchit-db` → **Reset password** ile sen belirle,
sonra bilgisayardan `ssh -t -i ~/.ssh/watchit_azure watchit@<SUNUCU_IP> watchit/ops/azure/sifre-gir.sh`
(şifreyi ve Gemini anahtarını ekrana göstermeden `.env.azure`'a yazar; özel karakterler güvenli).

## 1. Alan adı (Name.com)
My Domains → watchit.studio → **Manage DNS Records**, iki A kaydı, ikisi de sunucunun dış IP'si:

| Type | Host | Answer |
|---|---|---|
| A | (boş, kök) | `<SUNUCU_IP>` |
| A | `dosya` | `<SUNUCU_IP>` |

## 2. İmajlar (bilgisayarda)
```bash
gh auth refresh --scopes write:packages
gh auth token | docker login ghcr.io --username YusufUtkuBeygo --password-stdin
ops/azure/imajlari-gonder.sh
```
İlk gönderimden sonra GitHub → profil → **Packages** → her paket → Package settings → **Change visibility: Public**.

## 3. Sunucuyu kur
```bash
ssh -i ~/.ssh/watchit_azure watchit@<SUNUCU_IP>
git clone https://github.com/YusufUtkuBeygo/watchit.git && cd watchit
sudo bash ops/azure/sunucu-hazirla.sh      # Docker + 3 GB swap; bitince çık ve yeniden gir
cp ops/azure/.env.azure.example .env.azure && nano .env.azure
docker compose -f ops/azure/compose.azure.yaml --env-file .env.azure up -d
```
İlk açılışta backend tabloları kurar (1-3 dk), Caddy HTTPS sertifikası alır. `https://watchit.studio` açılmalı.

## 4. Bilgisayardaki veriyi taşı (isteğe bağlı)
Bilgisayarda `ops/yedek.sh` → `scp -r -i ~/.ssh/watchit_azure yedekler watchit@<SUNUCU_IP>:watchit/` → sunucuda:
```bash
ops/azure/tasi-azure.sh veritabani yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump
ops/azure/tasi-azure.sh dosyalar yedekler/dosyalar
```
Demo hesapların şifresi geçersiz kılınır (repoda yazıyor). İlk yönetici: `ops/README.md` (SQL'i Azure veritabanında çalıştır).

## Bakım
- Güncelleme: bilgisayarda `ops/azure/imajlari-gonder.sh`, sunucuda `git pull` + `docker compose -f ops/azure/compose.azure.yaml --env-file .env.azure pull` + `... up -d`.
- Loglar: `docker compose -f ops/azure/compose.azure.yaml --env-file .env.azure logs -f backend`
- Bellek: `free -h`, `docker stats`.
- Yedek: veritabanı Azure'da 7 gün otomatik. Dosyalar için arada bir `scp`/`rsync` ile bilgisayara kopya al.
- Bir yıl sonra kredi ve bedava süre biter. Kart yok, ücret çekilmez, kaynaklar durur. Silmek için kaynak grubu `watchit`'i sil.
