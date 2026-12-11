# WatchIt'i Azure'a kurmak (öğrenci hesabı, 1 yıl, ~44 $)

Bu kılavuz WatchIt'i Azure for Students hesabındaki **12 ay bedava** hizmetlere dağıtarak kurar. Tek ücretli kalem
sunucu 1'in sabit dış IP'si (ayda ~3,65 $). 100 $ kredi bir yılı rahat karşılar.

Tek sunuculu kurulum (`compose.prod.yaml`, `ops/README.md`) 4 GB'lık bir makine ister: Azure'da ~30 $/ay, kredi 3 ay
yeter. Burada aynı uygulama üç bedava parçaya bölünür; kod değişmez, yalnız servislerin birbirini bulduğu adresler değişir.

```
                       İnternet
                          │  (tek dış IP, 80/443)
┌──────────────── Azure sanal ağı (10.0.0.0/24, dışarıya kapalı) ────────────────┐
│                                                                                 │
│  SUNUCU 1  B2pts_v2 (ARM, 2 çekirdek, 1 GB)     ── 5432 (şifreli) ──►  Azure     │
│    Caddy (HTTPS) → frontend (nginx) → backend                       PostgreSQL  │
│        │                                                            B1ms, 2 GB  │
│        └── 9000 / 8000 (iç ağ) ──►  SUNUCU 2  B2ats_v2 (AMD, 2 çekirdek, 1 GB)  │
│                                       MinIO (dosyalar) + medya servisi (Whisper)│
└─────────────────────────────────────────────────────────────────────────────────┘
```

| Parça | Azure hizmeti | Aylık |
|---|---|---|
| Caddy + frontend + backend | Linux VM B2pts_v2, 750 saat bedava | 0 $ |
| MinIO + Whisper/ffmpeg | Linux VM B2ats_v2, 750 saat bedava | 0 $ |
| Veritabanı (pgvector, unaccent) | PostgreSQL Flexible Server B1ms, 750 saat + 32 GB bedava | 0 $ |
| İki işletim sistemi diski | 2 × 64 GB P6 SSD bedava | 0 $ |
| Trafik | ilk 100 GB/ay bedava | 0 $ |
| Sunucu 1'in sabit IP'si | Standard statik IPv4 | ~3,65 $ |

