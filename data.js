'use strict';

// Kampüs Patileri • Boğaziçi Pati Vakti - Oyun Verileri ve Konfigürasyonu

const GAME_DATA = {
  // Boğaziçi Kampüs Mekanları
  locations: {
    guney_cimler: {
      id: 'guney_cimler',
      name: 'Güney Çimler',
      sub: 'Albert Long Hall & Hamlin Önü',
      description: 'Boğaziçi klasiği. Güneşli günlerde çimlere uzanan öğrenciler, BUHAY mama istasyonları ve çanta üstünde uyuyan patiler.',
      cats: ['fistik', 'pamuk'],
      icon: 'fa-seedling',
      vibe: 'Canlı & Güneşli'
    },
    bogaz_manzara: {
      id: 'bogaz_manzara',
      name: 'Manzara (Güney Boğaz)',
      sub: 'Aşiyan & Boğaziçi Köprüsü Manzarası',
      description: 'İstanbul Boğazı\'nın masmavi sularına ve vapurlara bakan tarihi taş duvar. Manzara\'nın bilge kedisi Reis burayı yönetir.',
      cats: ['reis'],
      icon: 'fa-water',
      vibe: 'Huzurlu & Esintili'
    },
    kutuphane: {
      id: 'kutuphane',
      name: 'Aptullah Kuran Kütüphanesi',
      sub: 'Kütüphane Bahçesi & 2. Kat Masaları',
      description: 'Finallerde sabahlanan, kahve kokan sessiz tapınak. Sandalyelerde ve kitap yığınlarının üstünde uyuyan tüylü kütüphaneciler.',
      cats: ['prof_mirmir'],
      icon: 'fa-book-open',
      vibe: 'Sessiz & Odaklı'
    },
    kuzey_yemekhane: {
      id: 'kuzey_yemekhane',
      name: 'Kuzey Kampüs & Yemekhane',
      sub: 'Petek Binası, Çitler & Turnikeler',
      description: 'Öğle yemeği saati öğrenci akını! BUHAY Kuzey Çit mama istasyonu önünde nöbet tutan obur kedi Piramit.',
      cats: ['piramit'],
      icon: 'fa-utensils',
      vibe: 'Hareketli & İştahlı'
    },
    mafm: {
      id: 'mafm',
      name: 'Mithat Alam Film Merkezi',
      sub: 'MAFM Bahçesi & Sinema Koltukları',
      description: 'Ağaçların altındaki kırmızı koltuklar, sinema afişleri ve sanat sohbetleri. Entel kedimiz Gölge\'nin film stüdyosu.',
      cats: ['golge'],
      icon: 'fa-film',
      vibe: 'Bohem & Sinematik'
    },
    muhendislik_kare: {
      id: 'muhendislik_kare',
      name: 'Kare Blok / Mühendislik',
      sub: 'CmpE & EE Laboratuvarları Koridoru',
      description: 'Algoritmalar, devre kartları ve kahve makineleri. Kod yazanların sıcacık laptop klavyelerine yatan teknoloji tutkunu kediler.',
      cats: ['byte'],
      icon: 'fa-laptop-code',
      vibe: 'Sıcak & Bug-Savar'
    }
  },

  // Kampüs Kedileri
  cats: {
    reis: {
      id: 'reis',
      name: 'Reis',
      title: 'Manzara\'nın Bilge Efendisi',
      location: 'bogaz_manzara',
      breed: 'İri Sarman Tekir',
      furColor: '#e67e22',
      badge: 'Efsanevi',
      isKitten: false,
      hunger: 40,
      happiness: 55,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'gourmet_can',
      dislikedFood: 'cheap_kibble',
      sweetSpot: 'chin',
      sweetSpotLabel: 'Çenesinin altını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Kısırlaştırıldı • Karma & Kuduz Aşılı ✓',
      quote: 'Mroww... Boğaz bugün yine dalgalı, somonlu yaş mamayı hak ettik genç.'
    },
    prof_mirmir: {
      id: 'prof_mirmir',
      name: 'Prof. Mırmır',
      title: 'Fahri Kütüphane Dekanı',
      location: 'kutuphane',
      breed: 'Gözlüklü Smokin (Tuxedo)',
      furColor: '#2c3e50',
      badge: 'Akademik',
      isKitten: false,
      hunger: 50,
      happiness: 60,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'catnip',
      dislikedFood: 'chicken_plate',
      sweetSpot: 'ears',
      sweetSpotLabel: 'Kulak arkasını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Kısırlaştırıldı • BUHAY Düzenli Takip ✓',
      quote: 'Şşşt... Kütüphanede sessiz ol. Kedi nanesini masaya bırak ve dersine dön.'
    },
    piramit: {
      id: 'piramit',
      name: 'Piramit',
      title: 'Yemekhane Turnike Şefi',
      location: 'kuzey_yemekhane',
      breed: 'Tombul Calico (Üç Renkli)',
      furColor: '#d35400',
      badge: 'Obur Muhafız',
      isKitten: false,
      hunger: 25,
      happiness: 45,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'chicken_plate',
      dislikedFood: 'catnip',
      sweetSpot: 'cheeks',
      sweetSpotLabel: 'Tombul yanaklarını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Kısırlaştırıldı • Kuzey Çit İstasyonu ✓',
      quote: 'Miyavvv! Tuzsuz haşlama tavuk mu getirdin? Payımı vermeden geçiş yok!'
    },
    golge: {
      id: 'golge',
      name: 'Gölge',
      title: 'MAFM Bağımsız Film Yönetmeni',
      location: 'mafm',
      breed: 'Gece Karası Panter (Bombay)',
      furColor: '#1f2937',
      badge: 'Entelektüel',
      isKitten: false,
      hunger: 55,
      happiness: 50,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'tuna_stick',
      dislikedFood: 'cheap_kibble',
      sweetSpot: 'ears',
      sweetSpotLabel: 'Alnını ve kulaklarını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Kısırlaştırıldı • Güney Kampüs Takibi ✓',
      quote: 'Mırrr... Hayat 24 karelik bir rüya, tuna ödül çubuğun ise saf bir şiir.'
    },
    byte: {
      id: 'byte',
      name: 'Byte',
      title: 'Mühendislik Baş Bug-Savar',
      location: 'muhendislik_kare',
      breed: 'Gri Çizgili Tekir (Silver Tabby)',
      furColor: '#64748b',
      badge: 'Mühendis',
      isKitten: false,
      hunger: 45,
      happiness: 50,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'cheap_kibble',
      dislikedFood: 'kitten_milk',
      sweetSpot: 'ears',
      sweetSpotLabel: 'Başını ve kulaklarını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Kısırlaştırıldı • Kare Blok İstasyonu ✓',
      quote: 'Prrr-beep! Klavyen çok sıcak. Kodun derlendiyse çıtır kuru mama saatim geldi.'
    },
    fistik: {
      id: 'fistik',
      name: 'Fıstık',
      title: 'Güney Çimlerin Güneş Perisi',
      location: 'guney_cimler',
      breed: 'Sarı-Beyaz Pofuduk',
      furColor: '#f59e0b',
      badge: 'Oyuncu',
      isKitten: true,
      hunger: 35,
      happiness: 65,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'kitten_milk',
      dislikedFood: 'catnip',
      sweetSpot: 'chin',
      sweetSpotLabel: 'Gıdısını hafifçe kaşı!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Aşıları Tam • Güney Meydan İstasyonu ✓',
      quote: 'Miyav! Çantanın fermuarını açık unutmuşsun, tam benlik pofuduk bir yuva!'
    },
    pamuk: {
      id: 'pamuk',
      name: 'Pamuk',
      title: 'Güney Çimlerin Beyaz Yumağı',
      location: 'guney_cimler',
      breed: 'Kar Beyazı Van Melezi',
      furColor: '#f8fafc',
      badge: 'Uykucu',
      isKitten: true,
      hunger: 30,
      happiness: 70,
      friendship: 1,
      friendshipXP: 0,
      favFood: 'kitten_milk',
      dislikedFood: 'cheap_kibble',
      sweetSpot: 'ears',
      sweetSpotLabel: 'Kulak arkasını okşa!',
      biteSpot: 'belly',
      biteSpotLabel: 'Göbeğe dokunma!',
      buhayStatus: 'Aşıları Tam • BUHAY Gönüllü Takibi ✓',
      quote: 'Purrr... Güneş sıcacık, laktozsuz sütümü içip Hamlin merdivenlerinde kestireceğim.'
    }
  },

  // Eşyalar & Mamalar (Hisarüstü Pet Shop & BUHAY Depo)
  items: {
    cheap_kibble: {
      id: 'cheap_kibble',
      name: 'Çıtır Kuru Mama',
      type: 'food',
      price: 15,
      hungerValue: 25,
      happyValue: 12,
      desc: 'BUHAY istasyonlarının temel maması. Dengeli ve doyurucu.',
      icon: 'fa-bowl-rice'
    },
    gourmet_can: {
      id: 'gourmet_can',
      name: 'Gurme Somonlu Yaş Mama',
      type: 'food',
      price: 45,
      hungerValue: 48,
      happyValue: 35,
      desc: 'Boğaz Reis\'inin vazgeçilmezi. Jöleli somon balığı parçacıkları.',
      icon: 'fa-fish'
    },
    chicken_plate: {
      id: 'chicken_plate',
      name: 'Tuzsuz Haşlama Tavuk',
      type: 'food',
      price: 35,
      hungerValue: 50,
      happyValue: 30,
      desc: 'Kedilere uygun, tamamen tuzsuz ve baharatsız haşlama tavuk.',
      icon: 'fa-drumstick-bite'
    },
    tuna_stick: {
      id: 'tuna_stick',
      name: 'Tuna Ödül Çubuğu',
      type: 'food',
      price: 30,
      hungerValue: 20,
      happyValue: 40,
      desc: 'Kedilerin görünce koştuğu leziz krema ödül çubuğu.',
      icon: 'fa-candy-cane'
    },
    catnip: {
      id: 'catnip',
      name: 'Organik Kedi Nanesi',
      type: 'food',
      price: 55,
      hungerValue: 10,
      happyValue: 60,
      desc: 'Kütüphane kedilerini bile mest eden doğal kedi otu (catnip).',
      icon: 'fa-leaf'
    },
    kitten_milk: {
      id: 'kitten_milk',
      name: 'Laktozsuz Kedi Sütü',
      type: 'food',
      price: 25,
      hungerValue: 35,
      happyValue: 35,
      desc: 'İnek sütü kedilere zararlıdır; yavrular için özel laktozsuz süt!',
      icon: 'fa-glass-water'
    },
    brush: {
      id: 'brush',
      name: 'Bambu Masaj Tarağı',
      type: 'toy',
      permanent: true,
      price: 75,
      happyValue: 30,
      desc: 'Kalıcı bakım aracı. Dökülen tüyleri toplar, mırlamayı zirveye taşır.',
      icon: 'fa-brush'
    },
    laser_toy: {
      id: 'laser_toy',
      name: 'Kırmızı Lazer Oyuncağı',
      type: 'toy',
      permanent: true,
      price: 90,
      happyValue: 45,
      desc: 'Kalıcı oyuncak. Parmağını ekranda gezdirerek kedileri oynat!',
      icon: 'fa-wand-magic-sparkles'
    },
    camera_film: {
      id: 'camera_film',
      name: 'Polaroid Film (+3 Poz)',
      type: 'tool',
      grantQty: 3,
      price: 40,
      desc: 'Kampüs kedilerinin en tatlı anlarını ölümsüzleştirmek için 3 adet film.',
      icon: 'fa-camera-retro'
    }
  },

  // Öğrenci Bölümleri & Aktif Yetenekleri
  departments: [
    {
      id: 'cmpe',
      name: 'Bilgisayar Mühendisliği (CmpE)',
      short: 'CmpE',
      perk: 'Mühendislik kedisi Byte\'tan +%30 ekstra İyilik Puanı'
    },
    {
      id: 'econ',
      name: 'İktisat (Econ)',
      short: 'Econ',
      perk: 'Hisarüstü Pet Shop\'ta tüm mamalarda %20 indirim'
    },
    {
      id: 'phil',
      name: 'Felsefe & Edebiyat (Phil)',
      short: 'Phil',
      perk: 'Manzara kedisi Reis ile dostluk 2 kat hızlı artar'
    },
    {
      id: 'psy',
      name: 'Psikoloji (Psy)',
      short: 'Psy',
      perk: 'Mırlama terapisinde 2 kat daha hızlı stres atma'
    },
    {
      id: 'mbg',
      name: 'Moleküler Biyoloji (MBG)',
      short: 'MBG',
      perk: 'Tüm kedilerin tokluk barı %50 daha yavaş düşer'
    }
  ],

  // Kampüs Görevleri
  quests: [
    {
      id: 'q_first_feed',
      title: 'İlk Pati Dostluğu',
      desc: 'Herhangi bir Boğaziçi kedisine ilk mamasını ver.',
      reward: 50
    },
    {
      id: 'q_feed_reis',
      title: 'Manzara\'nın Reisi\'ne Hürmet',
      desc: 'Manzara\'da Reis\'e Gurme Somonlu Yaş Mama ikram et.',
      reward: 80
    },
    {
      id: 'q_mirmir_study',
      title: 'Finallere Mırlamalı Hazırlık',
      desc: 'Kütüphanede Prof. Mırmır\'ı okşayıp mırlat.',
      reward: 70
    },
    {
      id: 'q_dining_hall',
      title: 'Yemekhane Payı',
      desc: 'Kuzey Kampüs\'te Piramit\'e Tuzsuz Haşlama Tavuk ver.',
      reward: 75
    },
    {
      id: 'q_all_locations',
      title: 'Tüm Kampüsü Adımla',
      desc: 'Boğaziçi\'nin 6 ikonik mekanını da ziyaret et.',
      reward: 150
    },
    {
      id: 'q_photo_master',
      title: 'Pati Fotoğrafçısı',
      desc: 'En az 3 farklı kedinin Polaroid fotoğrafını çek.',
      reward: 120
    }
  ],

  // Rozetler & Başarımlar
  achievements: [
    {
      id: 'ach_cat_whisperer',
      title: 'Kedi Fısıldayıcısı',
      desc: 'Herhangi bir kediyi Dostluk Lv.5 yap.',
      icon: 'fa-crown'
    },
    {
      id: 'ach_boun_legend',
      title: 'Güney Çim Klasiği',
      desc: 'Güney Çimler\'deki Fıstık ve Pamuk\'u %85+ mutlu et.',
      icon: 'fa-certificate'
    },
    {
      id: 'ach_purr_zen',
      title: 'Mırlama Meditasyonu',
      desc: 'Toplam 30 saniye mırlamalı ders çalış veya kedi sev.',
      icon: 'fa-heart'
    },
    {
      id: 'ach_bosphorus_prince',
      title: 'Boğaz\'ın Efendisi',
      desc: 'Reis ile Dostluk Lv.5 seviyesine ulaş.',
      icon: 'fa-anchor'
    }
  ]
};

window.GAME_DATA = GAME_DATA;
