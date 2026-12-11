#!/usr/bin/env bash
# Veritabanı şifresini ve Gemini anahtarını .env.azure'a ekrana göstermeden yazar.
# Özel karakterli şifre güvenlidir: değer tek tırnak içinde yazılır, Docker Compose içini olduğu gibi okur
# ($, &, |, # gibi karakterler değiştirilmez). Tek sınır: değerde tek tırnak (') olamaz.
#
# Bilgisayardan:  ssh -t -i ~/.ssh/watchit_azure watchit@<SUNUCU_IP> watchit/ops/azure/sifre-gir.sh
set -euo pipefail
cd "$(dirname "$0")/../.."
[ -f .env.azure ] || { echo "HATA: .env.azure yok (önce ops/azure/.env.azure.example'dan kopyala)" >&2; exit 1; }

python3 - <<'PY'
import getpass, re, sys

sifre = getpass.getpass("Veritabanı şifresi: ")
anahtar = getpass.getpass("Gemini API anahtarı (yoksa Enter): ")
for ad, deger in (("Şifre", sifre), ("Anahtar", anahtar)):
    if "'" in deger:
        sys.exit(f"HATA: {ad} tek tırnak (') içeriyor. Azure'da tek tırnaksız bir şifre seç.")
if not sifre:
    sys.exit("HATA: şifre boş")

metin = open(".env.azure", encoding="utf-8").read()

def yaz(metin, ad, deger):
    # lambda: değerdeki \ ve & gibi karakterler düzenli ifade tarafından yorumlanmasın
    return re.sub(rf"(?m)^{ad}=.*$", lambda _: f"{ad}='{deger}'", metin)

metin = yaz(metin, "DB_PASSWORD", sifre)
if anahtar:
    metin = yaz(metin, "GEMINI_API_KEY", anahtar)
open(".env.azure", "w", encoding="utf-8").write(metin)
print("Kaydedildi.")
PY
