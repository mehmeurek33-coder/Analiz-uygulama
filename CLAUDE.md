# Claude için çalışma notları

## Hangi uygulama?

- **Asıl uygulama TUS 78.** Kendi özel deposunda, ChatGPT/Codex ile ortak geliştirilir. Kuralları o depodaki
  `AGENTS.md`, `CLAUDE.md` ve `docs/` altındadır; çalışmaya başlamadan önce onları oku. Kullanıcı "uygulama" derse
  aksi belli değilse TUS 78'i kasteder.
- **Bu depo eski uygulamadır: Soru Analiz** (Next.js + Supabase). Kullanıcı geliştirmeyi durdurdu. Hâlâ yayında ve
  verisi duruyor; silme, kapatma. Kullanıcı istemedikçe kod ya da veri değiştirme.

## Eski uygulamanın ayrıntıları (gerektiğinde oku)

| Ne zaman | Dosya |
|---|---|
| Eski uygulama, veritabanı, hata bildirimleri, "analizimi yap" sorguları, yedek, canlı adres, algoritma | `docs/SORU-ANALIZ.md` |
| Yeni kitap PDF'i: denetim, tarama, soru çıkarma, yeni baskı | `docs/SORU-ANALIZ.md` ("PDF geldiğinde"), `scripts/ocr/README.md` |
| Bilinen tarama ve uygulama hataları | `docs/HATALAR.md` |
| Sıfırdan kurulum | `docs/KURULUM.md` |

## Soru paketleri (yalnızca Tüm TUS Soruları kitapları)

Kullanıcı kararı (22.12.2026): yüklenen **her TTS kitabında ve yalnızca TTS'de** aynı bilgiyi soran sorular paketlenir
(MediTUS ve diğer kaynaklarda yapılmaz). Paketler TUS 78 uygulamasında çalışır; kural, kod ve adımlar o özel depoda
`docs/paketler.md`. Özet: bütün sorular tek tek okunur; ölçüt "bu soruyu bilen, açıklama okumadan diğerini de kesin yapar mı?";
aynı konu yetmez, şüphede paket yok; bütün paketler ikinci kez okunur. Paket listesi (soru metni) bu repoya konmaz.
Durum: Mikrobiyoloji (221 paket) ve Farmakoloji (202 paket) hazır, ikisi de yayın bekliyor. Sıradaki TTS kitabı yüklenince aynı kural.

## Kurallar

- **Bu depo herkese açık.** PDF, soru metni, paket listesi, kişisel veri ve TUS 78'in özel içeriği buraya konmaz.
  Geçici dosyalar scratchpad'e.
- Anahtar, şifre veya token yazdırma; `.env` dosyalarını commit etme. Proxy'nin eklediği anahtarlar için
  `Authorization` başlığını sen ekleme.
- **Kitabın cevap anahtarı esastır.** Cevabı kendin çözüp yazma, anahtarı değiştirme.
- Canlı veri, şema ya da yayın değişikliğinden önce yedek al ve kullanıcının onayını iste.
- `claude/question-practice-analyzer-9xu016` dalına push eski uygulamayı **otomatik yayınlar**.
- Uygulama kodunda yapılan değişiklikten sonra `npx tsc --noEmit` ve `npm run build` çalıştır.
  `scripts/` Next'in tip denetiminin dışında; aracı değiştirirsen ayrıca dene.
- Kullanıcıya Türkçe, kısa ve sade yaz. **Bir sitede yapacağı adımları anlatırken her adıma doğrudan link ver**;
  kullanıcı mobilde, menü menü aramak zor.
- **Daha iyi bir fikrin varsa her işte kısaca öner** (kullanıcı kararı, 25.12.2026). İsteneni yazıldığı gibi yap, öneriyi ayrıca söyle.
