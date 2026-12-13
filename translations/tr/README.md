# claude-web-audit

Claude Code için açık kaynaklı web sitesi denetimi. Siteyi tarar, SEO, hız, SSL, bağlantılar, erişilebilirlik ve yapay zeka görünürlüğünü puanlar. Sonunda bir rapor ve Claude'un adım adım izleyebileceği sıralı bir düzeltme planı yazar.

Claude ile çalışmak üzere geliştirilmiş bağımsız bir topluluk projesidir.

Bu sayfa topluluk dokümantasyonudur. Kaynak metin [İngilizce README](../../README.md) dosyasıdır ve ikisi ayrışırsa İngilizcesi geçerlidir.

claude-web-audit bir web sitesini baştan sona denetler. Siteyi tarar, dokuz modülü çalıştırır, her modülü 0 ile 100 arasında puanlar ve şu dosyaları yazar:

- PDF rapor
- Tek ekranlık özet kartı
- Makine tarafından okunabilen `audit.json`
- `FIX_PLAN.md`

Claude düzeltme planını görev görev izler ve bir sonraki göreve geçmeden önce her görevi yeniden ölçer.

## Durum

Yapım aşamasında. Tarayıcı ve dokuz modülün hepsi çalışıyor, hız (PageSpeed Insights ya da yerel Lighthouse) ve erişilebilirlik (axe-core) dahil. Puanlama, düzeltme planı, PDF rapor, kart, sosyal görseller ve karşılaştırma modu (`--compare`, `recheck`, `compare`) çalışıyor. Bütün alt komutlar çalışıyor ve `skills/cwa` klasörü `/cwa` komutunu bunlara bağlıyor. Tam plan [SCOPE.md](../../SCOPE.md) dosyasında.

Yol haritası:

1. Kapsam ve mimariyi kilitle (tamam)
2. Depo iskeleti ve İngilizce doküman yapısı (tamam)
3. Tarayıcı ve kontroller (tamam)
4. PageSpeed entegrasyonu ve yerel Lighthouse yedeği (tamam)
5. Puanlama ve bulgu modeli (tamam)
6. FIX_PLAN.md üretici ve Claude talimatları (tamam)
7. PDF rapor şablonu, kart ve sosyal görseller (tamam)
8. Yeniden denetim ve karşılaştırma modu (tamam)
9. Komutlar, skill ve hub katmanı (tamam)
10. Demo rapor ve ekran görüntüleri (tamam)
11. Çeviriler, önce Türkçe (bu sayfa, incelemede)
12. Yerel doğrulama
13. Açık kaynak temizliği ve sürüm

## Kullanım

```
/cwa alanadi.com
```

Başlıca parametreler:

| Parametre | Varsayılan | Ne yapar |
| --- | --- | --- |
| `--lang` | `en` | Rapor, kart ve sosyal görsellerin dili. Türkçe için `tr` |
| `--by "Ad"` | boş | Kapakta ve alt bilgide "Hazırlayan" adı |
| `--pages N` | `150` | Taranacak en fazla sayfa |
| `--only a,b` / `--skip a,b` | tümü / yok | Belirli modülleri çalıştır ya da atla |
| `--engine` | `auto` | `psi`, `lighthouse` ya da `auto` |
| `--compare last` | yok | Bir önceki denetimle karşılaştır, bkz. [docs/compare.md](../../docs/compare.md) |
| `--social` | kapalı | Üç adet 4:5 sosyal görsel yaz |

Bunların yanında `/cwa init`, `/cwa doctor`, `/cwa fix`, `/cwa verify <görev-kimliği>`, `/cwa recheck`, `/cwa compare <a> <b>` ve `/cwa list` komutları var. Tam başvuru [docs/parameters.md](../../docs/parameters.md) dosyasında. `/cwa` komutunu araca bağlayan skill `skills/cwa` klasöründe, kurulumu [docs/skill.md](../../docs/skill.md) anlatıyor.

Türkçe rapor için:

```
/cwa alanadi.com --lang tr --by "Adınız"
```

## Çıktılar

Her denetim `audits/<alan adı>/<tarih>/` klasörüne yazar:

- `report.pdf`, tam rapor
- `summary-card.png` ve `summary-card.pdf`, tek ekranlık özet
- `social-1.png` ile `social-3.png`, yalnızca `--social` ile
- `audit.json`, modül puanlarını, toplamı ve kapsamı içeren makine okunur sonuç
- `FIX_PLAN.md`, her bulgu için bir görev içeren sıralı plan

`audit.json` ve `FIX_PLAN.md` dili ne olursa olsun hep İngilizce yazılır. Terminaldeki özet ve `--help` çıktısı da İngilizcedir. Rapor, kart ve sosyal görsellerin sabit metinleri ile bulgu mesajları seçilen dilde gelir. Denetlenen siteden gelen metinler (başlıklar, açıklamalar, adresler) hiçbir zaman çevrilmez.

Ölçülemeyen ya da yalnızca bir kısmı ölçülebilen bir modül her dosyada işaretlenir ve hiçbir yerde "sorun yok" diye okunmaz. Puanların nasıl hesaplandığı [docs/scoring.md](../../docs/scoring.md) dosyasında.

## Demo

Demo, yazarın kendi sitesi [barisgunduz.com](https://www.barisgunduz.com) için alınmış gerçek bir denetimdir. Ayrıntılar [examples.md](examples.md) dosyasında.

![Türkçe özet kartı](images/ozet-karti.png)

## Gereksinimler

- Node.js 22.19 ya da üstü (Lighthouse'un desteklediği en düşük sürüm). `.nvmrc` dosyası güncel LTS sürümünü (26) belirtir.
- Yerel Lighthouse, axe-core ve PDF ile PNG çıktısı için Google Chrome ya da Chromium. Araç makinede kurulu Chrome'u kullanır, kendisi bir Chrome indirmez.
- İsteğe bağlı olarak `PSI_API_KEY` ortam değişkeninde bir PageSpeed Insights API anahtarı. Anahtar yoksa yerel Lighthouse kullanılır. Anahtar yalnızca ortam değişkeninden okunur, hiçbir dosyaya, rapora ya da log'a yazılmaz.

## Sorumlu kullanım

Yalnızca kendi sitelerinizi ve denetleme izniniz olan siteleri denetleyin. Tarayıcı robots.txt kurallarına uyar ve istekler arasında bekler, ama denetleme izni sizin sorumluluğunuzdadır.

## Dokümantasyon

- [Nasıl çalışır](how-it-works.md)
- [Demo](examples.md)
- İngilizce kaynak dokümanlar: [SCOPE.md](../../SCOPE.md), [parametreler](../../docs/parameters.md), [modüller](../../docs/modules.md), [düzeltme planı](../../docs/fix-plan.md), [rapor](../../docs/report.md), [karşılaştırma](../../docs/compare.md)

## Katkı

[CONTRIBUTING.md](../../CONTRIBUTING.md) dosyasına bakın. Güvenlik açığı bildirmek için [SECURITY.md](../../SECURITY.md) dosyasını okuyun.

## Lisans

MIT, bkz. [LICENSE](../../LICENSE). Telif hakkı (c) 2026 Barış Gündüz.
