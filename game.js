'use strict';

// Kampüs Patileri • Boğaziçi Pati Vakti - Profesyonel Oyun Motoru (v3)
// Güvenlik: XSS koruması (escapeHtml + DOM API), sıkı localStorage şema doğrulaması, sıfır inline handler
// Uyumluluk: Kampüs Patileri (kampus-theme, kampus_score, kampus_volunteer_name) ile tam senkronize

const STORAGE_KEYS = {
  player: 'boun_cat_player_v3',
  cats: 'boun_cat_cats_v3',
  legacyPlayer: 'boun_cat_player_v2',
  legacyCats: 'boun_cat_cats_v2',
  kampusTheme: 'kampus-theme',
  kampusScore: 'kampus_score',
  kampusVolunteer: 'kampus_volunteer_name'
};

// PWA Service Worker kaydı
if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
  window.addEventListener('load', () => {
    navigator.serviceWorker.register('./sw.js', { updateViaCache: 'none' }).catch(() => {});
  });
}

// Güvenlik yardımcıları
function escapeHtml(str) {
  return String(str ?? '')
    .replace(/&/g, '&amp;')
    .replace(/</g, '&lt;')
    .replace(/>/g, '&gt;')
    .replace(/"/g, '&quot;')
    .replace(/'/g, '&#39;');
}

function safeHexColor(color, fallback = '#f59e0b') {
  return typeof color === 'string' && /^#[0-9a-f]{3,6}$/i.test(color.trim())
    ? color.trim()
    : fallback;
}

function clamp(val, min, max) {
  const num = Number(val);
  if (!Number.isFinite(num)) return min;
  return Math.min(max, Math.max(min, num));
}

class BounCatGame {
  constructor() {
    this.data = window.GAME_DATA;
    this.sound = window.soundEngine;

    this.player = this.loadAndValidatePlayer();
    this.cats = this.loadAndValidateCats();

    this.activeCatId = null;
    this.activeToy = null;
    this.timeOfDay = 'sunset';
    this.isStudying = false;
    this.studyTimer = null;

    // Canvas & Retina / High-DPI
    this.canvas = null;
    this.ctx = null;
    this.dpr = 1;
    this.virtualWidth = 600;
    this.virtualHeight = 330;
    this.animFrameId = null;

    // Efektler
    this.particles = [];
    this.pawPrints = [];
    this.laserTrail = [];

    // Animasyon & Fizik
    this.catAnim = {
      breath: 0,
      worldTime: 0,
      tailAngle: 0,
      eyeBlink: 0,
      isEating: false,
      eatTimer: 0,
      isHissing: false,
      hissTimer: 0,
      shakeTimer: 0,
      lookAtX: 0,
      lookAtY: 0,
      targetLookX: 0,
      targetLookY: 0,
      pounceX: 0,
      pounceY: 0,
      targetPounceX: 0,
      targetPounceY: 0
    };

    this.pettingActive = false;
    this.lastPetPos = { x: 0, y: 0 };
    this.petCombo = 0;
    this.laserPos = { x: 0, y: 0, active: false };

    this.init();
  }

  init() {
    this.syncThemeButtonIcon();
    this.setupUI();
    this.bindEvents();
    this.updateHUD();
    this.changeLocation(this.player.currentLocation);
    this.startCanvasLoop();

    // Periyodik pasif döngü (20 saniyede bir)
    setInterval(() => this.passiveCatTick(), 20000);
  }

  // --- Güvenli Veri Yükleme & Şema Doğrulama ---
  createDefaultPlayer() {
    return {
      dept: 'cmpe',
      coins: 160,
      stress: 45,
      currentLocation: 'guney_cimler',
      inventory: {
        cheap_kibble: 4,
        gourmet_can: 2,
        chicken_plate: 1,
        tuna_stick: 3,
        catnip: 1,
        kitten_milk: 2,
        brush: 1,
        laser_toy: 1,
        camera_film: 4
      },
      visitedLocations: ['guney_cimler'],
      completedQuests: [],
      unlockedAchievements: [],
      album: [],
      purrSeconds: 0
    };
  }

  loadAndValidatePlayer() {
    const def = this.createDefaultPlayer();
    let raw = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.player) || localStorage.getItem(STORAGE_KEYS.legacyPlayer);
      if (saved) raw = JSON.parse(saved);
    } catch (e) {
      raw = null;
    }

    if (!raw || typeof raw !== 'object') return def;

    const validDepts = new Set(this.data.departments.map(d => d.id));
    const validLocs = new Set(Object.keys(this.data.locations));
    const validItems = new Set(Object.keys(this.data.items));
    const validQuests = new Set(this.data.quests.map(q => q.id));
    const validAchs = new Set(this.data.achievements.map(a => a.id));

    const inv = {};
    validItems.forEach(id => {
      const itemDef = this.data.items[id];
      const rawVal = raw.inventory && typeof raw.inventory === 'object' ? raw.inventory[id] : def.inventory[id];
      const qty = clamp(Math.floor(Number(rawVal) || 0), 0, itemDef.permanent ? 1 : 99);
      inv[id] = qty;
    });

    const visited = Array.isArray(raw.visitedLocations)
      ? [...new Set(raw.visitedLocations.filter(loc => validLocs.has(loc)))]
      : def.visitedLocations;
    if (visited.length === 0) visited.push('guney_cimler');

    const completedQuests = Array.isArray(raw.completedQuests)
      ? [...new Set(raw.completedQuests.filter(q => validQuests.has(q)))]
      : [];

    const unlockedAchievements = Array.isArray(raw.unlockedAchievements)
      ? [...new Set(raw.unlockedAchievements.filter(a => validAchs.has(a)))]
      : [];

    const album = Array.isArray(raw.album)
      ? raw.album.slice(0, 60).filter(p => p && typeof p === 'object').map(p => ({
        id: String(p.id || 'p_' + Date.now()).slice(0, 40),
        catId: String(p.catId || 'reis').slice(0, 30),
        catName: String(p.catName || 'Kedi').slice(0, 40),
        locationName: String(p.locationName || 'Boğaziçi').slice(0, 50),
        pose: String(p.pose || 'Güneşleniyor ☀️').slice(0, 80),
        time: String(p.time || '12:00').slice(0, 12),
        furColor: safeHexColor(p.furColor, '#f59e0b')
      }))
      : [];

    return {
      dept: validDepts.has(raw.dept) ? raw.dept : def.dept,
      coins: clamp(Math.floor(Number(raw.coins)), 0, 999999),
      stress: clamp(Number(raw.stress), 0, 100),
      currentLocation: validLocs.has(raw.currentLocation) ? raw.currentLocation : def.currentLocation,
      inventory: inv,
      visitedLocations: visited,
      completedQuests,
      unlockedAchievements,
      album,
      purrSeconds: clamp(Number(raw.purrSeconds) || 0, 0, 999999)
    };
  }

  loadAndValidateCats() {
    const base = JSON.parse(JSON.stringify(this.data.cats));
    let raw = null;
    try {
      const saved = localStorage.getItem(STORAGE_KEYS.cats) || localStorage.getItem(STORAGE_KEYS.legacyCats);
      if (saved) raw = JSON.parse(saved);
    } catch (e) {
      raw = null;
    }

    if (!raw || typeof raw !== 'object') return base;

    Object.keys(base).forEach(catId => {
      const savedCat = raw[catId];
      if (!savedCat || typeof savedCat !== 'object') return;
      base[catId].hunger = clamp(savedCat.hunger, 5, 100);
      base[catId].happiness = clamp(savedCat.happiness, 5, 100);
      base[catId].friendship = clamp(Math.floor(Number(savedCat.friendship) || 1), 1, 5);
      base[catId].friendshipXP = base[catId].friendship >= 5
        ? 100
        : clamp(Math.floor(Number(savedCat.friendshipXP) || 0), 0, 99);
    });

    return base;
  }

  savePlayerData() {
    try {
      localStorage.setItem(STORAGE_KEYS.player, JSON.stringify(this.player));
      localStorage.setItem(STORAGE_KEYS.cats, JSON.stringify(this.cats));
    } catch (e) {}
  }

  // Kampüs Patileri İyilik Puanı Köprüsü (kampus_score senkronizasyonu)
  getKampusScore() {
    try {
      const val = parseInt(localStorage.getItem(STORAGE_KEYS.kampusScore) || '0', 10);
      return Number.isFinite(val) && val >= 0 ? val : 0;
    } catch (e) {
      return 0;
    }
  }

  addKampusGoodnessPoints(delta) {
    if (!Number.isFinite(delta) || delta <= 0) return;
    try {
      const next = this.getKampusScore() + Math.floor(delta);
      localStorage.setItem(STORAGE_KEYS.kampusScore, String(next));
    } catch (e) {}
  }

  getVolunteerName() {
    try {
      const name = (localStorage.getItem(STORAGE_KEYS.kampusVolunteer) || '').trim();
      return name ? name.slice(0, 32) : '';
    } catch (e) {
      return '';
    }
  }

  triggerHaptic(type = 'light') {
    if (typeof navigator !== 'undefined' && typeof navigator.vibrate === 'function') {
      try {
        if (type === 'light') navigator.vibrate(10);
        else if (type === 'medium') navigator.vibrate(22);
        else if (type === 'warning') navigator.vibrate([35, 25, 35]);
        else if (type === 'success') navigator.vibrate([25, 35, 25, 45]);
      } catch (e) {}
    }
  }

  // --- Tema Yönetimi (Kampüs Patileri ile tam uyumlu) ---
  toggleTheme() {
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    const next = isDark ? 'light' : 'dark';
    document.documentElement.setAttribute('data-theme', next);
    try {
      localStorage.setItem(STORAGE_KEYS.kampusTheme, next);
    } catch (e) {}
    const meta = document.querySelector('meta[name="theme-color"]');
    if (meta) meta.setAttribute('content', next === 'dark' ? '#090e1a' : '#faf7f2');
    this.syncThemeButtonIcon();
    this.showToast(next === 'dark' ? 'Koyu Tema Açıldı' : 'Açık Tema Açıldı', 'Kampüs Patileri ile senkronize edildi.', 'fa-circle-half-stroke');
  }

  syncThemeButtonIcon() {
    const btn = document.getElementById('theme-toggle');
    if (!btn) return;
    const isDark = document.documentElement.getAttribute('data-theme') === 'dark';
    btn.innerHTML = isDark
      ? '<i class="fa-solid fa-sun" aria-hidden="true"></i>'
      : '<i class="fa-solid fa-moon" aria-hidden="true"></i>';
  }

  // --- UI Kurulumu ---
  setupUI() {
    this.canvas = document.getElementById('cat-stage-canvas');
    if (this.canvas) {
      this.ctx = this.canvas.getContext('2d');
      this.resizeCanvas();
      window.addEventListener('resize', () => this.resizeCanvas());
      window.addEventListener('orientationchange', () => setTimeout(() => this.resizeCanvas(), 220));
    }

    // Mekan sekmeleri (Üst Bar)
    const locTabsContainer = document.getElementById('location-tabs');
    if (locTabsContainer) {
      locTabsContainer.innerHTML = '';
      Object.values(this.data.locations).forEach(loc => {
        const btn = document.createElement('button');
        btn.type = 'button';
        btn.role = 'tab';
        btn.className = 'loc-tab-btn';
        btn.dataset.loc = loc.id;
        btn.setAttribute('aria-selected', String(loc.id === this.player.currentLocation));
        if (loc.id === this.player.currentLocation) btn.classList.add('active');
        btn.innerHTML = `<i class="fa-solid ${escapeHtml(loc.icon)}" aria-hidden="true"></i> <span>${escapeHtml(loc.name)}</span>`;
        btn.addEventListener('click', () => {
          this.triggerHaptic('light');
          this.changeLocation(loc.id);
        });
        locTabsContainer.appendChild(btn);
      });
    }

    // Mobil Mekan Listesi Modalı
    const mobileLocGrid = document.getElementById('mobile-locations-grid');
    if (mobileLocGrid) {
      mobileLocGrid.innerHTML = '';
      Object.values(this.data.locations).forEach(loc => {
        const item = document.createElement('button');
        item.type = 'button';
        item.className = 'mobile-loc-card';
        item.dataset.loc = loc.id;
        if (loc.id === this.player.currentLocation) item.classList.add('active');
        item.innerHTML = `
          <div class="m-loc-icon"><i class="fa-solid ${escapeHtml(loc.icon)}" aria-hidden="true"></i></div>
          <div class="m-loc-meta">
            <strong>${escapeHtml(loc.name)}</strong>
            <small>${escapeHtml(loc.sub)}</small>
          </div>
        `;
        item.addEventListener('click', () => {
          this.triggerHaptic('light');
          this.changeLocation(loc.id);
          this.closeAllModals();
        });
        mobileLocGrid.appendChild(item);
      });
    }

    // Bölüm Seçici & Gönüllü Adı
    const volunteerName = this.getVolunteerName();
    const bucardTitle = document.getElementById('bucard-student-name');
    if (bucardTitle && volunteerName) {
      bucardTitle.textContent = `${volunteerName} • BUCARD`;
    }

    const deptSelect = document.getElementById('dept-selector');
    if (deptSelect) {
      deptSelect.innerHTML = '';
      this.data.departments.forEach(d => {
        const opt = document.createElement('option');
        opt.value = d.id;
        opt.textContent = d.name;
        if (d.id === this.player.dept) opt.selected = true;
        deptSelect.appendChild(opt);
      });
      deptSelect.addEventListener('change', e => {
        this.triggerHaptic('light');
        const nextDept = this.data.departments.find(d => d.id === e.target.value);
        if (!nextDept) return;
        this.player.dept = nextDept.id;
        this.showToast(`Bölüm: ${nextDept.short}`, nextDept.perk, 'fa-graduation-cap');
        this.savePlayerData();
        this.updateHUD();
        this.renderMarket();
      });
    }

    this.renderMarket();
    this.renderQuests();
    this.renderAlbum();
  }

  resizeCanvas() {
    if (!this.canvas || !this.canvas.parentElement) return;
    const rect = this.canvas.parentElement.getBoundingClientRect();
    this.dpr = Math.min(window.devicePixelRatio || 1, 2.5);

    const w = Math.max(rect.width || 360, 280);
    const isMobile = window.innerWidth <= 600;
    const h = isMobile ? 280 : 330;

    this.virtualWidth = w;
    this.virtualHeight = h;

    this.canvas.width = Math.round(w * this.dpr);
    this.canvas.height = Math.round(h * this.dpr);
    this.canvas.style.width = `${w}px`;
    this.canvas.style.height = `${h}px`;

    if (this.ctx) {
      this.ctx.setTransform(this.dpr, 0, 0, this.dpr, 0, 0);
    }
  }

  // --- Modal Yardımcıları ---
  openModal(modalId) {
    this.closeAllModals();
    const modal = document.getElementById(modalId);
    if (!modal) return;
    modal.hidden = false;
    document.body.classList.add('modal-open');
  }

  closeAllModals() {
    document.querySelectorAll('.game-modal').forEach(m => {
      m.hidden = true;
    });
    document.body.classList.remove('modal-open');
  }

  bindEvents() {
    // Tema Değiştirme
    const themeBtn = document.getElementById('theme-toggle');
    if (themeBtn) {
      themeBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.toggleTheme();
      });
    }

    // Ses Kontrolü
    const soundBtn = document.getElementById('sound-toggle-btn');
    if (soundBtn) {
      soundBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        const muted = this.sound.toggleMute();
        soundBtn.innerHTML = muted
          ? '<i class="fa-solid fa-volume-xmark" aria-hidden="true"></i>'
          : '<i class="fa-solid fa-volume-high" aria-hidden="true"></i>';
        this.showToast(muted ? 'Sesler Kapatıldı' : 'Sesler Açıldı', '', 'fa-volume-high');
      });
    }

    // Lofi Müzik
    const bgmBtn = document.getElementById('bgm-toggle-btn');
    if (bgmBtn) {
      bgmBtn.addEventListener('click', () => {
        this.triggerHaptic('medium');
        if (this.sound.bgmPlaying) {
          this.sound.stopBgm();
          bgmBtn.classList.remove('playing');
          this.showToast('Kampüs Lofi Durduruldu', '', 'fa-pause');
        } else {
          this.sound.startBgm();
          bgmBtn.classList.add('playing');
          this.showToast('Kampüs Lofi Başlatıldı', 'Huzurlu Boğaziçi melodileri çalıyor...', 'fa-music');
        }
      });
    }

    // Sahne Saati (Gündüz / Gün Batımı / Gece)
    const timeBtn = document.getElementById('time-toggle-btn');
    if (timeBtn) {
      timeBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        const cycle = ['day', 'sunset', 'night'];
        const nextIdx = (cycle.indexOf(this.timeOfDay) + 1) % cycle.length;
        this.setTimeOfDay(cycle[nextIdx]);
      });
    }

    // Aksiyon Butonları
    const photoBtn = document.getElementById('btn-take-photo');
    if (photoBtn) photoBtn.addEventListener('click', () => this.takeCatPolaroid());

    const studyBtn = document.getElementById('btn-study-chill');
    if (studyBtn) studyBtn.addEventListener('click', () => this.toggleStudySession());

    const quickBrushBtn = document.getElementById('btn-quick-brush');
    if (quickBrushBtn) {
      quickBrushBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.useItemOnActiveCat('brush');
      });
    }

    const quickLaserBtn = document.getElementById('btn-quick-laser');
    if (quickLaserBtn) {
      quickLaserBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.useItemOnActiveCat('laser_toy');
      });
    }

    const clearToyBtn = document.getElementById('btn-clear-toy');
    if (clearToyBtn) {
      clearToyBtn.addEventListener('click', () => {
        this.activeToy = null;
        this.laserPos.active = false;
        this.catAnim.targetPounceX = 0;
        this.catAnim.targetPounceY = 0;
        this.updateToyUI();
        this.renderCatActionBar();
      });
    }

    // Modal Kapatma (Buton, Backdrop, ESC)
    document.querySelectorAll('.close-modal-btn').forEach(btn => {
      btn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.closeAllModals();
      });
    });

    document.querySelectorAll('.game-modal').forEach(m => {
      m.addEventListener('click', e => {
        if (e.target === m) {
          this.triggerHaptic('light');
          this.closeAllModals();
        }
      });
    });

    document.addEventListener('keydown', e => {
      if (e.key === 'Escape') this.closeAllModals();
    });

    // Masaüstü Menü Butonları
    const openMarketBtn = document.getElementById('btn-open-market');
    if (openMarketBtn) {
      openMarketBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.renderMarket();
        this.openModal('market-modal');
      });
    }

    const openAlbumBtn = document.getElementById('btn-open-album');
    if (openAlbumBtn) {
      openAlbumBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.renderAlbum();
        this.openModal('album-modal');
      });
    }

    const openQuestsBtn = document.getElementById('btn-open-quests');
    if (openQuestsBtn) {
      openQuestsBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.renderQuests();
        this.openModal('quests-modal');
      });
    }

    const openRulesBtn = document.getElementById('btn-open-rules');
    if (openRulesBtn) {
      openRulesBtn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.openModal('guide-modal');
      });
    }

    // İlerleme Sıfırlama (Rehber Modalı içi)
    const resetBtn = document.getElementById('btn-reset-save');
    if (resetBtn) {
      resetBtn.addEventListener('click', () => {
        if (!window.confirm('Oyun ilerlemeni (puanlar, dostluk seviyeleri ve albüm) sıfırlamak istediğine emin misin?')) return;
        try {
          localStorage.removeItem(STORAGE_KEYS.player);
          localStorage.removeItem(STORAGE_KEYS.cats);
          localStorage.removeItem(STORAGE_KEYS.legacyPlayer);
          localStorage.removeItem(STORAGE_KEYS.legacyCats);
        } catch (e) {}
        location.reload();
      });
    }

    // Mobil Alt Dock
    const mobileNavItems = document.querySelectorAll('.mobile-dock-btn');
    mobileNavItems.forEach(item => {
      item.addEventListener('click', () => {
        this.triggerHaptic('light');
        const action = item.dataset.action;
        mobileNavItems.forEach(i => i.classList.remove('active'));
        item.classList.add('active');

        if (action === 'locations') {
          this.openModal('locations-modal');
        } else if (action === 'market') {
          this.renderMarket();
          this.openModal('market-modal');
        } else if (action === 'album') {
          this.renderAlbum();
          this.openModal('album-modal');
        } else if (action === 'quests') {
          this.renderQuests();
          this.openModal('quests-modal');
        } else if (action === 'guide') {
          this.openModal('guide-modal');
        } else if (action === 'stage') {
          this.closeAllModals();
          const stageEl = document.getElementById('game-stage-wrapper');
          if (stageEl) stageEl.scrollIntoView({ behavior: 'smooth', block: 'center' });
        }
      });
    });

    // Canvas Mouse & Touch Etkileşimi
    if (this.canvas) {
      const getPos = e => {
        const rect = this.canvas.getBoundingClientRect();
        const clientX = e.touches && e.touches[0] ? e.touches[0].clientX : e.clientX;
        const clientY = e.touches && e.touches[0] ? e.touches[0].clientY : e.clientY;
        return {
          x: (clientX - rect.left) * (this.virtualWidth / rect.width),
          y: (clientY - rect.top) * (this.virtualHeight / rect.height)
        };
      };

      const startInteraction = e => {
        if (e.touches && e.touches.length > 1) return;
        if (e.cancelable) e.preventDefault();
        const pos = getPos(e);
        this.pettingActive = true;
        this.lastPetPos = pos;

        if (this.activeToy === 'laser_toy') {
          this.laserPos = { x: pos.x, y: pos.y, active: true };
          this.laserTrail.push({ x: pos.x, y: pos.y, alpha: 0.9 });
          this.catAnim.targetPounceX = clamp((pos.x - this.virtualWidth / 2) * 0.2, -55, 55);
          this.catAnim.targetPounceY = clamp((pos.y - (this.virtualHeight / 2 + 20)) * 0.14, -22, 22);
        } else {
          this.spawnPawPrint(pos.x, pos.y);
          this.handleCanvasInteract(pos.x, pos.y);
        }
      };

      const moveInteraction = e => {
        if (!this.pettingActive && this.activeToy !== 'laser_toy') return;
        if (e.cancelable) e.preventDefault();
        const pos = getPos(e);
        const dist = Math.hypot(pos.x - this.lastPetPos.x, pos.y - this.lastPetPos.y);

        this.catAnim.targetLookX = clamp((pos.x - this.virtualWidth / 2) * 0.04, -5, 5);
        this.catAnim.targetLookY = clamp((pos.y - (this.virtualHeight / 2 - 15)) * 0.04, -4, 4);

        if (this.activeToy === 'laser_toy') {
          this.laserPos = { x: pos.x, y: pos.y, active: true };
          this.laserTrail.push({ x: pos.x, y: pos.y, alpha: 0.9 });
          if (this.laserTrail.length > 12) this.laserTrail.shift();
          this.catAnim.targetPounceX = clamp((pos.x - this.virtualWidth / 2) * 0.2, -55, 55);
          this.catAnim.targetPounceY = clamp((pos.y - (this.virtualHeight / 2 + 20)) * 0.14, -22, 22);

          if (dist > 28) {
            this.lastPetPos = pos;
            const cat = this.cats[this.activeCatId];
            if (cat) {
              cat.happiness = clamp(cat.happiness + 0.6, 0, 100);
              this.player.stress = clamp(this.player.stress - 0.3, 0, 100);
              this.updateCatBars();
              this.updateHUD();
              this.checkAchievements();
            }
          }
        } else if (this.pettingActive && dist > 12) {
          this.handleCanvasInteract(pos.x, pos.y);
          this.lastPetPos = pos;
        }
      };

      const endInteraction = () => {
        this.pettingActive = false;
        if (!this.isStudying) this.sound.stopPurr();
        this.petCombo = 0;
        this.catAnim.targetLookX = 0;
        this.catAnim.targetLookY = 0;
        if (this.activeToy === 'laser_toy') {
          this.laserPos.active = false;
          this.catAnim.targetPounceX = 0;
          this.catAnim.targetPounceY = 0;
        }
      };

      this.canvas.addEventListener('mousedown', startInteraction);
      this.canvas.addEventListener('mousemove', moveInteraction);
      window.addEventListener('mouseup', endInteraction);

      this.canvas.addEventListener('touchstart', startInteraction, { passive: false });
      this.canvas.addEventListener('touchmove', moveInteraction, { passive: false });
      this.canvas.addEventListener('touchend', endInteraction, { passive: false });
      this.canvas.addEventListener('touchcancel', endInteraction, { passive: false });
    }
  }

  // --- Mekan Değiştirme ---
  changeLocation(locId) {
    const loc = this.data.locations[locId];
    if (!loc) return;

    this.player.currentLocation = locId;
    if (!this.player.visitedLocations.includes(locId)) {
      this.player.visitedLocations.push(locId);
    }

    // 6 mekanın tamamı gezildiğinde görevi tamamla
    if (this.player.visitedLocations.length >= Object.keys(this.data.locations).length) {
      this.completeQuest('q_all_locations');
    }

    document.querySelectorAll('.loc-tab-btn').forEach(btn => {
      const isAct = btn.dataset.loc === locId;
      btn.classList.toggle('active', isAct);
      btn.setAttribute('aria-selected', String(isAct));
    });
    document.querySelectorAll('.mobile-loc-card').forEach(c => {
      c.classList.toggle('active', c.dataset.loc === locId);
    });

    const titleEl = document.getElementById('current-location-title');
    const subEl = document.getElementById('current-location-sub');
    if (titleEl) titleEl.textContent = loc.name;
    if (subEl) subEl.textContent = loc.sub;

    this.renderLocationCatList(loc.cats);
    if (loc.cats.length > 0) {
      this.selectCat(loc.cats[0]);
    }

    if (locId === 'bogaz_manzara') this.sound.playShipHorn();
    else if (locId === 'guney_cimler') this.sound.playSeagull();

    this.savePlayerData();
    this.updateHUD();
  }

  renderLocationCatList(catIds) {
    const container = document.getElementById('location-cats-chips');
    if (!container) return;
    container.innerHTML = '';

    catIds.forEach(catId => {
      const cat = this.cats[catId];
      if (!cat) return;
      const chip = document.createElement('button');
      chip.type = 'button';
      chip.className = 'cat-selector-chip';
      chip.dataset.catId = cat.id;
      if (cat.id === this.activeCatId) chip.classList.add('selected');

      const iconColor = safeHexColor(cat.furColor, '#f59e0b');
      const iconTextColor = cat.id === 'pamuk' ? '#1c1917' : '#ffffff';
      chip.innerHTML = `
        <span class="cat-chip-icon" style="background:${iconColor};color:${iconTextColor}"><i class="fa-solid fa-cat" aria-hidden="true"></i></span>
        <div class="cat-chip-info">
          <strong>${escapeHtml(cat.name)}</strong>
          <small>${escapeHtml(cat.badge)}</small>
        </div>
      `;
      chip.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.selectCat(cat.id);
      });
      container.appendChild(chip);
    });
  }

  selectCat(catId) {
    const cat = this.cats[catId];
    if (!cat) return;
    this.activeCatId = catId;

    document.querySelectorAll('.cat-selector-chip').forEach(c => {
      c.classList.toggle('selected', c.dataset.catId === catId);
    });

    const nameEl = document.getElementById('active-cat-name');
    const titleEl = document.getElementById('active-cat-title');
    const buhayEl = document.getElementById('active-cat-buhay-text');
    const quoteEl = document.getElementById('active-cat-quote');
    const breedEl = document.getElementById('active-cat-breed');
    const favEl = document.getElementById('active-cat-fav');
    const tipEl = document.getElementById('active-cat-tip');
    const stageCatName = document.getElementById('stage-cat-name');

    if (nameEl) nameEl.textContent = cat.name;
    if (stageCatName) stageCatName.textContent = cat.name;
    if (titleEl) titleEl.textContent = cat.title;
    if (buhayEl) buhayEl.textContent = cat.buhayStatus;
    if (quoteEl) quoteEl.textContent = `"${cat.quote}"`;
    if (breedEl) breedEl.textContent = cat.breed;
    if (tipEl) tipEl.textContent = cat.sweetSpotLabel;

    if (favEl) {
      const foodItem = this.data.items[cat.favFood];
      favEl.textContent = foodItem ? foodItem.name : 'Yaş Mama';
    }

    this.updateFriendshipUI(cat);
    this.updateCatBars();
    this.updateToyUI();
    this.renderCatActionBar();

    this.sound.playMeow(cat.isKitten ? 'kitten' : 'normal');
  }

  updateFriendshipUI(cat) {
    if (!cat) return;
    const friendLvlEl = document.getElementById('cat-friendship-level');
    const stageCatLevel = document.getElementById('stage-cat-level');
    if (friendLvlEl) {
      friendLvlEl.textContent = cat.friendship >= 5
        ? 'Max Dostluk Lv.5 ★'
        : `Dostluk Lv.${cat.friendship} (${cat.friendshipXP}/100 XP)`;
    }
    if (stageCatLevel) {
      stageCatLevel.textContent = cat.friendship >= 5 ? 'Lv.5 ★' : `Lv.${cat.friendship}`;
    }
  }

  updateCatBars() {
    const cat = this.cats[this.activeCatId];
    if (!cat) return;

    const hPct = Math.round(clamp(cat.hunger, 0, 100));
    const hapPct = Math.round(clamp(cat.happiness, 0, 100));

    ['cat-hunger-bar', 'stage-hunger-bar'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${hPct}%`;
    });
    ['cat-happiness-bar', 'stage-happiness-bar'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.style.width = `${hapPct}%`;
    });
    ['cat-hunger-text', 'stage-hunger-text'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = `%${hPct}`;
    });
    ['cat-happiness-text', 'stage-happiness-text'].forEach(id => {
      const el = document.getElementById(id);
      if (el) el.textContent = `%${hapPct}`;
    });
  }

  updateToyUI() {
    const brushBtn = document.getElementById('btn-quick-brush');
    const laserBtn = document.getElementById('btn-quick-laser');
    const banner = document.getElementById('active-toy-banner');
    const bannerLabel = document.getElementById('active-toy-label');

    const hasBrush = (this.player.inventory.brush || 0) > 0;
    const hasLaser = (this.player.inventory.laser_toy || 0) > 0;

    if (brushBtn) {
      brushBtn.disabled = !hasBrush;
      brushBtn.classList.toggle('active-mode', this.activeToy === 'brush');
    }
    if (laserBtn) {
      laserBtn.disabled = !hasLaser;
      laserBtn.classList.toggle('active-mode', this.activeToy === 'laser_toy');
    }

    if (banner && bannerLabel) {
      if (this.activeToy && this.data.items[this.activeToy]) {
        banner.hidden = false;
        bannerLabel.textContent = `${this.data.items[this.activeToy].name} Aktif`;
      } else {
        banner.hidden = true;
      }
    }
  }

  renderCatActionBar() {
    const container = document.getElementById('cat-inventory-actions');
    if (!container) return;
    container.innerHTML = '';

    let hasItems = false;
    Object.entries(this.player.inventory).forEach(([itemId, qty]) => {
      if (qty <= 0) return;
      const item = this.data.items[itemId];
      if (!item || item.type === 'toy') return; // Oyuncaklar üst araç çubuğunda
      hasItems = true;

      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'item-action-pill';
      const bonusTxt = item.hungerValue ? ` • +%${item.hungerValue}` : '';
      btn.innerHTML = `
        <i class="fa-solid ${escapeHtml(item.icon)}" aria-hidden="true"></i>
        <div class="pill-meta">
          <span>${escapeHtml(item.name)}</span>
          <small>x${qty}${escapeHtml(bonusTxt)}</small>
        </div>
      `;
      btn.addEventListener('click', () => {
        this.triggerHaptic('light');
        this.useItemOnActiveCat(itemId);
      });
      container.appendChild(btn);
    });

    if (!hasItems) {
      container.innerHTML = `
        <div class="empty-inventory-note">
          <i class="fa-solid fa-store" aria-hidden="true"></i>
          <span>Çantanda mama kalmadı! Pet Shop'tan hemen yeni mama alabilirsin.</span>
        </div>
      `;
    }
  }

  useItemOnActiveCat(itemId) {
    const cat = this.cats[this.activeCatId];
    const item = this.data.items[itemId];
    if (!cat || !item) return;

    if ((this.player.inventory[itemId] || 0) <= 0) {
      this.triggerHaptic('warning');
      this.showToast('Bu eşyadan kalmadı!', 'Hisarüstü Pet Shop\'tan satın alabilirsin.', 'fa-circle-exclamation');
      return;
    }

    if (item.type === 'food') {
      this.feedCat(cat, item);
    } else if (item.type === 'toy') {
      this.toggleToy(item);
    } else if (item.type === 'tool' && itemId === 'camera_film') {
      this.takeCatPolaroid();
    }
  }

  feedCat(cat, item) {
    this.player.inventory[item.id]--;

    const isFavorite = cat.favFood === item.id;
    const isDisliked = cat.dislikedFood === item.id;

    let hungerGain = item.hungerValue || 20;
    let happyGain = item.happyValue || 15;
    let xpGain = 22;

    if (isFavorite) {
      hungerGain = Math.round(hungerGain * 1.45);
      happyGain += 25;
      xpGain += 28;
      this.triggerHaptic('success');
      this.showFloatingText(this.virtualWidth / 2, this.virtualHeight / 2 - 48, '⭐ FAVORİ MAMA! ⭐', '#fbbf24');
    } else if (isDisliked) {
      happyGain = -8;
      xpGain = 6;
      this.triggerHaptic('warning');
      this.showFloatingText(this.virtualWidth / 2, this.virtualHeight / 2 - 48, 'Bunu pek sevmedi...', '#f87171');
    } else {
      this.triggerHaptic('medium');
    }

    cat.hunger = clamp(cat.hunger + hungerGain, 0, 100);
    cat.happiness = clamp(cat.happiness + happyGain, 0, 100);

    // Mama kabı & yeme animasyonu
    this.catAnim.isEating = true;
    this.catAnim.eatTimer = 55;
    if (item.id === 'gourmet_can' || item.id === 'chicken_plate' || item.id === 'kitten_milk') {
      this.sound.playSlurp();
    } else {
      this.sound.playCrunch();
    }

    // Dostluk XP (Phil bölümü Reis ile 2x hızlı!)
    this.addFriendshipXP(cat, xpGain);

    // İyilik & Pati Puanı (CmpE bölümü Byte ile +%30!)
    let coinReward = isFavorite ? 25 : isDisliked ? 6 : 14;
    if (this.player.dept === 'cmpe' && cat.id === 'byte') {
      coinReward = Math.round(coinReward * 1.3);
    }
    this.player.coins += coinReward;
    this.addKampusGoodnessPoints(isFavorite ? 10 : 5);
    this.bumpScoreChip();
    this.sound.playCoin();

    this.player.stress = clamp(this.player.stress - 8, 0, 100);

    for (let i = 0; i < 8; i++) {
      this.spawnParticle(
        this.virtualWidth / 2 + (Math.random() - 0.5) * 70,
        this.virtualHeight / 2 + (Math.random() - 0.5) * 40,
        isDisliked ? 'note' : 'heart'
      );
    }

    // Görev kontrolleri
    this.completeQuest('q_first_feed');
    if (cat.id === 'reis' && item.id === 'gourmet_can') this.completeQuest('q_feed_reis');
    if (cat.id === 'piramit' && item.id === 'chicken_plate') this.completeQuest('q_dining_hall');
    this.checkAchievements();

    this.showToast(
      `${cat.name} beslendi!`,
      `+${coinReward} Puan kazandın • Tokluk: %${Math.round(cat.hunger)}`,
      'fa-bowl-food'
    );

    this.updateCatBars();
    this.renderCatActionBar();
    this.updateHUD();
    this.savePlayerData();
  }

  toggleToy(item) {
    if (this.activeToy === item.id) {
      this.activeToy = null;
      this.laserPos.active = false;
      this.catAnim.targetPounceX = 0;
      this.catAnim.targetPounceY = 0;
      this.showToast(`${item.name} bırakıldı`, '', item.icon);
    } else {
      this.activeToy = item.id;
      if (item.id === 'laser_toy') {
        this.showToast('Kırmızı Lazer Aktif!', 'Parmağını ekranda gezdirerek kediyi oynat.', 'fa-wand-magic-sparkles');
      } else if (item.id === 'brush') {
        this.showToast('Masaj Tarağı Hazır!', 'Kedinin üstünde gezdirerek mırlat.', 'fa-brush');
      }
    }
    this.updateToyUI();
    this.renderCatActionBar();
  }

  // --- Kaşıma ve Sevme Etkileşimi ---
  handleCanvasInteract(x, y) {
    const cat = this.cats[this.activeCatId];
    if (!cat) return;

    const cx = this.virtualWidth / 2;
    const cy = this.virtualHeight / 2 + 15;
    const dx = x - cx;
    const dy = y - cy;

    if (Math.abs(dx) > 125 || Math.abs(dy) > 108) return;

    // Masaj Tarağı aktifse
    if (this.activeToy === 'brush') {
      this.sound.startPurr();
      cat.happiness = clamp(cat.happiness + 0.65, 0, 100);
      const relief = this.player.dept === 'psy' ? 0.6 : 0.3;
      this.player.stress = clamp(this.player.stress - relief, 0, 100);
      this.player.purrSeconds += 0.25;
      this.triggerHaptic('light');
      this.spawnParticle(x, y, 'sparkle');
      this.updateCatBars();
      this.updateHUD();
      this.checkAchievements();
      return;
    }

    let hitSpot = 'body';
    if (dy < -30) hitSpot = 'ears';
    else if (dy > 44) hitSpot = 'belly';
    else if (Math.abs(dx) < 30 && dy > -14 && dy < 38) hitSpot = 'chin';
    else if (Math.abs(dx) > 36) hitSpot = 'cheeks';

    if (hitSpot === cat.biteSpot && Math.random() < 0.26) {
      this.sound.playHiss();
      this.triggerHaptic('warning');
      this.catAnim.isHissing = true;
      this.catAnim.hissTimer = 28;
      this.catAnim.shakeTimer = 14;
      cat.happiness = clamp(cat.happiness - 5, 5, 100);
      this.showFloatingText(x, y - 10, `TISSS! 😾 (${cat.biteSpotLabel})`, '#f87171');
      this.pettingActive = false;
      if (!this.isStudying) this.sound.stopPurr();
      this.updateCatBars();
      return;
    }

    const isSweet = hitSpot === cat.sweetSpot;
    this.petCombo++;

    if (this.petCombo % 4 === 0) {
      this.sound.startPurr();
      this.sound.playMeow('purr_chirp');
      this.triggerHaptic('light');

      const happyBoost = isSweet ? 3.5 : 1.5;
      cat.happiness = clamp(cat.happiness + happyBoost, 0, 100);

      const stressRelief = this.player.dept === 'psy' ? 4 : 2;
      this.player.stress = clamp(this.player.stress - stressRelief, 0, 100);
      this.player.purrSeconds += 1.5;

      this.addFriendshipXP(cat, isSweet ? 3 : 1);
      this.spawnParticle(x, y, isSweet ? 'heart' : 'note');
      this.updateCatBars();
      this.updateHUD();

      if (cat.id === 'prof_mirmir') {
        this.completeQuest('q_mirmir_study');
      }
      this.checkAchievements();
      this.savePlayerData();
    }
  }

  addFriendshipXP(cat, baseAmount) {
    if (cat.friendship >= 5) {
      cat.friendshipXP = 100;
      this.updateFriendshipUI(cat);
      return;
    }

    // Felsefe (Phil) yeteneği: Reis ile dostluk 2 kat hızlı!
    const multiplier = (this.player.dept === 'phil' && cat.id === 'reis') ? 2 : 1;
    cat.friendshipXP += Math.round(baseAmount * multiplier);

    while (cat.friendshipXP >= 100 && cat.friendship < 5) {
      cat.friendship++;
      cat.friendshipXP -= 100;
      this.sound.playSuccess();
      this.triggerHaptic('success');

      const scarfMsg = cat.friendship === 3
        ? ' 🧣 Özel Boğaziçi Atkısı açıldı!'
        : '';
      this.showToast(
        `🎉 DOSTLUK SEVİYESİ ATLADI!`,
        `${cat.name} ile artık Seviye ${cat.friendship} dostsunuz!${scarfMsg}`,
        'fa-trophy'
      );
      this.addKampusGoodnessPoints(15);
    }

    if (cat.friendship >= 5) {
      cat.friendshipXP = 100;
    }

    this.updateFriendshipUI(cat);
    this.checkAchievements();
  }

  // --- Polaroid Fotoğraf ---
  takeCatPolaroid() {
    const cat = this.cats[this.activeCatId];
    if (!cat) return;

    if ((this.player.inventory.camera_film || 0) <= 0) {
      this.triggerHaptic('warning');
      this.showToast('Polaroid Filmin Bitti!', 'Pet Shop\'tan yeni film paketi alabilirsin.', 'fa-camera');
      return;
    }

    this.player.inventory.camera_film--;
    this.triggerHaptic('medium');
    this.sound.playCameraSnap();

    const flashEl = document.getElementById('camera-flash-overlay');
    if (flashEl) {
      flashEl.classList.add('flash');
      setTimeout(() => flashEl.classList.remove('flash'), 420);
    }

    const loc = this.data.locations[this.player.currentLocation];
    const poses = [
      'Güneşlenirken yakalandı ☀️',
      'Kameraya tatlı pati uzattı 🐾',
      'Gözlerini kısıp Boğaz\'ı izliyor 🌊',
      'Kafasını yana yatırıp mırladı 😻',
      'Öğrencinin sırt çantasına çökmüş 🎒'
    ];
    const pose = poses[Math.floor(Math.random() * poses.length)];

    this.player.album.unshift({
      id: 'photo_' + Date.now(),
      catId: cat.id,
      catName: cat.name,
      locationName: loc ? loc.name : 'Boğaziçi',
      pose,
      time: new Date().toLocaleTimeString('tr-TR', { hour: '2-digit', minute: '2-digit' }),
      furColor: safeHexColor(cat.furColor, '#f59e0b')
    });
    if (this.player.album.length > 60) this.player.album.pop();

    this.player.coins += 35;
    this.addKampusGoodnessPoints(5);
    this.bumpScoreChip();

    // En az 3 farklı kedinin fotoğrafı çekildi mi kontrol et
    const uniquePhotographedCats = new Set(this.player.album.map(p => p.catId));
    if (uniquePhotographedCats.size >= 3) {
      this.completeQuest('q_photo_master');
    }

    this.showToast(
      '📸 Şipşak Fotoğraf Çekildi!',
      `${cat.name} Albüme eklendi (+35 Puan • ${uniquePhotographedCats.size}/3 farklı kedi)`,
      'fa-image'
    );

    this.updateHUD();
    this.renderCatActionBar();
    this.savePlayerData();
  }

  // --- Mırlamalı Ders Çalışma ---
  toggleStudySession() {
    const studyBtn = document.getElementById('btn-study-chill');
    this.triggerHaptic('medium');

    if (this.isStudying) {
      this.isStudying = false;
      if (this.studyTimer) {
        clearInterval(this.studyTimer);
        this.studyTimer = null;
      }
      if (studyBtn) {
        studyBtn.innerHTML = '<i class="fa-solid fa-graduation-cap" aria-hidden="true"></i> <span>Çalış</span>';
        studyBtn.classList.remove('studying');
      }
      this.sound.stopPurr();
      this.showToast('Ders Çalışma Tamamlandı!', 'Zihnin dinlendi, verimli bir seans oldu.', 'fa-check');
    } else {
      this.isStudying = true;
      if (studyBtn) {
        studyBtn.innerHTML = '<i class="fa-solid fa-circle-stop" aria-hidden="true"></i> <span>Bitir</span>';
        studyBtn.classList.add('studying');
      }
      this.sound.startPurr();
      this.showToast(
        'Mırlamalı Çalışma Başladı 📖',
        'Kedi mırlaması sınav stresini azaltır ve Pati Puanı kazandırır.',
        'fa-book-open'
      );

      this.studyTimer = setInterval(() => {
        if (!this.isStudying) return;
        const relief = this.player.dept === 'psy' ? 8 : 4;
        this.player.stress = clamp(this.player.stress - relief, 0, 100);
        this.player.coins += 4;
        this.player.purrSeconds += 3;
        this.updateHUD();
        this.spawnParticle(this.virtualWidth / 2, this.virtualHeight / 2 - 35, 'note');
        this.checkAchievements();
        this.savePlayerData();
      }, 3000);
    }
  }

  // --- Sahne Saati (UI temasından bağımsız!) ---
  setTimeOfDay(time) {
    this.timeOfDay = time;
    const btn = document.getElementById('time-toggle-btn');
    const labels = {
      day: { icon: 'fa-sun', text: 'Boğaziçi Güneşi' },
      sunset: { icon: 'fa-cloud-sun', text: 'Boğaz Gün Batımı' },
      night: { icon: 'fa-moon', text: 'Kütüphane Gecesi' }
    };
    const cur = labels[time] || labels.sunset;
    if (btn) {
      btn.innerHTML = `<i class="fa-solid ${cur.icon}" aria-hidden="true"></i>`;
      btn.title = `Sahne Saati: ${cur.text}`;
    }
    this.showToast(`Sahne: ${cur.text}`, '', cur.icon);
  }

  // --- Pasif Acıkma Döngüsü (MBG yeteneği destekli!) ---
  passiveCatTick() {
    // MBG öğrencisi: kediler %50 daha yavaş acıkır
    const hungerDrop = this.player.dept === 'mbg' ? 1.5 : 3;
    Object.values(this.cats).forEach(cat => {
      cat.hunger = clamp(cat.hunger - hungerDrop, 5, 100);
      if (cat.hunger < 25) {
        cat.happiness = clamp(cat.happiness - 2, 10, 100);
      }
    });
    this.updateCatBars();
    this.savePlayerData();
  }

  // --- Market (Hisarüstü Pet Shop) ---
  renderMarket() {
    const list = document.getElementById('market-item-list');
    const balanceEl = document.getElementById('market-player-balance');
    if (balanceEl) balanceEl.textContent = `${this.player.coins} Puan`;
    if (!list) return;

    list.innerHTML = '';
    const isEcon = this.player.dept === 'econ';

    Object.values(this.data.items).forEach(item => {
      let finalPrice = item.price;
      if (isEcon && item.type === 'food') {
        finalPrice = Math.round(item.price * 0.8);
      }

      const ownedPermanent = Boolean(item.permanent && (this.player.inventory[item.id] || 0) >= 1);
      const card = document.createElement('div');
      card.className = 'market-item-card';

      const econHtml = isEcon && item.type === 'food'
        ? '<span class="econ-tag">%20 Econ İndirimi</span>'
        : '';

      card.innerHTML = `
        <div class="m-icon"><i class="fa-solid ${escapeHtml(item.icon)}" aria-hidden="true"></i></div>
        <div class="m-details">
          <h4>${escapeHtml(item.name)}</h4>
          <p>${escapeHtml(item.desc)}</p>
          <div class="m-tags">
            ${econHtml}
            <span class="m-price"><i class="fa-solid fa-gem" aria-hidden="true"></i> ${finalPrice} Puan</span>
          </div>
        </div>
        <button class="buy-btn ${ownedPermanent ? 'owned-btn' : ''}" type="button" ${ownedPermanent || this.player.coins < finalPrice ? 'disabled' : ''}>
          ${ownedPermanent ? 'Sahipsin ✓' : 'Satın Al'}
        </button>
      `;

      const buyBtn = card.querySelector('.buy-btn');
      if (buyBtn && !ownedPermanent) {
        buyBtn.addEventListener('click', () => {
          if (this.player.coins < finalPrice) {
            this.triggerHaptic('warning');
            this.showToast('Yetersiz Puan!', 'Kedileri besleyip sevdikçe puan kazanırsın.', 'fa-xmark');
            return;
          }
          this.triggerHaptic('medium');
          this.player.coins -= finalPrice;
          const qtyToAdd = item.grantQty || 1;
          this.player.inventory[item.id] = item.permanent
            ? 1
            : clamp((this.player.inventory[item.id] || 0) + qtyToAdd, 0, 99);
          this.sound.playCoin();
          this.showToast(`Satın Alındı: ${item.name}`, 'Çantana eklendi.', 'fa-bag-shopping');
          this.renderMarket();
          this.updateToyUI();
          this.renderCatActionBar();
          this.updateHUD();
          this.savePlayerData();
        });
      }

      list.appendChild(card);
    });
  }

  // --- Görevler & Başarımlar (Kalıcı + İlerleme Göstergeli) ---
  getQuestProgressText(qId) {
    if (this.player.completedQuests.includes(qId)) return 'Tamamlandı ✓';
    if (qId === 'q_all_locations') {
      return `İlerleme: ${this.player.visitedLocations.length}/${Object.keys(this.data.locations).length} Mekan`;
    }
    if (qId === 'q_photo_master') {
      const unique = new Set(this.player.album.map(p => p.catId)).size;
      return `İlerleme: ${unique}/3 Farklı Kedi`;
    }
    return '';
  }

  renderQuests() {
    const questList = document.getElementById('quests-list-container');
    if (questList) {
      questList.innerHTML = '';
      this.data.quests.forEach(q => {
        const done = this.player.completedQuests.includes(q.id);
        const progress = this.getQuestProgressText(q.id);
        const card = document.createElement('div');
        card.className = `quest-card ${done ? 'done' : ''}`;
        card.innerHTML = `
          <div class="q-icon"><i class="fa-solid ${done ? 'fa-circle-check' : 'fa-circle-dot'}" aria-hidden="true"></i></div>
          <div class="q-content">
            <h4>${escapeHtml(q.title)}</h4>
            <p>${escapeHtml(q.desc)}</p>
            ${progress ? `<span class="q-progress">${escapeHtml(progress)}</span>` : ''}
          </div>
          <div class="q-reward"><i class="fa-solid fa-gem" aria-hidden="true"></i> +${q.reward}</div>
        `;
        questList.appendChild(card);
      });
    }

    const achList = document.getElementById('achievements-list-container');
    if (achList) {
      achList.innerHTML = '';
      this.data.achievements.forEach(a => {
        const unlocked = this.player.unlockedAchievements.includes(a.id);
        const card = document.createElement('div');
        card.className = `ach-card ${unlocked ? 'unlocked' : 'locked'}`;
        card.innerHTML = `
          <div class="a-icon"><i class="fa-solid ${escapeHtml(a.icon)}" aria-hidden="true"></i></div>
          <div class="a-content">
            <h4>${escapeHtml(a.title)}</h4>
            <p>${escapeHtml(a.desc)}</p>
          </div>
          <div class="a-badge">${unlocked ? 'Kazanıldı ✓' : 'Kilitli'}</div>
        `;
        achList.appendChild(card);
      });
    }
  }

  completeQuest(questId) {
    if (this.player.completedQuests.includes(questId)) return;
    const q = this.data.quests.find(item => item.id === questId);
    if (!q) return;

    this.player.completedQuests.push(questId);
    this.player.coins += q.reward;
    this.addKampusGoodnessPoints(15);
    this.bumpScoreChip();
    this.sound.playSuccess();
    this.triggerHaptic('success');
    this.showToast(`🌟 GÖREV TAMAMLANDI: ${q.title}!`, `+${q.reward} Puan kazandın!`, 'fa-award');
    this.updateHUD();
    this.savePlayerData();
  }

  checkAchievements() {
    // 1. Kedi Fısıldayıcısı (Herhangi bir kedi Lv.5)
    if (Object.values(this.cats).some(c => c.friendship >= 5)) {
      this.unlockAchievement('ach_cat_whisperer');
    }

    // 2. Güney Çim Klasiği (Fıstık & Pamuk %85+ mutlu)
    if (this.cats.fistik && this.cats.pamuk && this.cats.fistik.happiness >= 85 && this.cats.pamuk.happiness >= 85) {
      this.unlockAchievement('ach_boun_legend');
    }

    // 3. Mırlama Meditasyonu (30 sn mırlama)
    if (this.player.purrSeconds >= 30) {
      this.unlockAchievement('ach_purr_zen');
    }

    // 4. Boğaz'ın Efendisi (Reis Lv.5)
    if (this.cats.reis && this.cats.reis.friendship >= 5) {
      this.unlockAchievement('ach_bosphorus_prince');
    }
  }

  unlockAchievement(achId) {
    if (this.player.unlockedAchievements.includes(achId)) return;
    const a = this.data.achievements.find(item => item.id === achId);
    if (!a) return;

    this.player.unlockedAchievements.push(achId);
    this.player.coins += 50;
    this.addKampusGoodnessPoints(20);
    this.sound.playSuccess();
    this.triggerHaptic('success');
    this.showToast(`🏆 ROZET KAZANILDI: ${a.title}!`, `${a.desc} (+50 Puan)`, a.icon);
    this.updateHUD();
    this.savePlayerData();
  }

  // --- Polaroid Albüm ---
  renderAlbum() {
    const grid = document.getElementById('album-photo-grid');
    if (!grid) return;
    grid.innerHTML = '';

    if (this.player.album.length === 0) {
      grid.innerHTML = `
        <div class="empty-album-msg">
          <i class="fa-solid fa-camera" aria-hidden="true"></i>
          <p>Henüz hiç fotoğraf çekmedin! 'Şipşak' butonuna basarak Boğaziçi kedilerini yakala.</p>
        </div>
      `;
      return;
    }

    this.player.album.forEach(photo => {
      const color = safeHexColor(photo.furColor, '#f59e0b');
      const polaroid = document.createElement('div');
      polaroid.className = 'polaroid-card';
      polaroid.innerHTML = `
        <div class="polaroid-photo" style="background: radial-gradient(circle, ${color}44 0%, #1e293b 82%)">
          <div class="polaroid-cat-art">
            <i class="fa-solid fa-cat" style="color:${color}" aria-hidden="true"></i>
          </div>
          <span class="polaroid-loc">${escapeHtml(photo.locationName)}</span>
        </div>
        <div class="polaroid-caption">
          <strong>${escapeHtml(photo.catName)}</strong>
          <small>${escapeHtml(photo.pose)}</small>
          <time>${escapeHtml(photo.time)}</time>
        </div>
      `;
      grid.appendChild(polaroid);
    });
  }

  // --- HUD Güncelleme ---
  bumpScoreChip() {
    const chip = document.getElementById('hud-coins-chip');
    if (!chip) return;
    chip.classList.remove('bump');
    void chip.offsetWidth;
    chip.classList.add('bump');
    setTimeout(() => chip.classList.remove('bump'), 300);
  }

  updateHUD() {
    const coinEl = document.getElementById('hud-coins-val');
    const stressEl = document.getElementById('hud-stress-val');
    const stressFill = document.getElementById('hud-stress-bar-fill');
    const deptBadge = document.getElementById('hud-dept-badge');
    const deptPerk = document.getElementById('dept-perk-desc');
    const buhayScoreEl = document.getElementById('hud-buhay-score');

    if (coinEl) coinEl.textContent = `${this.player.coins} Puan`;
    if (stressEl) stressEl.textContent = `%${Math.round(this.player.stress)}`;
    if (stressFill) stressFill.style.width = `${Math.round(this.player.stress)}%`;
    if (buhayScoreEl) buhayScoreEl.textContent = `BUHAY: ${this.getKampusScore()}`;

    const d = this.data.departments.find(item => item.id === this.player.dept);
    if (d) {
      if (deptBadge) deptBadge.textContent = d.short;
      if (deptPerk) deptPerk.textContent = d.perk;
    }
  }

  showToast(title, desc = '', icon = 'fa-bell') {
    const container = document.getElementById('game-toast-container');
    if (!container) return;

    // En fazla 3 toast aynı anda ekranda olsun
    while (container.children.length >= 3) {
      container.firstElementChild.remove();
    }

    const toast = document.createElement('div');
    toast.className = 'boun-toast';
    toast.innerHTML = `
      <i class="fa-solid ${escapeHtml(icon)}" aria-hidden="true"></i>
      <div class="toast-body">
        <strong>${escapeHtml(title)}</strong>
        ${desc ? `<small>${escapeHtml(desc)}</small>` : ''}
      </div>
    `;

    container.appendChild(toast);
    setTimeout(() => toast.classList.add('visible'), 20);
    setTimeout(() => {
      toast.classList.remove('visible');
      setTimeout(() => toast.remove(), 350);
    }, 3400);
  }

  // --- Parçacıklar ---
  spawnParticle(x, y, type) {
    if (this.particles.length > 45) return;
    this.particles.push({
      x,
      y,
      vx: (Math.random() - 0.5) * 2.1,
      vy: -Math.random() * 1.9 - 1.1,
      alpha: 1,
      type,
      scale: 0.8 + Math.random() * 0.45
    });
  }

  spawnPawPrint(x, y) {
    if (this.pawPrints.length > 12) this.pawPrints.shift();
    this.pawPrints.push({ x, y, alpha: 0.85, size: 13 + Math.random() * 5 });
  }

  showFloatingText(x, y, text, color = '#fbbf24') {
    this.particles.push({
      x,
      y,
      vx: 0,
      vy: -1.1,
      alpha: 1,
      text,
      color,
      type: 'text',
      scale: 1
    });
  }

  // --- Animasyon Döngüsü ---
  startCanvasLoop() {
    let lastTime = performance.now();
    const loop = time => {
      const dt = Math.min((time - lastTime) / 1000, 0.08);
      lastTime = time;

      this.updateCanvasPhysics(dt);
      this.drawCanvas();

      this.animFrameId = requestAnimationFrame(loop);
    };
    this.animFrameId = requestAnimationFrame(loop);
  }

  updateCanvasPhysics(dt) {
    this.catAnim.worldTime += dt;
    this.catAnim.breath += dt * 2.2;
    this.catAnim.tailAngle = Math.sin(this.catAnim.breath * 0.8) * 0.28;

    // Yumuşak göz ve gövde takibi (lerp)
    const lerpSpeed = Math.min(1, dt * 8);
    this.catAnim.lookAtX += (this.catAnim.targetLookX - this.catAnim.lookAtX) * lerpSpeed;
    this.catAnim.lookAtY += (this.catAnim.targetLookY - this.catAnim.lookAtY) * lerpSpeed;
    this.catAnim.pounceX += (this.catAnim.targetPounceX - this.catAnim.pounceX) * lerpSpeed;
    this.catAnim.pounceY += (this.catAnim.targetPounceY - this.catAnim.pounceY) * lerpSpeed;

    this.catAnim.eyeBlink += dt;
    if (this.catAnim.eyeBlink > 4.8) this.catAnim.eyeBlink = 0;

    if (this.catAnim.isEating) {
      this.catAnim.eatTimer--;
      if (this.catAnim.eatTimer <= 0) this.catAnim.isEating = false;
    }

    if (this.catAnim.isHissing) {
      this.catAnim.hissTimer--;
      if (this.catAnim.hissTimer <= 0) this.catAnim.isHissing = false;
    }

    if (this.catAnim.shakeTimer > 0) this.catAnim.shakeTimer--;

    for (let i = this.particles.length - 1; i >= 0; i--) {
      const p = this.particles[i];
      p.x += p.vx;
      p.y += p.vy;
      p.alpha -= dt * 0.85;
      if (p.alpha <= 0) this.particles.splice(i, 1);
    }

    for (let i = this.pawPrints.length - 1; i >= 0; i--) {
      const pw = this.pawPrints[i];
      pw.alpha -= dt * 1.6;
      if (pw.alpha <= 0) this.pawPrints.splice(i, 1);
    }

    for (let i = this.laserTrail.length - 1; i >= 0; i--) {
      this.laserTrail[i].alpha -= dt * 3.5;
      if (this.laserTrail[i].alpha <= 0) this.laserTrail.splice(i, 1);
    }
  }

  // --- Ana Çizim ---
  drawCanvas() {
    if (!this.ctx || !this.canvas) return;
    const ctx = this.ctx;
    const w = this.virtualWidth;
    const h = this.virtualHeight;

    ctx.clearRect(0, 0, w, h);
    ctx.save();

    // Tıslama anında hafif ekran sarsıntısı
    if (this.catAnim.shakeTimer > 0) {
      const mag = (this.catAnim.shakeTimer / 14) * 4;
      ctx.translate((Math.random() - 0.5) * mag, (Math.random() - 0.5) * mag);
    }

    // 1. Kampüs Manzarası
    this.drawCampusScenery(ctx, w, h);

    const cat = this.cats[this.activeCatId];
    if (cat) {
      const kittenFactor = cat.isKitten ? 0.86 : 1;
      const scale = Math.min(w / 440, h / 320) * 0.94 * kittenFactor;
      const cx = w / 2 + this.catAnim.pounceX;
      const cy = h / 2 + (22 * scale) + this.catAnim.pounceY;

      // Zemin gölgesi
      ctx.save();
      ctx.beginPath();
      ctx.ellipse(cx, cy + (84 * scale), 102 * scale, 18 * scale, 0, 0, Math.PI * 2);
      ctx.fillStyle = 'rgba(0, 0, 0, 0.28)';
      ctx.fill();
      ctx.restore();

      // Kedi çizimi
      this.drawStylizedCat(ctx, cx, cy, cat, scale);

      // Mama yerken önünde mama kabı göster
      if (this.catAnim.isEating) {
        this.drawFoodBowl(ctx, cx, cy + 88 * scale, scale);
      }
    }

    // Lazer izi & noktası
    if (this.laserTrail.length > 0) {
      this.laserTrail.forEach(pt => {
        ctx.save();
        ctx.globalAlpha = Math.max(0, pt.alpha * 0.55);
        ctx.beginPath();
        ctx.arc(pt.x, pt.y, 4, 0, Math.PI * 2);
        ctx.fillStyle = '#ff0044';
        ctx.fill();
        ctx.restore();
      });
    }
    if (this.laserPos && this.laserPos.active) {
      ctx.save();
      ctx.beginPath();
      ctx.arc(this.laserPos.x, this.laserPos.y, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#ff0033';
      ctx.shadowColor = '#ff0055';
      ctx.shadowBlur = 14;
      ctx.fill();
      ctx.restore();
    }

    this.drawPawPrints(ctx);
    this.drawParticles(ctx);
    ctx.restore();
  }

  // --- Zenginleştirilmiş Boğaziçi Kampüs Manzaraları ---
  drawCampusScenery(ctx, w, h) {
    const locId = this.player.currentLocation;
    const time = this.timeOfDay;
    const wt = this.catAnim.worldTime;

    ctx.save();

    // Gökyüzü
    const sky = ctx.createLinearGradient(0, 0, 0, h);
    if (time === 'day') {
      sky.addColorStop(0, '#3b9be0');
      sky.addColorStop(0.55, '#9ad7f8');
      sky.addColorStop(1, '#dcfce7');
    } else if (time === 'sunset') {
      sky.addColorStop(0, '#2e1549');
      sky.addColorStop(0.42, '#8b2f6e');
      sky.addColorStop(0.72, '#ea6a47');
      sky.addColorStop(1, '#f7b267');
    } else {
      sky.addColorStop(0, '#040a17');
      sky.addColorStop(0.55, '#0d1b2a');
      sky.addColorStop(1, '#1b263b');
    }
    ctx.fillStyle = sky;
    ctx.fillRect(0, 0, w, h);

    // Yıldızlar / Ay / Güneş / Bulutlar (dış mekanlar)
    const isIndoor = locId === 'kutuphane' || locId === 'muhendislik_kare';
    if (!isIndoor) {
      if (time === 'night') {
        ctx.fillStyle = 'rgba(255, 255, 255, 0.8)';
        for (let i = 0; i < 18; i++) {
          const sx = (i * 53 + 17) % w;
          const sy = (i * 29 + 11) % (h * 0.42);
          const blink = Math.sin(wt * 2.5 + i) * 0.45 + 0.55;
          ctx.beginPath();
          ctx.arc(sx, sy, 1.3 * blink, 0, Math.PI * 2);
          ctx.fill();
        }
        ctx.beginPath();
        ctx.arc(w - 46, 44, 17, 0, Math.PI * 2);
        ctx.fillStyle = '#fef3c7';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(w - 53, 39, 15, 0, Math.PI * 2);
        ctx.fillStyle = '#060e1f';
        ctx.fill();
      } else {
        // Süzülen bulutlar
        ctx.fillStyle = time === 'sunset' ? 'rgba(255, 214, 175, 0.35)' : 'rgba(255, 255, 255, 0.65)';
        for (let c = 0; c < 3; c++) {
          const cx = ((wt * (6 + c * 3) + c * 190) % (w + 120)) - 60;
          const cy = 36 + c * 22;
          ctx.beginPath();
          ctx.ellipse(cx, cy, 32, 11, 0, 0, Math.PI * 2);
          ctx.ellipse(cx + 18, cy - 5, 22, 10, 0, 0, Math.PI * 2);
          ctx.fill();
        }
        if (time === 'sunset') {
          ctx.beginPath();
          ctx.arc(w * 0.78, h * 0.44, 26, 0, Math.PI * 2);
          ctx.fillStyle = 'rgba(255, 232, 150, 0.88)';
          ctx.shadowColor = '#f59e0b';
          ctx.shadowBlur = 24;
          ctx.fill();
          ctx.shadowBlur = 0;
        }
      }
    }

    if (locId === 'bogaz_manzara') {
      const waterY = h * 0.48;
      const waterGrad = ctx.createLinearGradient(0, waterY, 0, h);
      waterGrad.addColorStop(0, time === 'night' ? '#09162a' : time === 'sunset' ? '#31264e' : '#1d6fa5');
      waterGrad.addColorStop(1, time === 'night' ? '#050c18' : time === 'sunset' ? '#1e3a5f' : '#0f3f6b');
      ctx.fillStyle = waterGrad;
      ctx.fillRect(0, waterY, w, h - waterY);

      // Hareketli su parıltıları
      ctx.fillStyle = time === 'sunset' ? 'rgba(255, 200, 120, 0.35)' : 'rgba(255, 255, 255, 0.22)';
      for (let i = 0; i < 10; i++) {
        const rx = ((i * 73 + Math.sin(wt + i) * 14) % w);
        const ry = waterY + 12 + (i % 4) * 12;
        ctx.fillRect(rx, ry, 24 + (i % 3) * 10, 2);
      }

      // Karşı kıyı
      ctx.beginPath();
      ctx.moveTo(0, waterY);
      ctx.bezierCurveTo(w * 0.25, waterY - 14, w * 0.6, waterY - 22, w, waterY - 8);
      ctx.lineTo(w, waterY + 4);
      ctx.lineTo(0, waterY + 4);
      ctx.fillStyle = time === 'night' ? '#06101c' : time === 'sunset' ? '#4a2248' : '#2a4d69';
      ctx.fill();

      // Boğaziçi Köprüsü
      const bridgeX = w * 0.56;
      ctx.lineWidth = 1.6;
      ctx.strokeStyle = time === 'night' ? '#60a5fa' : 'rgba(255,255,255,0.55)';
      ctx.beginPath();
      ctx.moveTo(bridgeX - 42, waterY - 36); ctx.lineTo(bridgeX - 42, waterY + 2);
      ctx.moveTo(bridgeX + 42, waterY - 36); ctx.lineTo(bridgeX + 42, waterY + 2);
      ctx.moveTo(bridgeX - 85, waterY - 20);
      ctx.quadraticCurveTo(bridgeX, waterY - 8, bridgeX + 85, waterY - 20);
      ctx.stroke();

      // Uçan martılar
      ctx.strokeStyle = time === 'night' ? 'rgba(255,255,255,0.35)' : 'rgba(255,255,255,0.8)';
      ctx.lineWidth = 1.5;
      for (let b = 0; b < 2; b++) {
        const bx = ((wt * 18 + b * 140) % (w + 60)) - 30;
        const by = 46 + b * 24 + Math.sin(wt * 4 + b) * 4;
        const flap = Math.sin(wt * 7 + b) * 4;
        ctx.beginPath();
        ctx.moveTo(bx - 7, by + flap);
        ctx.quadraticCurveTo(bx - 3, by - 4, bx, by);
        ctx.quadraticCurveTo(bx + 3, by - 4, bx + 7, by + flap);
        ctx.stroke();
      }

      // Tarihi Taş Korkuluk Duvarı
      const wallY = h * 0.72;
      ctx.fillStyle = time === 'night' ? '#1e293b' : '#57606f';
      ctx.fillRect(0, wallY, w, h - wallY);
      ctx.strokeStyle = 'rgba(0,0,0,0.28)';
      ctx.lineWidth = 2;
      ctx.beginPath();
      ctx.moveTo(0, wallY + 18); ctx.lineTo(w, wallY + 18);
      for (let i = 0; i < w; i += 68) {
        ctx.moveTo(i, wallY); ctx.lineTo(i, wallY + 18);
        ctx.moveTo(i + 34, wallY + 18); ctx.lineTo(i + 34, h);
      }
      ctx.stroke();

    } else if (locId === 'guney_cimler') {
      const hillY = h * 0.54;
      ctx.beginPath();
      ctx.moveTo(0, hillY);
      ctx.quadraticCurveTo(w * 0.35, hillY - 24, w, hillY - 8);
      ctx.lineTo(w, h); ctx.lineTo(0, h);
      ctx.fillStyle = time === 'night' ? '#0d2818' : time === 'sunset' ? '#2d4a22' : '#4a7c34';
      ctx.fill();

      ctx.beginPath();
      ctx.moveTo(0, hillY + 18);
      ctx.quadraticCurveTo(w * 0.6, hillY + 4, w, hillY + 26);
      ctx.lineTo(w, h); ctx.lineTo(0, h);
      ctx.fillStyle = time === 'night' ? '#143b20' : time === 'sunset' ? '#3d6e2c' : '#65a343';
      ctx.fill();

      // Albert Long Hall Saat Kulesi silüeti
      const towerX = w * 0.16;
      ctx.fillStyle = time === 'night' ? '#0a1f14' : 'rgba(30, 50, 38, 0.72)';
      ctx.fillRect(towerX - 18, hillY - 54, 36, 54);
      ctx.beginPath();
      ctx.moveTo(towerX - 22, hillY - 54);
      ctx.lineTo(towerX, hillY - 78);
      ctx.lineTo(towerX + 22, hillY - 54);
      ctx.fill();
      // Saat kadranı
      ctx.beginPath();
      ctx.arc(towerX, hillY - 36, 6, 0, Math.PI * 2);
      ctx.fillStyle = '#fef3c7';
      ctx.fill();

    } else if (locId === 'kutuphane') {
      const deskY = h * 0.68;
      ctx.fillStyle = time === 'night' ? '#14100d' : '#2d2018';
      ctx.fillRect(0, 0, w, deskY);

      const colors = ['#991b1b', '#1e40af', '#b45309', '#166534', '#d97706'];
      for (let i = 10; i < w - 16; i += 18) {
        ctx.fillStyle = colors[Math.floor(i / 18) % colors.length];
        const bh = 54 + (i % 26);
        ctx.fillRect(i, deskY - bh - 6, 14, bh);
      }

      ctx.fillStyle = time === 'night' ? '#241811' : '#4a2e1d';
      ctx.fillRect(0, deskY, w, h - deskY);

      const lampX = w * 0.82;
      const coneGrad = ctx.createRadialGradient(lampX, deskY - 26, 8, lampX, deskY + 12, 118);
      coneGrad.addColorStop(0, 'rgba(254, 240, 138, 0.45)');
      coneGrad.addColorStop(1, 'rgba(254, 240, 138, 0)');
      ctx.fillStyle = coneGrad;
      ctx.beginPath();
      ctx.arc(lampX, deskY, 120, 0, Math.PI * 2);
      ctx.fill();

    } else if (locId === 'kuzey_yemekhane') {
      const plazaY = h * 0.62;
      ctx.fillStyle = time === 'night' ? '#111827' : '#334155';
      ctx.fillRect(0, 0, w, plazaY);
      ctx.strokeStyle = 'rgba(255,255,255,0.24)';
      ctx.lineWidth = 1.5;
      for (let x = 14; x < w; x += 34) {
        for (let y = 16; y < plazaY - 18; y += 28) {
          ctx.strokeRect(x, y, 22, 18);
        }
      }
      ctx.fillStyle = time === 'night' ? '#1f2937' : '#64748b';
      ctx.fillRect(0, plazaY, w, h - plazaY);

    } else if (locId === 'mafm') {
      // Mithat Alam Film Merkezi — Kırmızı sinema koltukları ve perde ışığı
      const floorY = h * 0.66;
      ctx.fillStyle = time === 'night' ? '#1a0b1e' : '#2d1436';
      ctx.fillRect(0, 0, w, floorY);

      // Projektör ışık huzmesi
      const projGrad = ctx.createLinearGradient(w * 0.5, 0, w * 0.5, floorY);
      projGrad.addColorStop(0, 'rgba(255, 240, 200, 0.25)');
      projGrad.addColorStop(1, 'rgba(255, 240, 200, 0)');
      ctx.fillStyle = projGrad;
      ctx.beginPath();
      ctx.moveTo(w * 0.45, 0);
      ctx.lineTo(w * 0.15, floorY);
      ctx.lineTo(w * 0.85, floorY);
      ctx.lineTo(w * 0.55, 0);
      ctx.fill();

      // Kırmızı kadife sinema koltukları
      ctx.fillStyle = '#9f1239';
      for (let sx = 24; sx < w - 20; sx += 58) {
        ctx.beginPath();
        ctx.roundRect(sx, floorY - 26, 44, 30, 8);
        ctx.fill();
      }
      ctx.fillStyle = '#1f1224';
      ctx.fillRect(0, floorY, w, h - floorY);

    } else {
      // Kare Blok / Mühendislik — Sunucu kabinleri ve yanıp sönen LED'ler
      const deskY = h * 0.68;
      ctx.fillStyle = '#0f172a';
      ctx.fillRect(0, 0, w, deskY);

      // Sunucu rafları & LED'ler
      for (let rx = 20; rx < w - 40; rx += 95) {
        ctx.fillStyle = '#1e293b';
        ctx.fillRect(rx, 24, 72, deskY - 30);
        for (let ly = 36; ly < deskY - 20; ly += 16) {
          const on = Math.sin(wt * 4 + rx + ly) > 0;
          ctx.fillStyle = on ? '#10b981' : '#38bdf8';
          ctx.fillRect(rx + 10, ly, 6, 4);
          ctx.fillStyle = 'rgba(255,255,255,0.12)';
          ctx.fillRect(rx + 22, ly, 38, 4);
        }
      }
      ctx.fillStyle = '#1e293b';
      ctx.fillRect(0, deskY, w, h - deskY);
    }

    ctx.restore();
  }

  drawFoodBowl(ctx, x, y, scale) {
    ctx.save();
    ctx.translate(x, y);
    ctx.scale(scale, scale);

    // Kase gövdesi
    ctx.beginPath();
    ctx.moveTo(-28, -4);
    ctx.lineTo(28, -4);
    ctx.lineTo(22, 14);
    ctx.lineTo(-22, 14);
    ctx.closePath();
    ctx.fillStyle = '#ff8c42';
    ctx.fill();

    // Mama taneleri
    ctx.beginPath();
    ctx.ellipse(0, -4, 24, 7, 0, 0, Math.PI * 2);
    ctx.fillStyle = '#92400e';
    ctx.fill();

    ctx.restore();
  }

  // --- Karakteristik Kedi Çizimi ---
  drawStylizedCat(ctx, cx, cy, cat, scale) {
    const breath = Math.sin(this.catAnim.breath) * 2.8;
    const furColor = safeHexColor(cat.furColor, '#f59e0b');

    ctx.save();
    ctx.translate(cx, cy);
    ctx.scale(scale, scale);

    // 1. KUYRUK
    ctx.save();
    ctx.translate(-68, 50);
    ctx.rotate(-0.35 + this.catAnim.tailAngle);
    ctx.beginPath();
    ctx.moveTo(0, 0);
    ctx.bezierCurveTo(-45, -20, -65, -75, -30, -95);
    ctx.bezierCurveTo(-15, -105, -2, -90, -10, -70);
    ctx.bezierCurveTo(-25, -45, -20, -15, 0, 0);
    ctx.fillStyle = furColor;
    ctx.fill();

    ctx.beginPath();
    ctx.arc(-22, -88, 12, 0, Math.PI * 2);
    ctx.fillStyle = (cat.id === 'pamuk' || cat.id === 'prof_mirmir' || cat.id === 'fistik') ? '#ffffff' : furColor;
    ctx.fill();
    ctx.restore();

    // 2. GÖVDE
    ctx.save();
    ctx.beginPath();
    ctx.ellipse(0, 36 + breath * 0.5, 82, 62 + breath * 0.5, 0, 0, Math.PI * 2);
    ctx.fillStyle = furColor;
    ctx.fill();

    if (cat.id === 'piramit') {
      ctx.beginPath();
      ctx.ellipse(-38, 25, 25, 20, 0.4, 0, Math.PI * 2);
      ctx.fillStyle = '#2c1810';
      ctx.fill();
      ctx.beginPath();
      ctx.ellipse(35, 45, 28, 22, -0.3, 0, Math.PI * 2);
      ctx.fillStyle = '#ea580c';
      ctx.fill();
    }

    // Göğüs önlüğü
    ctx.beginPath();
    ctx.ellipse(0, 42, 48, 42, 0, 0, Math.PI * 2);
    ctx.fillStyle = (cat.id === 'prof_mirmir' || cat.id === 'reis' || cat.id === 'pamuk' || cat.id === 'fistik') ? '#ffffff' : '#fbe6cf';
    ctx.fill();

    if (cat.id === 'reis' || cat.id === 'byte') {
      ctx.lineWidth = 3;
      ctx.strokeStyle = cat.id === 'reis' ? '#b85608' : '#334155';
      ctx.beginPath();
      ctx.moveTo(-60, 20); ctx.lineTo(-40, 25);
      ctx.moveTo(-65, 38); ctx.lineTo(-42, 40);
      ctx.moveTo(60, 20); ctx.lineTo(40, 25);
      ctx.moveTo(65, 38); ctx.lineTo(42, 40);
      ctx.stroke();
    }
    ctx.restore();

    // 3. ÖN PATİLER
    ctx.save();
    const pawColor = (cat.id === 'prof_mirmir' || cat.id === 'pamuk') ? '#ffffff' : furColor;
    ctx.beginPath();
    ctx.ellipse(-34, 86, 16, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = pawColor;
    ctx.fill();

    ctx.beginPath();
    ctx.ellipse(34, 86, 16, 13, 0, 0, Math.PI * 2);
    ctx.fillStyle = pawColor;
    ctx.fill();
    ctx.restore();

    // Dostluk Lv.3+ Özel Boğaziçi Atkısı!
    if (cat.friendship >= 3) {
      ctx.save();
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.roundRect(-42, 4 + breath * 0.5, 84, 15, 7);
      ctx.fill();
      // Beyaz şerit
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(-36, 9 + breath * 0.5, 72, 4);
      // Sarkan atkı ucu
      ctx.fillStyle = '#1d4ed8';
      ctx.beginPath();
      ctx.roundRect(14, 14 + breath * 0.5, 16, 28, 5);
      ctx.fill();
      ctx.fillStyle = '#ffffff';
      ctx.fillRect(14, 32 + breath * 0.5, 16, 4);
      ctx.restore();
    }

    // 4. BAŞ & YÜZ
    ctx.save();
    ctx.translate(0, -32 + breath);

    const earAngle = this.catAnim.isHissing ? 0.35 : 0;

    // Sol Kulak
    ctx.save();
    ctx.rotate(-earAngle);
    ctx.beginPath();
    ctx.moveTo(-54, -28);
    ctx.lineTo(-80, -90);
    ctx.lineTo(-22, -52);
    ctx.fillStyle = furColor;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(-48, -32);
    ctx.lineTo(-72, -82);
    ctx.lineTo(-26, -48);
    ctx.fillStyle = '#ffb8c0';
    ctx.fill();
    ctx.restore();

    // Sağ Kulak
    ctx.save();
    ctx.rotate(earAngle);
    ctx.beginPath();
    ctx.moveTo(54, -28);
    ctx.lineTo(80, -90);
    ctx.lineTo(22, -52);
    ctx.fillStyle = furColor;
    ctx.fill();
    ctx.beginPath();
    ctx.moveTo(48, -32);
    ctx.lineTo(72, -82);
    ctx.lineTo(26, -48);
    ctx.fillStyle = '#ffb8c0';
    ctx.fill();
    ctx.restore();

    // Kafa
    ctx.beginPath();
    ctx.ellipse(0, -18, 65, 54, 0, 0, Math.PI * 2);
    ctx.fillStyle = furColor;
    ctx.fill();

    // Yanaklar
    ctx.beginPath();
    ctx.ellipse(-22, -6, 25, 20, -0.2, 0, Math.PI * 2);
    ctx.ellipse(22, -6, 25, 20, 0.2, 0, Math.PI * 2);
    ctx.fillStyle = (cat.id === 'prof_mirmir' || cat.id === 'pamuk') ? '#ffffff' : '#fff3e6';
    ctx.fill();

    // Yanak allığı
    ctx.beginPath();
    ctx.arc(-36, -8, 8, 0, Math.PI * 2);
    ctx.arc(36, -8, 8, 0, Math.PI * 2);
    ctx.fillStyle = 'rgba(255, 130, 150, 0.35)';
    ctx.fill();

    // GÖZLER
    const isBlinking = this.catAnim.eyeBlink > 4.62;
    const isHappy = (cat.happiness >= 78 || this.pettingActive) && !this.catAnim.isHissing;

    if (isBlinking || isHappy) {
      ctx.lineWidth = 3.5;
      ctx.strokeStyle = cat.id === 'golge' ? '#ffffff' : '#2d3748';
      ctx.beginPath();
      ctx.arc(-24, -22, 11, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();

      ctx.beginPath();
      ctx.arc(24, -22, 11, 0.15 * Math.PI, 0.85 * Math.PI, false);
      ctx.stroke();
    } else {
      let eyeColorL = '#f59e0b';
      let eyeColorR = '#f59e0b';

      if (cat.id === 'golge') { eyeColorL = '#10b981'; eyeColorR = '#10b981'; }
      else if (cat.id === 'reis') { eyeColorL = '#ea580c'; eyeColorR = '#ea580c'; }
      else if (cat.id === 'pamuk') { eyeColorL = '#38bdf8'; eyeColorR = '#f59e0b'; }
      else if (cat.id === 'byte') { eyeColorL = '#06b6d4'; eyeColorR = '#06b6d4'; }

      const lx = this.catAnim.lookAtX;
      const ly = this.catAnim.lookAtY;

      [[-24, eyeColorL], [24, eyeColorR]].forEach(([ex, eCol]) => {
        ctx.beginPath();
        ctx.ellipse(ex, -22, 12, 14, 0, 0, Math.PI * 2);
        ctx.fillStyle = eCol;
        ctx.fill();
        ctx.beginPath();
        ctx.ellipse(ex + lx, -22 + ly, 4.5, 11, 0, 0, Math.PI * 2);
        ctx.fillStyle = '#111111';
        ctx.fill();
        ctx.beginPath();
        ctx.arc(ex + 2 + lx * 0.5, -26 + ly * 0.5, 3.2, 0, Math.PI * 2);
        ctx.fillStyle = '#ffffff';
        ctx.fill();
      });
    }

    // BURUN & AĞIZ
    ctx.beginPath();
    ctx.moveTo(-5, -10);
    ctx.lineTo(5, -10);
    ctx.lineTo(0, -4);
    ctx.closePath();
    ctx.fillStyle = cat.id === 'golge' ? '#475569' : '#f472b6';
    ctx.fill();

    ctx.lineWidth = 2.4;
    ctx.strokeStyle = '#444444';
    ctx.beginPath();
    ctx.moveTo(0, -4);
    ctx.lineTo(0, 0);
    if (this.catAnim.isEating && Math.sin(this.catAnim.worldTime * 16) > 0) {
      ctx.arc(0, 4, 5.5, 0, Math.PI * 2);
      ctx.fillStyle = '#f43f5e';
      ctx.fill();
    } else {
      ctx.moveTo(-9, 4);
      ctx.quadraticCurveTo(-4, 7, 0, 0);
      ctx.quadraticCurveTo(4, 7, 9, 4);
    }
    ctx.stroke();

    // Bıyıklar
    ctx.lineWidth = 1.6;
    ctx.strokeStyle = cat.id === 'golge' ? 'rgba(255,255,255,0.68)' : 'rgba(255,255,255,0.9)';
    ctx.beginPath();
    ctx.moveTo(-26, -5); ctx.lineTo(-60, -10);
    ctx.moveTo(-26, -1); ctx.lineTo(-65, 2);
    ctx.moveTo(-26, 3); ctx.lineTo(-58, 14);
    ctx.moveTo(26, -5); ctx.lineTo(60, -10);
    ctx.moveTo(26, -1); ctx.lineTo(65, 2);
    ctx.moveTo(26, 3); ctx.lineTo(58, 14);
    ctx.stroke();

    // Prof. Mırmır Altın Kütüphane Gözlüğü
    if (cat.id === 'prof_mirmir') {
      ctx.lineWidth = 2.4;
      ctx.strokeStyle = '#d4af37';
      ctx.beginPath();
      ctx.arc(-24, -22, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(24, -22, 16, 0, Math.PI * 2);
      ctx.stroke();
      ctx.beginPath();
      ctx.moveTo(-8, -22); ctx.lineTo(8, -22);
      ctx.stroke();
    }

    // Piramit Kırmızı Çanlı Tasma
    if (cat.id === 'piramit' && cat.friendship < 3) {
      ctx.lineWidth = 4;
      ctx.strokeStyle = '#ef4444';
      ctx.beginPath();
      ctx.arc(0, 15, 34, 0.25 * Math.PI, 0.75 * Math.PI);
      ctx.stroke();
      ctx.beginPath();
      ctx.arc(0, 46, 5, 0, Math.PI * 2);
      ctx.fillStyle = '#fbbf24';
      ctx.fill();
    }

    ctx.restore();
    ctx.restore();
  }

  drawPawPrints(ctx) {
    this.pawPrints.forEach(pw => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, pw.alpha);
      ctx.fillStyle = 'rgba(255, 140, 66, 0.75)';

      ctx.beginPath();
      ctx.ellipse(pw.x, pw.y, pw.size * 0.7, pw.size * 0.55, 0, 0, Math.PI * 2);
      ctx.fill();

      [
        [-pw.size * 0.6, -pw.size * 0.5],
        [-pw.size * 0.2, -pw.size * 0.8],
        [pw.size * 0.2, -pw.size * 0.8],
        [pw.size * 0.6, -pw.size * 0.5]
      ].forEach(([ox, oy]) => {
        ctx.beginPath();
        ctx.arc(pw.x + ox, pw.y + oy, pw.size * 0.22, 0, Math.PI * 2);
        ctx.fill();
      });

      ctx.restore();
    });
  }

  drawParticles(ctx) {
    this.particles.forEach(p => {
      ctx.save();
      ctx.globalAlpha = Math.max(0, p.alpha);

      if (p.type === 'heart') {
        ctx.font = `${20 * p.scale}px sans-serif`;
        ctx.fillText('❤️', p.x, p.y);
      } else if (p.type === 'sparkle') {
        ctx.font = `${18 * p.scale}px sans-serif`;
        ctx.fillText('✨', p.x, p.y);
      } else if (p.type === 'note') {
        ctx.font = `${18 * p.scale}px sans-serif`;
        ctx.fillText('🎵', p.x, p.y);
      } else if (p.type === 'text') {
        ctx.fillStyle = p.color;
        ctx.font = 'bold 14px Outfit, sans-serif';
        ctx.textAlign = 'center';
        ctx.shadowColor = '#000000';
        ctx.shadowBlur = 6;
        ctx.fillText(p.text, p.x, p.y);
      }

      ctx.restore();
    });
  }
}

window.addEventListener('DOMContentLoaded', () => {
  window.bounGame = new BounCatGame();
});
