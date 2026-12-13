# Nasıl çalışır

Bu sayfa, bir alan adından çıktı dosyalarına uzanan akışı anlatır. Kaynak metin [İngilizce sayfadır](../../docs/how-it-works.md). Tarayıcı, dokuz modülün hepsi, puanlama, `audit.json`, `FIX_PLAN.md`, PDF rapor, kart, sosyal görseller, karşılaştırma modu ve bütün alt komutlar bugün çalışıyor.

## 1. Alan adını normalleştir

`alanadi.com` ya da tam bir URL verirsiniz. Araç bunu tek bir kanonik başlangıç URL'sine ve bir host adına çevirir. Tarayıcı bu host'un dışına çıkmaz.

## 2. Ayarları yükle

Ayarlar üç yerden gelir. Komut satırı `cwa.config.json` dosyasının, config dosyası da yerleşik varsayılanların önüne geçer. Ayarlar her şeyden önce doğrulanır, bu yüzden yazım hatası baştan anlaşılır bir mesajla durdurulur.

## 3. Tara

Tarayıcı dört host varyantını (www'lu ve www'suz, http ve https) dener ve her yönlendirme adımını kaydeder. https varyantının son adresi kanonik host'u belirler.

Ardından robots.txt dosyasını ve site haritalarını okur (düz ve gzip, site haritası dizinleri dahil). Önce ana sayfa, sonra site haritasındaki URL'ler, en son da iç bağlantılar genişlik öncelikli sırayla alınır. robots.txt'in engellediği yollar istenmez. Tarayıcı tam olarak `--pages` sayfada durur, aynı host'a yapılan istekler arasında `--delay` milisaniye bekler, en fazla `concurrency` isteği aynı anda çalıştırır ve her isteğe 15 saniye tanır.

Dış bağlantılarda yalnızca durum kodu kontrol edilir, en fazla 200 benzersiz URL için. Tarayıcı ayrıca sitenin yanıtını görmek için var olmayan bir sayfa ister ve `/llms.txt` dosyasını okur.

## 4. Modülleri çalıştır

Dokuz modül tarama sonucunu okur ve kendi kontrollerini yapar. Hız ve a11y modülleri bir tarayıcı da kullanır, bkz. [speed-and-engines.md](../../docs/speed-and-engines.md). Modüller links, ssl, headers, seo, content, speed, a11y, email ve ai adını taşır. Her modülün ne kontrol ettiği [modules.md](../../docs/modules.md) dosyasında. Başarısız olan ya da verisine ulaşamayan modül "ölçülmedi" olur ve denetimin tamamını asla bozmaz.

## 5. Puanla

Her modül 0 ile 100 arasında puan alır. Toplam puan, ölçülen modüllerin ağırlıklı ortalamasıdır. Ölçülmeyen modüllerin ağırlığı çıkarılır ve kalanlar yeniden normalleştirilir. Rapor bunu açıkça yazar, kapsam değeri de ağırlığın ne kadarının puanlandığını gösterir. Formül [scoring.md](../../docs/scoring.md) dosyasında.

Her bulgunun bir kodu (kimliği), bir modülü, bir önem derecesi (kritik, önemli ya da iyileştirme) ve kanıt URL'leri vardır.

## 6. Çıktıları yaz

Rapor, kart ve sosyal görseller, `audit.json` dosyasının yazıldığı aynı çalışma verisinden üretilir. Kendi başlarına ölçüm yapmazlar, bu yüzden birbirleriyle çelişemezler. `FIX_PLAN.md` de aynı bulgulardan kurulur. Bir önceki denetimle karşılaştırma yapılırsa eski denetim kendi `audit.json` dosyasından okunur.

## 7. Özeti yazdır

Sohbetteki özet en fazla 10 satırdır. Toplam puanı ve kapsamı, modül puanlarını, en önemli 5 bulguyu ve dosya yollarını içerir.

## 8. Düzelt ve doğrula

Claude `FIX_PLAN.md` dosyasını yukarıdan aşağıya izler. Her görevden sonra `/cwa verify <görev-kimliği>` o görevin modülünü yeniden ölçer ve bulgunun gitmiş olduğunu denetler. Tam ölçülemeyen bir modül hiçbir zaman "geçti" sayılmaz. Bütün görevler bitince `/cwa recheck` denetimi yeniden çalıştırır ve bir öncekiyle karşılaştırır.
