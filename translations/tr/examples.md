# Demo denetimi

Demo, yazarın kendi sitesi [barisgunduz.com](https://www.barisgunduz.com) için alınmış gerçek bir denetimdir. Başka hiçbir sitenin verisi depoda yoktur. Dosyalar [docs/examples](../../docs/examples/README.md) klasöründe, açıklamaları İngilizce.

- Denetim 2026-12-13 tarihinde, sürüm 0.0.0 ve yerel Lighthouse 13.6.0 ile bir dizüstü bilgisayarda alındı.
- Site sonradan değişmiş olabilir, bu yüzden sayılar yalnızca o günü anlatır. Hız değerleri laboratuvar ölçümüdür ve koşudan koşuya biraz oynar.
- Tarayıcı varsayılan sınır olan 150 sayfada durdu, bazı sayfalar kontrol edilmedi. Rapor bunu yazar. Bağlantılar, içerik ve e-posta modülleri bu yüzden ve DKIM seçicisi verilmediği için "kısmen ölçüldü" diye işaretlendi.
- Hatalı görünen bulgular silinmedi. Araç o gün ne ölçtüyse onu gösterir.

## Türkçe görseller

Bu sayfadaki görseller `--lang tr` ile alınmış ayrı bir koşudan geliyor. Koşu tek ölçümle yapıldığı için hız değerleri İngilizce demodaki üç koşunun ortancasından biraz farklı çıkabilir.

![Türkçe özet kartı](images/ozet-karti.png)

Kartta modül sağlığı, mobil hız çubukları ve hedef çizgileri var. Hedefin üstündeki değer turuncu çizilir. Kısmen ölçülen modüllerin yanında yıldız bulunur.

Raporun modül tablosu aşağıda. Ölçülemeyen bir modül boş çubukla ve nedeniyle gösterilir, sıfır puan sayılmaz:

![Raporun modül puanları tablosu](images/modul-tablosu.png)

## Türkçe raporda İngilizce kalanlar

- Bulgu mesajları, başlıklar, durumlar ve tablo sütunları Türkçedir.
- Kanıt satırlarındaki Lighthouse açıklamaları İngilizce kalır, çünkü motordan gelir. Modül tablosundaki "neden tam ölçülemedi" notlarından sabit cümleler Türkçeye çevrilir. Bir motor hatası ya da DNS mesajı gibi değişken metinler olduğu gibi kalır.
- `FIX_PLAN.md` ve `audit.json` her zaman İngilizcedir.
- Denetlenen siteden gelen metinler çevrilmez.