Bedava kotalar portalda **Free services** sayfasında yazar (11 Aralık 2026'da doğrulandı). Kurallar:
- Her VM türünden **yalnız bir tane** açık olsun (750 saat = bir ay sürekli açık bir makine).
- Disk türü **Premium SSD, 64 GiB (P6)** olsun; başka boyut ücretlidir.
- Ek IP, ek disk, yük dengeleyici, NAT ağ geçidi açma.

**Bilinen sınır:** makineler 1 GB. Sunucu 2'de Whisper modeli (~1,5 GB) ancak takas alanıyla (swap) sığar: yazıya
çevirme tek sunuculu kuruluma göre yavaştır. Çok yavaşsa `.env.sunucu2`'de `WHISPER_MODEL=small` yapılır.

---

## 0. Bütçe uyarısı (önce bu)
Portal → **Cost Management** → **Budgets** → **Add**: aylık 9 $, %80 ve %100'de e-posta. Bir şey yanlış açılırsa
kredi bitmeden haber gelir. Haftada bir **Cost analysis**'e bak.

## 1. Kaynak grubu ve sanal ağ
1. **Resource groups → Create**: ad `watchit`, bölge **Sweden Central**.
2. **Virtual networks → Create**: grup `watchit`, ad `watchit-ag`, adres `10.0.0.0/16`, alt ağ `sunucular` `10.0.0.0/24`.
   Alt ağda **"Enable private subnet (no default outbound access)" işaretli OLMASIN**: sunucu 2'nin dış IP'si yok,
   Docker imajlarını indirmek için dışarıya çıkabilmesi lazım. Portal bu seçeneği göstermezse 4. adımın notuna bak.

## 2. SSH anahtarı (bilgisayarda, bir kez)
```bash
ssh-keygen -t ed25519 -f ~/.ssh/watchit_azure -C watchit-azure
```
VM oluştururken "SSH public key source: Use existing public key" seçip `~/.ssh/watchit_azure.pub` içeriğini yapıştır.

## 3. Sunucu 1 (dış kapı + backend)
**Virtual machines → Create → Azure virtual machine**
- Grup `watchit`, ad `watchit-1`, bölge Sweden Central, **Availability: No infrastructure redundancy required**
- Image: **Ubuntu Server 24.04 LTS – Arm64**; Size: **B2pts_v2** (yanında "Free services eligible" yazar)
- Kullanıcı `watchit`, SSH anahtarı (2. adım)
- Inbound ports: **SSH (22), HTTP (80), HTTPS (443)**
- Disks: OS disk **Premium SSD**, boyut **64 GiB (P6)**, "Delete with VM" işaretli
- Networking: sanal ağ `watchit-ag`, alt ağ `sunucular`, Public IP **yeni, Standard, Static**
- Oluştur. Sonra **Networking → SSH kuralı → Source: My IP address** (22 yalnız senin bağlantına açık olsun).

Dış IP'yi not et (Genel bakış → Public IP address).

## 4. Sunucu 2 (dosyalar + medya)
Aynı ekran, farklar:
- Ad `watchit-2`; Image **Ubuntu Server 24.04 LTS – x64**; Size **B2ats_v2**
- Inbound ports: **None**; Public IP: **None**
- Disk yine Premium SSD 64 GiB (P6)

Özel IP'yi not et (Genel bakış → Private IP address, ör. `10.0.0.5`). Aynı sanal ağdaki makineler birbirine
varsayılan olarak ulaşır; internetten bu makineye yol yoktur.

> Sunucu 2 dışarıya çıkamıyorsa (`sudo apt-get update` asılı kalırsa): kurulum süresince ona geçici bir Standard IP
> ver, kurulum bitince **ayır ve sil**. IP saatlik ücretlidir, birkaç saat birkaç sent tutar.

Sunucu 2'ye sunucu 1 üzerinden girilir:
```bash
ssh -i ~/.ssh/watchit_azure -J watchit@<SUNUCU1_IP> watchit@10.0.0.5
```

## 5. PostgreSQL
**Azure Database for PostgreSQL flexible servers → Create**
- Grup `watchit`, ad `watchit-db` (sunucu adı `watchit-db.postgres.database.azure.com` olur), bölge Sweden Central
- PostgreSQL **16**, Workload type **Development** → Compute **Burstable B1ms**, Storage **32 GiB**,
  High availability **kapalı**, yedek saklama **7 gün**
- Authentication: **PostgreSQL authentication only**, yönetici `watchitadmin`, uzun rastgele şifre
- Networking: **Public access**; Firewall rules → **sunucu 1'in dış IP'si** (başka kural ekleme,
  "Allow public access from any Azure service" işaretleme)
- Oluşturulunca:
  - **Server parameters** → `azure.extensions` → **VECTOR** ve **UNACCENT** seç → Save (Flyway bunları kurar)
  - **Databases → Add** → `watchit`

## 6. Alan adı (Name.com)
My Domains → watchit.studio → **Manage DNS Records**, iki A kaydı, ikisi de sunucu 1'in dış IP'si:

| Type | Host | Answer |
|---|---|---|
| A | (boş, kök) | `<SUNUCU1_IP>` |
| A | `dosya` | `<SUNUCU1_IP>` |

## 7. İmajlar (bilgisayarda)
```bash
gh auth refresh --scopes write:packages
gh auth token | docker login ghcr.io --username YusufUtkuBeygo --password-stdin
ops/azure/imajlari-gonder.sh
```
İlk gönderimden sonra GitHub → profil → **Packages** → her paket → Package settings → **Change visibility: Public**.

## 8. Sunucuları kur (önce sunucu 2)
Her iki sunucuda:
```bash
git clone https://github.com/YusufUtkuBeygo/watchit.git && cd watchit
sudo bash ops/azure/sunucu-hazirla.sh   # Docker + 3 GB swap; bitince çıkıp yeniden gir
```
Sunucu 2:
```bash
cp ops/azure/.env.sunucu2.example .env.sunucu2 && nano .env.sunucu2
docker compose -f ops/azure/compose.sunucu2.yaml --env-file .env.sunucu2 up -d
```
Sunucu 1 (`MINIO_SECRET_KEY` sunucu 2 ile aynı):
```bash
cp ops/azure/.env.sunucu1.example .env.sunucu1 && nano .env.sunucu1
docker compose -f ops/azure/compose.sunucu1.yaml --env-file .env.sunucu1 up -d
```
İlk açılışta backend veritabanı tablolarını kurar (1-2 dk), Caddy HTTPS sertifikası alır. `https://watchit.studio` açılmalı.

## 9. Bilgisayardaki veriyi taşı (isteğe bağlı)
Bilgisayarda `ops/yedek.sh` → `yedekler/` klasörünü `scp` ile iki sunucuya kopyala, sonra:
```bash
# sunucu 1
ops/azure/tasi-azure.sh veritabani yedekler/veritabani/watchit-YYYYMMDD-HHMM.dump
# sunucu 2
ops/azure/tasi-azure.sh dosyalar yedekler/dosyalar
```
Demo hesapların şifresi geçersiz kılınır (repoda yazıyor). İlk yönetici: `ops/README.md` (SQL'i Azure veritabanında çalıştır).

## Bakım
- Güncelleme: bilgisayarda `ops/azure/imajlari-gonder.sh`, sunucuda `git pull && docker compose ... pull && docker compose ... up -d`.
- Loglar: `docker compose -f ops/azure/compose.sunucu1.yaml --env-file .env.sunucu1 logs -f backend`
- Bellek: `free -h`, `docker stats`. Swap sürekli doluysa Whisper modelini `small` yap.
- Yedek: veritabanı Azure'da 7 gün otomatik. Dosyalar için arada bir bilgisayara `scp`/`rsync` ile kopya al.
- Bir yıl sonra: kredi ve bedava süre biter. Kart yok, ücret çekilmez; kaynaklar durur. Silmek için kaynak grubu `watchit`'i sil.
