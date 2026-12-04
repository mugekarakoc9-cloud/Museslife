# Museslife

Türkçe kişisel ajanda ve çalışma uygulaması. Görevleri saatlere ve haftanın günlerine taşıyabilir, görev veya saat üzerine emoji ve GIF ekleyebilirsin. Alışkanlık, görev, okuma ve kaynak ilerlemeleri hedeflere bağlanır.

## Kullanım

Uygulama ilk açılışta bu cihazın yerel çalışma alanını gösterir. Bulut profili için davet bağlantısını açıp kişisel parolanı belirle. Sonraki cihazlarda profil numarası ve parolayla giriş yap. Yerel kayıtları Ayarlar üzerinden JSON olarak dışa aktarıp bulut profiline aktarabilirsin. JSON yedekleri dosya içeriklerini kapsamaz.

Görev kartının solundaki tutamaktan saati veya günü değiştirebilirsin. Klavyeyle görev düzenleyicisinden tarih ve saat girilebilir. Tekrar zamanı gelen kelimeler Tekrar modunda açılır. Çok zor seçilen veya yanlış yanıtlanan yazma/dinleme kartları 10 dakika sonra yeniden hazır olur; diğer aralıklar ve eski kayıtların planlanmış tarihleri korunur. Telaffuz tarayıcının algıladığı metni gösterir, ses kaydıyla kendi sesini dinleyebilirsin.

## Geliştirme

Node.js 22 veya üzeri ile `npm test` ve `npm run build` çalıştır. `npm run dev` yerel Wrangler ortamını, `npm run deploy` Cloudflare dağıtımını başlatır. Üretimde özel R2 bucket bağlaması `PRIVATE` adındadır. Statik arayüz derleme sırasında Worker paketine alınır. Service worker yalnızca uygulama dosyalarını önbelleğe alır. Bulut kayıtları açıkken kayıt ve dosya erişimi bağlantı gerektirir. Yerel mod çevrimdışı çalışır.

Her profil için 24 rastgele bayttan oluşan, küçük harfli hex biçimli tek kullanımlık bir davet oluşturulur. Özel bucket'taki `setup/1`, `setup/2`, `setup/3` JSON nesneleri kendi davet metninin SHA-256 hex özetini `hash` alanında tutar. Kullanıcıya özel iletilen bağlantı `/#kur=PROFIL.KOD` biçimindedir. Davet kullanıldığında özet kaldırılır. Her oturum yalnızca kendi profilinin veri ve medya önekini okuyabilir.

## Kişisel arşiv

Ana profil için kelime ve kaynak arşivleri, okuma metinleri, pole atlası ve bahçe animasyonları özel Cloudflare depolamasından isteğe bağlı yüklenir. Diğer profiller kendi içeriklerini oluşturur. Antrenmanda P90X Classic takvimi ajandaya 90 günü yerleştirir. Kaynak bölümlerinden planlanan görevlerin tamamlanma durumu kaynağa da işlenir.

Kaynak arşiv bağlamaları yalnızca okuma işlemlerinde kullanılır. Yeni kayıt ve dosyalar Museslife alanına yazılır. Üretim dalı Cloudflare Workers Builds üzerinden testlerden sonra dağıtılır.

Tarayıcı testi için Python Playwright ve Chromium kurulu ortamda `npm run build` ardından `python tests/browser.py` çalıştır. Özel Chromium yolunu `CHROMIUM_PATH` ile verebilirsin. Senaryo yerel bir tarayıcı profili ve test mikrofonu kullanır.

Kelime kartında **Dinle** cihazın konuşma özelliğini kullanır. Bulut profilindeki **Buluttan dinle** İngilizce örnek ses üretir. **Ses kaydı** kendi sesini dinletir. **Kaydı Cloudflare ile tanı** seçilince kısa kayıt metne çevrilir ve hedefle karşılaştırılır. Bu isteğe bağlı iki işlem Workers AI kullanımına dahildir.
