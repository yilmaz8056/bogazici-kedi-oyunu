# 🐾 Kampüs Patileri • Boğaziçi Pati Vakti (Pro Sürüm)

**Kampüs Patileri (Boğaziçi • BUHAY)** ekosistemiyle tam uyumlu, öğrencilerin efsanevi Boğaziçi kampüs kedilerini beslediği, sevdiği, fotoğrafladığı ve sınav stresini mırlama eşliğinde erittiği profesyonel simülasyon oyunu.

🌐 **Canlı Oyna (GitHub Pages):** [https://yilmaz8056.github.io/bogazici-kedi-oyunu/](https://yilmaz8056.github.io/bogazici-kedi-oyunu/)

---

### 🤝 Kampüs Patileri (BUHAY) Uyumluluğu
* **Ortak Tasarım Sistemi**: Sıcak krem (`#faf7f2`) / derin gece (`#090e1a`) tema paleti, `#ff8c42` vurgu rengi, `icon-logo.png` BUHAY logosu ve FOUC önleyici `theme-init.js`.
* **Otomatik Senkronizasyon**: `kampus-theme` (Açık/Koyu tema), `kampus_accent` (vurgu rengi), `kampus_volunteer_name` (BUCARD gönüllü adı) ve `kampus_score` (BUHAY İyilik Puanı) yerel depolama köprüsüyle ortak çalışır.
* **Doğru Besleme Bilinci**: Tuzsuz haşlama tavuk, laktozsuz kedi sütü ve her kedinin BUHAY sağlık/kısırlaştırma durumu profil kartında yer alır.

### 🛡️ Güvenlik & PWA Mimarisi
* **Sıfır Inline Script / Handler / Style**: Sıkı Content Security Policy (`vercel.json`) uyumlu, XSS korumalı (`escapeHtml`, hex renk doğrulama, sıkı `localStorage` şema doğrulama ve clamp).
* **SRI Korumalı CDN**: Font Awesome 6.4.0 `integrity` ve `crossorigin="anonymous"` ile güvenli yüklenir.
* **Offline PWA**: `manifest.json` ve güvenilir alan adı kontrollü (`TRUSTED_CACHE_HOSTS`) `sw.js` Service Worker.

### 🎨 Görsel & Oynanış Özellikleri
* **6 İkonik Mekan & Dinamik Manzara**: Güney Çimler (Albert Long saat kulesi), Manzara (Boğaziçi Köprüsü, hareketli su parıltıları, uçan martılar), Aptullah Kuran Kütüphanesi (yeşil çalışma lambası), Kuzey Yemekhane (Petek cephesi), MAFM (kırmızı sinema koltukları ve projektör ışığı), Kare Blok (yanıp sönen sunucu LED'leri).
* **7 Karakteristik Kedi**: Reis, Prof. Mırmır, Piramit, Gölge, Byte, Fıstık ve heterokromi gözlü Van melezi Pamuk. Dostluk **Lv.3**'te tüm kediler özel **Boğaziçi atkısı** takar!
* **5 Aktif Bölüm Yeteneği**: CmpE (+%30 Byte puanı), Econ (%20 Pet Shop indirimi), Phil (Reis ile 2x dostluk), Psy (2x stres atma), MBG (%50 daha yavaş acıkma).
* **Gerçek Zamanlı Ses Motoru**: Yarış durumu korumalı 26 Hz + nefes ritimli Web Audio mırlama sentezi, vapur düdüğü, martı sesi ve Kampüs Lofi müziği.
