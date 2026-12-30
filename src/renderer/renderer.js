// Renderer Controller — Quản lý 1–8 tab <webview partition="persist:tab_N">, JSON tài khoản, AutoPilot v622 & Cập nhật
(async function () {
  const GAME_DATA = window.VLM_GAME_DATA;
  const GAME_URL = GAME_DATA.GAME_URL;

  let config = null;
  let injectBundle = '';
  let webviewPreloadUrl = '';
  let activeSingleIndex = 0;
  let selectedTabIndex = 0;
  let activeAutoModalTab = 0;
  const webviewMap = new Map(); // tabIndex -> <webview>
  const telemetryMap = new Map(); // tabIndex -> last telemetry
  const tabPowered = Array(4).fill(false); // Mặc định tắt (chờ Bật Tab / Bật tất cả bên ngoài)
  const tabStartTimers = new Map();
  const tabMaintTimers = new Map();
  const tabStopping = new Set();
  const tabStopCleanups = new Map();
  const MAINT_RETRY_MS = 45000;
  const sessionLogs = [];
  const lastTabActionSeen = new Map();
  const recordSessionLog = (tabIdx, msg) => {
    const clean = String(msg || '').trim();
    if (!clean) return;
    if (lastTabActionSeen.get(tabIdx) === clean) return;
    lastTabActionSeen.set(tabIdx, clean);
    const t = new Date().toLocaleTimeString('vi-VN', { hour12: false });
    sessionLogs.unshift({ tabIdx, time: t, msg: clean });
    if (sessionLogs.length > 200) sessionLogs.length = 200;
  };

  // DOM refs
  const tabCountSelect = document.getElementById('tabCountSelect');
  const layoutGroup = document.getElementById('layoutGroup');
  const fpsGroup = document.getElementById('fpsGroup');
  const viewModeSelect = document.getElementById('viewModeSelect');
  const toggleAllAutoBtn = document.getElementById('toggleAllAutoBtn');
  const openAutoConfigBtn = document.getElementById('openAutoConfigBtn');
  const singleTabBar = document.getElementById('singleTabBar');
  const webviewGrid = document.getElementById('webviewGrid');
  const appVersionBadge = document.getElementById('appVersionBadge');

  // Modals
  const accountsModal = document.getElementById('accountsModal');
  const accountsTableWrap = document.getElementById('accountsTableWrap');
  const autoModal = document.getElementById('autoModal');
  const updateModal = document.getElementById('updateModal');

  // Tuỳ Chọn modal controls
  const apTabStrip = document.getElementById('apTabStrip');
  const apEnabled = document.getElementById('apEnabled');
  const apUltraLight = document.getElementById('apUltraLight');
  const apStealth = document.getElementById('apStealth');
  const apEnsureCombat = document.getElementById('apEnsureCombat');
  const apAutoSell = document.getElementById('apAutoSell');
  const apAntiLagCorner = document.getElementById('apAntiLagCorner');
  const apDisableGpu = document.getElementById('apDisableGpu');
  const apAntiLagDelaySec = document.getElementById('apAntiLagDelaySec');
  const apIdleSec = document.getElementById('apIdleSec');
  const apZoomRange = document.getElementById('apZoomRange');
  const apZoomPercent = document.getElementById('apZoomPercent');
  const apAutoTtsp = document.getElementById('apAutoTtsp');
  const apAutoTt = document.getElementById('apAutoTt');
  const apAutoQht = document.getElementById('apAutoQht');
  const apAutoBuyTtsp = document.getElementById('apAutoBuyTtsp');
  const apAutoBuyTt = document.getElementById('apAutoBuyTt');
  const apAutoBuyQht = document.getElementById('apAutoBuyQht');
  const apBuyQtyTtsp = document.getElementById('apBuyQtyTtsp');
  const apBuyQtyTt = document.getElementById('apBuyQtyTt');
  const apBuyQtyQht = document.getElementById('apBuyQtyQht');
  const apDailyGifts = document.getElementById('apDailyGifts');
  const apQuest = document.getElementById('apQuest');
  const apDungeon = document.getElementById('apDungeon');
  const apWeeklyBoss = document.getElementById('apWeeklyBoss');
  const apWorldBossHk = document.getElementById('apWorldBossHk');
  const apFieldGoldBoss = document.getElementById('apFieldGoldBoss');
  const apAfterDaily = document.getElementById('apAfterDaily');
  const apFarmMap = document.getElementById('apFarmMap');
  const apMainSkill = document.getElementById('apMainSkill');
  const apTargetPriority = document.getElementById('apTargetPriority');
  const apTowerKite = document.getElementById('apTowerKite');
  const apTowerDailyLimit = document.getElementById('apTowerDailyLimit');
  const apTowerAfterLimit = document.getElementById('apTowerAfterLimit');
  const apAutoTowerEase = document.getElementById('apAutoTowerEase');
  const apTowerAntiStuck = document.getElementById('apTowerAntiStuck');
  const apTowerStuckCd = document.getElementById('apTowerStuckCd');
  const apVaAntiReflect = document.getElementById('apVaAntiReflect');
  const apVaSwitchSkill = document.getElementById('apVaSwitchSkill');
  const apVaReflectSkillMode = document.getElementById('apVaReflectSkillMode');
  const apVaAutoRestore = document.getElementById('apVaAutoRestore');
  const evChristmasCheckIn = document.getElementById('evChristmasCheckIn');
  const evChristmasEscort = document.getElementById('evChristmasEscort');
  const evChristmasBoss = document.getElementById('evChristmasBoss');
  const evChristmasTree = document.getElementById('evChristmasTree');
  const apAutoRewards = document.getElementById('apAutoRewards');
  const apAssassinBoat = document.getElementById('apAssassinBoat');
  const apAutoLdt = document.getElementById('apAutoLdt');
  const apUseQtyLdt = document.getElementById('apUseQtyLdt');
  const apAutoBuyLdt1 = document.getElementById('apAutoBuyLdt1');
  const apAutoBuyLdt10 = document.getElementById('apAutoBuyLdt10');
  if (apAutoBuyLdt1 && apAutoBuyLdt10) {
    apAutoBuyLdt1.addEventListener('change', () => { if (apAutoBuyLdt1.checked) apAutoBuyLdt10.checked = false; });
    apAutoBuyLdt10.addEventListener('change', () => { if (apAutoBuyLdt10.checked) apAutoBuyLdt1.checked = false; });
  }
  const apBuyKnbQty = document.getElementById('apBuyKnbQty');

  // Update controls
  const openUpdateBtn = document.getElementById('openUpdateBtn');
  const minimizeTrayBtn = document.getElementById('minimizeTrayBtn');
  const updateAlertBadge = document.getElementById('updateAlertBadge');
  const updateStatusBox = document.getElementById('updateStatusBox');
  const downloadUpdateBtn = document.getElementById('downloadUpdateBtn');
  const installUpdateBtn = document.getElementById('installUpdateBtn');
  let currentUpdaterState = 'idle';

  // ==================== INIT ====================
  const ver = await window.vlmAPI.getVersion();
  appVersionBadge.textContent = `v${ver}`;

  config = await window.vlmAPI.loadConfig();
  if (config.viewMode === 'ultra-light') {
    config.tabs.forEach((t) => {
      t.ultraLight = true;
    });
    config.viewMode = 'normal';
  }
  injectBundle = await window.vlmAPI.getInjectBundle();
  webviewPreloadUrl = await window.vlmAPI.getWebviewPreloadUrl();

  populateStaticDropdowns();
  syncTopbarFromConfig();
  renderGrid();
  bindEvents();
  startTelemetryLoop();
  startAutoUpdateMonitor();

  // ==================== DROPDOWNS & TAB STRIP ====================
  function renderAutoTabStrip() {
    apTabStrip.innerHTML = '';
    for (let i = 0; i < 4; i++) {
      const tab = config.tabs[i];
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = `ap-tab-btn ${i === activeAutoModalTab ? 'active' : ''}`;
      btn.title = `Tab ${i + 1} (${tab.label || 'Tài khoản ' + (i + 1)})`;
      btn.innerHTML = `<span class="ap-dot ${tab.autopilot?.enabled ? 'on' : ''}"></span><span>Tab ${i + 1}</span>`;
      btn.addEventListener('click', () => {
        activeAutoModalTab = i;
        renderAutoTabStrip();
        loadAutoFormForTab(i);
      });
      apTabStrip.appendChild(btn);
    }
  }

  function populateStaticDropdowns() {
    renderAutoTabStrip();

    apFarmMap.innerHTML = '';
    const autoLevelOpt = document.createElement('option');
    autoLevelOpt.value = GAME_DATA.FARM_MAP_AUTO_TOKEN;
    autoLevelOpt.textContent = '🔄 Tự đổi theo cấp (map chính theo cấp)';
    apFarmMap.appendChild(autoLevelOpt);

    GAME_DATA.FARM_MAPS.forEach((m) => {
      const opt = document.createElement('option');
      opt.value = `${m.zone}:${m.alt}`;
      opt.textContent = `[${m.levelRange}] ${m.name} (${m.type})`;
      apFarmMap.appendChild(opt);
    });

    apMainSkill.innerHTML = '';
    const emptyOpt = document.createElement('option');
    emptyOpt.value = '';
    emptyOpt.textContent = '— Tự động / Mặc định (Đánh xa) —';
    apMainSkill.appendChild(emptyOpt);

    const grp150 = document.createElement('optgroup');
    grp150.label = 'Kỹ năng 150 (24 chiêu tấn công)';
    GAME_DATA.SKILLS_150.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.name;
      const rangeText = s.range === 'MELEE' ? 'Cận chiến' : 'Đánh xa';
      opt.textContent = `[150 • ${rangeText}] ${s.name} (${s.sect})`;
      grp150.appendChild(opt);
    });
    apMainSkill.appendChild(grp150);

    const grp90 = document.createElement('optgroup');
    grp90.label = 'Kỹ năng 90 (23 chiêu tấn công)';
    GAME_DATA.SKILLS_90.forEach((s) => {
      const opt = document.createElement('option');
      opt.value = s.name;
      const rangeText = s.range === 'MELEE' ? 'Cận chiến' : 'Đánh xa';
      opt.textContent = `[90 • ${rangeText}] ${s.name} (${s.sect})`;
      grp90.appendChild(opt);
    });
    apMainSkill.appendChild(grp90);
  }

  // ==================== TOPBAR SYNC ====================
  function syncTopbarFromConfig() {
    tabCountSelect.value = String(config.tabCount);
    const activeTabs = config.tabs.slice(0, config.tabCount);
    const allUltra = activeTabs.length > 0 && activeTabs.every((t) => Boolean(t.ultraLight));
    viewModeSelect.value = allUltra ? 'ultra-light' : (config.viewMode || 'normal');

    layoutGroup.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', b.dataset.layout === config.layout);
    });
    fpsGroup.querySelectorAll('.seg-btn').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.fps) === Number(config.fpsLimit));
    });

    updateAllAutoButtonLabel();
  }

  function updateAllAutoButtonLabel() {
    const activeTabs = config.tabs.slice(0, config.tabCount);
    const anyOn = activeTabs.some((t) => t.autopilot?.enabled);
    toggleAllAutoBtn.textContent = anyOn ? 'Tự động Tất Cả: BẬT' : 'Tự động Tất Cả: TẮT';
    toggleAllAutoBtn.classList.toggle('active', anyOn);
  }

  async function persistAndPushAll() {
    await window.vlmAPI.saveConfig(config);
    for (let i = 0; i < config.tabCount; i++) {
      pushConfigToWebview(i);
    }
    updateAllAutoButtonLabel();
  }

  // ==================== WEBVIEW GRID & PARTITION ISOLATION ====================
  function selectTab(index) {
    const maxIdx = Math.max(0, (config?.tabCount || 1) - 1);
    const next = Math.min(maxIdx, Math.max(0, Number(index) || 0));
    selectedTabIndex = next;
    activeAutoModalTab = next;
    webviewGrid.querySelectorAll('.tab-card').forEach((card) => {
      card.classList.toggle('is-selected', Number(card.dataset.index) === next);
    });
    if (openAutoConfigBtn && config?.tabs?.[next]) {
      const tab = config.tabs[next];
      const name = tab.label ? `Tab ${next + 1} (${tab.label})` : `Tab ${next + 1}`;
      openAutoConfigBtn.title = `Tuỳ chọn cho ${name}`;
    }
  }

  function renderGrid() {
    webviewGrid.className = `webview-grid ${config.layout}`;
    singleTabBar.classList.toggle('hidden', config.layout !== 'single');
    if (activeSingleIndex >= config.tabCount) activeSingleIndex = 0;
    if (selectedTabIndex >= config.tabCount) selectedTabIndex = 0;

    // Tạo hoặc giữ nguyên các card 0..tabCount-1, xóa card thừa
    const existingCards = Array.from(webviewGrid.querySelectorAll('.tab-card'));
    existingCards.forEach((card) => {
      const idx = Number(card.dataset.index);
      if (idx >= config.tabCount) {
        if (tabStartTimers.has(idx)) {
          clearTimeout(tabStartTimers.get(idx));
          tabStartTimers.delete(idx);
        }
        cancelPendingStop(idx);
        tabPowered[idx] = false;
        telemetryMap.delete(idx);
        webviewMap.delete(idx);
        card.remove();
      }
    });

    for (let i = 0; i < config.tabCount; i++) {
      let card = webviewGrid.querySelector(`.tab-card[data-index="${i}"]`);
      if (!card) {
        card = createTabCard(i);
        webviewGrid.appendChild(card);
      }
      card.classList.toggle('active-single', config.layout === 'single' && i === activeSingleIndex);
      refreshTabHeaderStatic(i);
    }

    selectTab(config.layout === 'single' ? activeSingleIndex : selectedTabIndex);
    renderSingleTabBar();
  }

  function createTabCard(index) {
    const tab = config.tabs[index];
    const powered = isTabPowered(index);
    const card = document.createElement('section');
    card.className = `tab-card ${powered ? '' : 'is-stopped'}${index === selectedTabIndex ? ' is-selected' : ''}`;
    card.dataset.index = String(index);

    card.innerHTML = `
      <div class="tab-header">
        <div class="tab-meta">
          <span class="status-dot ${powered ? '' : 'stopped'}" id="dot_${index}"></span>
          <span class="tab-title" id="title_${index}">Tab ${index + 1}</span>
          <span class="tab-stats" id="stats_${index}">${powered ? 'Đang kết nối...' : 'Đã tắt'}</span>
        </div>
        <div class="tab-controls">
          <div class="zoom-pill" title="Thu phóng giao diện game tab này (%)">
            <button class="btn-mini btn-zoom-step" id="zoomDecBtn_${index}" title="Thu nhỏ (-5%)">−</button>
            <button class="btn-mini btn-zoom-val" id="zoomValBtn_${index}" title="Bấm để đặt lại 100%">${clampZoom(tab.zoomPercent)}%</button>
            <button class="btn-mini btn-zoom-step" id="zoomIncBtn_${index}" title="Phóng to (+5%)">+</button>
          </div>
          <div class="tab-power-group" title="Bật hoặc Tắt tab này">
            <button class="btn-mini btn-tab-power on ${powered ? 'active' : ''}" id="powerOnBtn_${index}" title="Mở &amp; đăng nhập Tab ${index + 1}">Bật Tab</button>
            <button class="btn-mini btn-tab-power off ${powered ? '' : 'active'}" id="powerOffBtn_${index}" title="Tắt &amp; giải phóng Tab ${index + 1}">Tắt Tab</button>
          </div>
          <button class="btn-mini ${tab.autopilot.enabled ? 'on' : ''}" id="autoBtn_${index}" title="Bật/Tắt Tự động hoá tab này">Tự động</button>
          <button class="btn-mini" id="pauseBtn_${index}" title="Tạm nhường Auto 2 phút để thao tác tay (bấm lại để hủy)">✋ 2p</button>
          <button class="btn-mini ${tab.ultraLight ? 'ultra-on' : ''}" id="ultraBtn_${index}" title="Bật/Tắt chế độ Siêu nhẹ cho tab này">Siêu nhẹ</button>
          <button class="btn-mini" id="sellBtn_${index}" title="Bán đồ không khớp lọc">Bán</button>
          <button class="btn-mini ${tab.muted ? 'on' : ''}" id="muteBtn_${index}" title="Bật/Tắt âm thanh tab này">${tab.muted ? '🔇' : '🔊'}</button>
          <button class="btn-mini" id="reloadBtn_${index}" title="Tải lại tab">↻</button>
          <button class="btn-mini" id="focusBtn_${index}" title="Phóng to tab này">⤢</button>
        </div>
      </div>
      <div class="webview-wrap">
        <div class="ultra-overlay ${tab.ultraLight ? '' : 'hidden'}" id="ultraOverlay_${index}"></div>
        <div class="tab-stopped-overlay ${powered ? 'hidden' : ''}" id="stoppedOverlay_${index}">
          <div class="tab-stopped-card">
            <div class="tab-stopped-title" id="stoppedTitle_${index}">Tab ${index + 1} — ${escapeHtml(tab.label || 'Tài khoản ' + (index + 1))}</div>
            <div class="tab-stopped-sub" id="stoppedSub_${index}">${tab.username ? 'Đã lưu tài khoản • Chờ Bật Tab để mở &amp; đăng nhập' : 'Tab đang tắt • Bấm Bật Tab để mở game'}</div>
            <button type="button" class="btn-gold" data-power-on="1">▶ Bật Tab</button>
          </div>
        </div>
      </div>
    `;

    card.addEventListener(
      'pointerdown',
      (e) => {
        if (e && e.isTrusted !== false) selectTab(index);
      },
      true
    );

    if (powered) {
      attachWebview(card, index, GAME_URL);
    }

    card.querySelector(`#powerOnBtn_${index}`).addEventListener('click', () => {
      setTabPower(index, true);
    });
    card.querySelector(`#powerOffBtn_${index}`).addEventListener('click', () => {
      setTabPower(index, false);
    });
    card.querySelector(`#stoppedOverlay_${index}`).addEventListener('click', (e) => {
      if (e.target.closest('[data-power-on]')) {
        setTabPower(index, true);
      }
    });

    card.querySelector(`#zoomDecBtn_${index}`).addEventListener('click', () => {
      setTabZoom(index, clampZoom(config.tabs[index].zoomPercent) - 5);
    });
    card.querySelector(`#zoomValBtn_${index}`).addEventListener('click', () => {
      setTabZoom(index, 100);
    });
    card.querySelector(`#zoomIncBtn_${index}`).addEventListener('click', () => {
      setTabZoom(index, clampZoom(config.tabs[index].zoomPercent) + 5);
    });

    card.querySelector(`#autoBtn_${index}`).addEventListener('click', async () => {
      config.tabs[index].autopilot.enabled = !config.tabs[index].autopilot.enabled;
      refreshTabHeaderStatic(index);
      renderUltraOverlay(index, telemetryMap.get(index));
      await persistAndPushAll();
    });

    card.querySelector(`#pauseBtn_${index}`).addEventListener('click', async () => {
      if (!isTabPowered(index)) return;
      const curRem = Number(telemetryMap.get(index)?.manualPauseRemSec || 0);
      const nextSec = curRem > 0 ? 0 : 120;
      try {
        const res = await wv.executeJavaScript(`window.__VLM_PC_BRIDGE__?.setManualPause(${nextSec})`);
        const pauseBtn = document.getElementById(`pauseBtn_${index}`);
        if (pauseBtn && res) {
          pauseBtn.classList.toggle('pause-on', Boolean(res.paused));
          pauseBtn.textContent = res.paused ? `✋ ${formatBuffShort(res.remSec)}` : '✋ 2p';
        }
      } catch (_) {}
    });

    card.querySelector(`#ultraBtn_${index}`).addEventListener('click', () => {
      toggleTabUltraLight(index);
    });

    card.querySelector(`#ultraOverlay_${index}`).addEventListener('click', (e) => {
      if (e.target.closest('[data-exit-ultra]')) {
        toggleTabUltraLight(index, false);
      }
    });

    card.querySelector(`#sellBtn_${index}`).addEventListener('click', () => {
      if (!isTabPowered(index)) return;
      wv.executeJavaScript('window.__VLM_PC_BRIDGE__?.triggerQuickAction("sell")').catch(() => {});
    });

    card.querySelector(`#muteBtn_${index}`).addEventListener('click', async () => {
      const t = config.tabs[index];
      if (!t) return;
      t.muted = !t.muted;
      refreshTabHeaderStatic(index);
      await window.vlmAPI.saveConfig(config);
    });

    card.querySelector(`#reloadBtn_${index}`).addEventListener('click', () => {
      clearMaintRetry(index);
      if (!isTabPowered(index)) setTabPower(index, true);
      else wv.reload();
    });

    card.querySelector(`#focusBtn_${index}`).addEventListener('click', async () => {
      if (config.layout === 'single' && activeSingleIndex === index) {
        config.layout = 'grid-2x2';
      } else {
        config.layout = 'single';
        activeSingleIndex = index;
      }
      selectTab(index);
      syncTopbarFromConfig();
      renderGrid();
      await persistAndPushAll();
    });

    return card;
  }

  function isTabPowered(index) {
    return Boolean(tabPowered[index]);
  }

  function clearMaintRetry(index) {
    const timer = tabMaintTimers.get(index);
    if (timer) {
      clearTimeout(timer);
      tabMaintTimers.delete(index);
    }
  }

  function scheduleMaintRetry(index, statusMsg) {
    clearMaintRetry(index);
    if (!isTabPowered(index)) return;
    const stats = document.getElementById(`stats_${index}`);
    if (stats) stats.textContent = statusMsg || 'Máy chủ bảo trì — thử lại sau 45s';
    const timer = setTimeout(() => {
      tabMaintTimers.delete(index);
      if (!isTabPowered(index)) return;
      const wv = webviewMap.get(index);
      if (wv) {
        try {
          if (typeof wv.loadURL === 'function') wv.loadURL(GAME_URL);
          else wv.reload();
        } catch (_) {
          try { wv.reload(); } catch (__) {}
        }
      }
    }, MAINT_RETRY_MS);
    tabMaintTimers.set(index, timer);
  }

  function cancelPendingStop(index) {
    clearMaintRetry(index);
    const cleanup = tabStopCleanups.get(index);
    if (cleanup) {
      tabStopCleanups.delete(index);
      try { cleanup(); } catch (_) {}
    }
    tabStopping.delete(index);
  }

  function attachWebview(card, index, initialUrl) {
    const existing = webviewMap.get(index);
    if (existing) return existing;
    const hostCard = card || webviewGrid.querySelector(`.tab-card[data-index="${index}"]`);
    const wrap = hostCard && hostCard.querySelector('.webview-wrap');
    if (!wrap) return null;
    const wv = document.createElement('webview');
    wv.id = `wv_${index}`;
    wv.setAttribute('partition', `persist:tab_${index}`);
    wv.setAttribute('preload', webviewPreloadUrl);
    wv.setAttribute('allowpopups', 'false');
    wv.setAttribute('src', initialUrl || GAME_URL);
    wrap.insertBefore(wv, wrap.firstChild);
    webviewMap.set(index, wv);

    wv.addEventListener('focus', () => selectTab(index));
    wv.addEventListener('ipc-message', (e) => {
      if (e.channel === 'vlm-webview-pointerdown') selectTab(index);
    });
    wv.addEventListener('dom-ready', () => {
      const curUrl = typeof wv.getURL === 'function' ? wv.getURL() : (wv.src || '');
      if (!isTabPowered(index) || !curUrl || curUrl === 'about:blank') return;
      try {
        wv.setAudioMuted(Boolean(config.tabs[index]?.ultraLight || config.tabs[index]?.muted));
      } catch (_) {}
      applyTabZoom(index);
      injectIntoWebview(index);
    });
    wv.addEventListener('did-fail-load', (e) => {
      if (!isTabPowered(index) || e?.isMainFrame === false || e?.errorCode === -3) return;
      scheduleMaintRetry(index, 'Mất kết nối máy chủ — thử lại sau 45s');
    });
    wv.addEventListener('did-finish-load', () => {
      const curUrl = typeof wv.getURL === 'function' ? wv.getURL() : (wv.src || '');
      if (!isTabPowered(index) || !curUrl || curUrl === 'about:blank') return;
      clearMaintRetry(index);
      applyTabZoom(index);
      setTimeout(() => applyTabZoom(index), 150);
      injectIntoWebview(index);
      wv.executeJavaScript("(() => (document.title || '') + '\\n' + (document.body?.innerText?.slice(0, 180) || ''))()")
        .then((snippet) => {
          if (!isTabPowered(index)) return;
          if (/bảo trì|maintenance|502|503|504|bad gateway|service unavailable/i.test(String(snippet || ''))) {
            scheduleMaintRetry(index, 'Máy chủ bảo trì — thử lại sau 45s');
          }
        })
        .catch(() => {});
    });
    return wv;
  }

  function finalizeStopTab(index, statusText) {
    cancelPendingStop(index);
    if (isTabPowered(index)) return;
    telemetryMap.delete(index);
    const wv = webviewMap.get(index);
    if (wv) {
      try { wv.stop(); } catch (_) {}
      try { wv.setAudioMuted(true); } catch (_) {}
      webviewMap.delete(index);
      try { wv.remove(); } catch (_) {}
    }
    refreshTabHeaderStatic(index);
    renderSingleTabBar();
    const stats = document.getElementById(`stats_${index}`);
    if (stats) stats.textContent = statusText || 'Đã tắt';
  }

  function setTabPower(index, powered) {
    const tab = config.tabs[index];
    if (!tab) return;
    if (tabStartTimers.has(index)) {
      clearTimeout(tabStartTimers.get(index));
      tabStartTimers.delete(index);
    }

    let wv = webviewMap.get(index);
    if (powered) {
      clearMaintRetry(index);
      cancelPendingStop(index);
      tabPowered[index] = true;
      refreshTabHeaderStatic(index);
      renderSingleTabBar();
      const stats = document.getElementById(`stats_${index}`);
      if (stats) stats.textContent = 'Đang mở & kết nối...';
      if (!wv) {
        wv = attachWebview(null, index, GAME_URL);
        return;
      }
      const curUrl = typeof wv.getURL === 'function' ? wv.getURL() : (wv.src || '');
      if (!curUrl || curUrl === 'about:blank') {
        try {
          if (typeof wv.loadURL === 'function') wv.loadURL(GAME_URL);
          else wv.src = GAME_URL;
        } catch (_) {
          wv.src = GAME_URL;
        }
      } else {
        pushConfigToWebview(index);
      }
      return;
    }

    if (tabStopping.has(index)) return;
    if (!tabPowered[index]) {
      finalizeStopTab(index, 'Đã tắt');
      return;
    }

    tabPowered[index] = false;
    const curUrl = wv ? (typeof wv.getURL === 'function' ? wv.getURL() : (wv.src || '')) : '';
    if (!wv || !curUrl || curUrl === 'about:blank') {
      finalizeStopTab(index, 'Đã tắt');
      return;
    }

    tabStopping.add(index);
    refreshTabHeaderStatic(index);
    renderSingleTabBar();

    const onReloadAfterLogout = () => {
      finalizeStopTab(index, 'Đã tắt (Đã đồng bộ)');
    };
    const timer = setTimeout(() => {
      finalizeStopTab(index, 'Đã tắt');
    }, 12000);
    wv.addEventListener('did-start-loading', onReloadAfterLogout);
    tabStopCleanups.set(index, () => {
      clearTimeout(timer);
      try { wv.removeEventListener('did-start-loading', onReloadAfterLogout); } catch (_) {}
    });

    wv.executeJavaScript('window.__VLM_PC_BRIDGE__?.gracefulExitGame()')
      .then((res) => {
        if (!res || !res.triggered) {
          Promise.race([
            wv.executeJavaScript('window.localGameStorage && typeof window.localGameStorage.flush === "function" ? window.localGameStorage.flush() : null').catch(() => null),
            new Promise((r) => setTimeout(r, 1200))
          ]).finally(() => finalizeStopTab(index, 'Đã tắt'));
        }
      })
      .catch(() => {
        Promise.race([
          wv.executeJavaScript('window.localGameStorage && typeof window.localGameStorage.flush === "function" ? window.localGameStorage.flush() : null').catch(() => null),
          new Promise((r) => setTimeout(r, 1200))
        ]).finally(() => finalizeStopTab(index, 'Đã tắt'));
      });
  }

  function startAllTabs() {
    for (let i = 0; i < config.tabCount; i++) {
      if (tabStartTimers.has(i)) {
        clearTimeout(tabStartTimers.get(i));
        tabStartTimers.delete(i);
      }
      if (i === 0) {
        setTabPower(i, true);
      } else {
        const timer = setTimeout(() => {
          tabStartTimers.delete(i);
          if (i < config.tabCount) setTabPower(i, true);
        }, i * 2800);
        tabStartTimers.set(i, timer);
      }
    }
  }

  function stopAllTabs() {
    for (let i = 0; i < 4; i++) {
      if (tabStartTimers.has(i)) {
        clearTimeout(tabStartTimers.get(i));
        tabStartTimers.delete(i);
      }
      if (i < config.tabCount || isTabPowered(i)) {
        setTabPower(i, false);
      }
    }
  }

  function renderSingleTabBar() {
    if (config.layout !== 'single') return;
    singleTabBar.innerHTML = '';
    for (let i = 0; i < config.tabCount; i++) {
      const tab = config.tabs[i];
      const tel = telemetryMap.get(i);
      const powered = isTabPowered(i);
      const pill = document.createElement('button');
      pill.className = `single-tab-pill ${i === activeSingleIndex ? 'active' : ''}`;
      const name = (powered && tel?.heroName) || tab.label || `Tab ${i + 1}`;
      const dotCls = !powered ? 'stopped' : (tel?.inGame ? 'online' : '');
      pill.innerHTML = `<span class="status-dot ${dotCls}"></span><span>${i + 1}. ${escapeHtml(name)}${powered ? '' : ' (Tắt)'}</span>`;
      pill.addEventListener('click', () => {
        activeSingleIndex = i;
        selectTab(i);
        renderGrid();
        for (let k = 0; k < config.tabCount; k++) {
          if (isTabPowered(k)) pushConfigToWebview(k);
        }
      });
      singleTabBar.appendChild(pill);
    }
  }

  function clampZoom(val) {
    const n = Math.round(Number(val) || 100);
    return Math.min(150, Math.max(30, n));
  }

  function applyTabZoom(index) {
    const tab = config.tabs[index];
    const wv = webviewMap.get(index);
    const pct = clampZoom(tab?.zoomPercent);
    const zoomBtn = document.getElementById(`zoomValBtn_${index}`);
    if (zoomBtn) zoomBtn.textContent = `${pct}%`;
    if (!wv) return;
    try {
      wv.setZoomFactor(pct / 100);
      wv.executeJavaScript("window.dispatchEvent(new Event('resize'))").catch(() => {});
    } catch (_) {}
  }

  async function setTabZoom(index, nextPct) {
    const tab = config.tabs[index];
    if (!tab) return;
    tab.zoomPercent = clampZoom(nextPct);
    applyTabZoom(index);
    await window.vlmAPI.saveConfig(config);
  }

  async function toggleTabUltraLight(index, forceValue) {
    const tab = config.tabs[index];
    if (!tab) return;
    tab.ultraLight = typeof forceValue === 'boolean' ? forceValue : !tab.ultraLight;
    refreshTabHeaderStatic(index);
    syncTopbarFromConfig();
    await window.vlmAPI.saveConfig(config);
    await pushConfigToWebview(index);
  }

  function refreshTabHeaderStatic(index) {
    const tab = config.tabs[index];
    const powered = isTabPowered(index);
    const stopping = tabStopping.has(index);
    const powerOnBtn = document.getElementById(`powerOnBtn_${index}`);
    if (powerOnBtn) powerOnBtn.classList.toggle('active', powered);
    const powerOffBtn = document.getElementById(`powerOffBtn_${index}`);
    if (powerOffBtn) powerOffBtn.classList.toggle('active', !powered || stopping);

    const autoBtn = document.getElementById(`autoBtn_${index}`);
    if (autoBtn) {
      autoBtn.classList.toggle('on', Boolean(tab.autopilot.enabled));
      autoBtn.textContent = tab.autopilot.enabled ? 'Tự động: BẬT' : 'Tự động';
    }
    const ultraBtn = document.getElementById(`ultraBtn_${index}`);
    if (ultraBtn) {
      ultraBtn.classList.toggle('ultra-on', Boolean(tab.ultraLight));
      ultraBtn.textContent = tab.ultraLight ? 'Siêu nhẹ: BẬT' : 'Siêu nhẹ';
    }
    const muteBtn = document.getElementById(`muteBtn_${index}`);
    if (muteBtn) {
      muteBtn.classList.toggle('on', Boolean(tab.muted));
      muteBtn.textContent = tab.muted ? '🔇' : '🔊';
    }
    const card = webviewGrid.querySelector(`.tab-card[data-index="${index}"]`);
    if (card) {
      card.classList.toggle('is-ultra-light', Boolean(tab.ultraLight));
      card.classList.toggle('is-stopped', !powered && !stopping);
    }
    const overlay = document.getElementById(`ultraOverlay_${index}`);
    if (overlay) {
      overlay.classList.toggle('hidden', !tab.ultraLight || !powered);
    }
    const stoppedOverlay = document.getElementById(`stoppedOverlay_${index}`);
    if (stoppedOverlay) {
      stoppedOverlay.classList.toggle('hidden', powered || stopping);
    }
    const stoppedTitle = document.getElementById(`stoppedTitle_${index}`);
    if (stoppedTitle) {
      stoppedTitle.textContent = `Tab ${index + 1} — ${tab.label || 'Tài khoản ' + (index + 1)}`;
    }
    const stoppedSub = document.getElementById(`stoppedSub_${index}`);
    if (stoppedSub) {
      stoppedSub.textContent = tab.username
        ? 'Đã lưu tài khoản • Bấm Bật Tab để mở & đăng nhập'
        : 'Tab đang tắt • Bấm Bật Tab để mở game';
    }

    if (stopping) {
      const stats = document.getElementById(`stats_${index}`);
      if (stats) stats.textContent = 'Đang đồng bộ & thoát game...';
    } else if (!powered) {
      const dot = document.getElementById(`dot_${index}`);
      const title = document.getElementById(`title_${index}`);
      const stats = document.getElementById(`stats_${index}`);
      if (dot) {
        dot.classList.remove('online', 'error');
        dot.classList.add('stopped');
      }
      if (title) title.textContent = `Tab ${index + 1} — ${tab.label || 'Tài khoản ' + (index + 1)}`;
      if (stats) stats.textContent = 'Đã tắt';
    }

    const wv = webviewMap.get(index);
    if (wv) {
      try {
        wv.setAudioMuted(!powered || Boolean(tab.ultraLight) || Boolean(tab.muted));
      } catch (_) {}
    }
    if (powered && tab.ultraLight) {
      renderUltraOverlay(index, telemetryMap.get(index));
    }
    const zoomBtn = document.getElementById(`zoomValBtn_${index}`);
    if (zoomBtn) {
      zoomBtn.textContent = `${clampZoom(tab.zoomPercent)}%`;
    }
  }

  async function injectIntoWebview(index) {
    const wv = webviewMap.get(index);
    if (!wv || !injectBundle || !isTabPowered(index)) return;
    try {
      await wv.executeJavaScript(injectBundle);
      await pushConfigToWebview(index);
    } catch (_) {}
  }

  async function pushConfigToWebview(index) {
    const wv = webviewMap.get(index);
    const tab = config.tabs[index];
    if (!wv || !tab || !isTabPowered(index)) return;
    const isHiddenTab = config.layout === 'single' && index !== activeSingleIndex;
    const dprCap = 1;
    const payload = {
      tabIndex: index,
      username: tab.username,
      password: tab.password,
      characterSlot: tab.characterSlot,
      autoLogin: isTabPowered(index) && Boolean(tab.username && tab.password),
      fpsLimit: config.fpsLimit,
      viewMode: config.viewMode,
      ultraLight: Boolean(tab.ultraLight),
      muted: Boolean(tab.muted || tab.ultraLight),
      isHiddenTab,
      dprCap,
      autopilot: tab.autopilot
    };
    try {
      await wv.executeJavaScript(`window.__VLM_PC_BRIDGE__?.updateConfig(${JSON.stringify(payload)})`);
    } catch (_) {}
  }

  // ==================== EVENT SUMMARY & TELEMETRY LOOP ====================
  function computeNextSlotCountdown(slots, nowMs) {
    const vnNow = new Date(nowMs + 7 * 3600000);
    const curMin = vnNow.getUTCHours() * 60 + vnNow.getUTCMinutes();
    const curSec = vnNow.getUTCSeconds();
    let bestWaitSec = Infinity;
    let liveNow = false;
    for (const [hh, mm, durMin] of slots) {
      const startMin = hh * 60 + mm;
      const endMin = startMin + durMin;
      if (curMin >= startMin && curMin < endMin) {
        liveNow = true;
        bestWaitSec = 0;
        break;
      }
      let diffMin = startMin - curMin;
      if (diffMin <= 0) diffMin += 24 * 60;
      const waitSec = diffMin * 60 - curSec;
      if (waitSec < bestWaitSec) bestWaitSec = waitSec;
    }
    return { liveNow, waitSec: Number.isFinite(bestWaitSec) ? bestWaitSec : 0 };
  }

  function renderEventSummaryBar() {
    const bar = document.getElementById('eventSummaryBar');
    if (!bar) return;
    const now = Date.now();
    const wbHk = computeNextSlotCountdown([[12, 0, 30], [22, 0, 30]], now);

    let onlineCnt = 0;
    let dtRemCnt = 0;
    let dgRemCnt = 0;
    let recTotal = 0;
    for (let i = 0; i < config.tabCount; i++) {
      if (!isTabPowered(i)) continue;
      const tel = telemetryMap.get(i);
      if (tel?.inGame) {
        onlineCnt++;
        const dtLim = Number(tel.dtLimit) || 140;
        if (tel.dtToday !== null && Number(tel.dtToday) < dtLim) dtRemCnt++;
        if (tel.dgAvailable) dgRemCnt++;
      }
      if (tel?.recoveryCount > 0) recTotal += Number(tel.recoveryCount) || 0;
    }

    const hkHtml = wbHk.liveNow
      ? '<span class="ev-pill ev-live">🔥 Boss HK Thế Giới: ĐANG MỞ</span>'
      : `<span class="ev-pill">🐉 Boss HK Thế Giới (12h &amp; 22h): <span class="ev-gold">${formatBuffShort(wbHk.waitSec)}</span></span>`;
    const summaryRight = `Online: <span class="ev-gold">${onlineCnt}/${config.tabCount}</span> • Còn DT: <span class="ev-gold">${dtRemCnt}</span> • Còn PB: <span class="ev-gold">${dgRemCnt}</span>${recTotal > 0 ? ` • Phục hồi: <span class="ev-gold">↻${recTotal}</span>` : ''}`;
    bar.innerHTML = `<div class="ev-left">${hkHtml}</div><div class="ev-right">${summaryRight}</div>`;
    renderMainPcEvSeedGateBanner();
  }

  const EV_GH_CUTOVER_MS = 1798736400000; // 2027-01-01T00:00:00+07:00
  const EV_GH_OPEN_MS = 1798765200000;    // 2027-01-01T08:00:00+07:00
  const EV_GH_GATE_END_MS = 1798822800000; // 2027-01-02T00:00:00+07:00

  function isMainPcGhCutoverActive() {
    return Date.now() >= EV_GH_CUTOVER_MS;
  }

  function syncMainPcEvSectionVisibility() {
    const active = isMainPcGhCutoverActive();
    const xmasEl = document.getElementById('evChristmasSection');
    const ghEl = document.getElementById('evGoldenHarvestSection');
    if (xmasEl) xmasEl.classList.toggle('hidden', active);
    if (ghEl) ghEl.classList.toggle('hidden', !active);
  }

  function renderMainPcEvSeedGateBanner() {
    const el = document.getElementById('evSeedGateBanner');
    if (!el) return;
    const nowMs = Date.now();
    if (nowMs < EV_GH_CUTOVER_MS || nowMs >= EV_GH_GATE_END_MS) {
      el.style.display = 'none';
      el.classList.add('hidden');
      return;
    }
    const lockedTabs = [];
    for (let i = 0; i < config.tabCount; i++) {
      const tab = config.tabs[i];
      const tel = telemetryMap.get(i);
      if (tab?.autopilot?.evGhGateUnlocked !== true && tel?.evGateLocked !== false) {
        lockedTabs.push(i);
      }
    }
    if (lockedTabs.length === 0) {
      el.style.display = 'none';
      el.classList.add('hidden');
      return;
    }
    const remMs = Math.max(0, EV_GH_OPEN_MS - nowMs);
    const h = Math.floor(remMs / 3600000);
    const m = Math.floor((remMs % 3600000) / 60000);
    const statusTag = nowMs < EV_GH_OPEN_MS
      ? `⏳ Còn ${h}h${String(m).padStart(2, '0')}p tới 08:00`
      : '🌱 Đã qua 08:00 — Đang chờ bạn Gieo cây';
    el.classList.remove('hidden');
    el.style.display = 'flex';
    el.innerHTML = `
      <div>🔒 <b>${statusTag}</b> · Đợi 8h, sau khi bạn Gieo cây, các chức năng sẽ mở lại, để các bạn không bỏ lỡ nhiệm vụ EV <span style="color:#fde68a">(${lockedTabs.length} tab đang tạm khóa chỉ Luyện Công)</span></div>
      <div style="display:flex;gap:6px;">
        <button type="button" id="btnUnlockGhAll" class="btn-gold" style="padding:3px 10px;font-size:11px;">🔓 Mở khóa ngay</button>
      </div>
    `;
    const unlockBtn = document.getElementById('btnUnlockGhAll');
    if (unlockBtn) {
      unlockBtn.onclick = async () => {
        for (let i = 0; i < config.tabCount; i++) {
          if (config.tabs[i]?.autopilot) config.tabs[i].autopilot.evGhGateUnlocked = true;
          const wv = webviewMap.get(i);
          if (wv) wv.executeJavaScript('try{if(window.__VLM_PC_BRIDGE__)window.__VLM_PC_BRIDGE__.updateConfig({autopilot:{evGhGateUnlocked:true}})}catch(e){}').catch(() => {});
        }
        await window.vlmAPI.saveConfig(config).catch(() => {});
        renderMainPcEvSeedGateBanner();
      };
    }
  }

  if (typeof setInterval === 'function') {
    let _lastGhCut = isMainPcGhCutoverActive();
    setInterval(() => {
      const cur = isMainPcGhCutoverActive();
      if (cur !== _lastGhCut) {
        _lastGhCut = cur;
        syncMainPcEvSectionVisibility();
      }
      renderMainPcEvSeedGateBanner();
    }, 15000);
  }

  function startTelemetryLoop() {
    renderEventSummaryBar();
    let telemetryBusy = false;
    setInterval(async () => {
      if (telemetryBusy) return;
      telemetryBusy = true;
      try {
        const tasks = [];
        for (let i = 0; i < config.tabCount; i++) {
          if (!isTabPowered(i)) continue;
          const wv = webviewMap.get(i);
          if (!wv) continue;
          tasks.push(
            wv.executeJavaScript('window.__VLM_PC_BRIDGE__?.getStatus()')
              .then((tel) => {
                if (tel && isTabPowered(i)) {
                  telemetryMap.set(i, tel);
                  renderTabTelemetry(i, tel);
                }
              })
              .catch(() => {})
          );
        }
        await Promise.allSettled(tasks);
        renderEventSummaryBar();
        if (config.layout === 'single') renderSingleTabBar();
      } finally {
        telemetryBusy = false;
      }
    }, 2500);
  }

  function formatBuffShort(sec) {
    const s = Math.max(0, Math.floor(Number(sec) || 0));
    if (s <= 0) return 'Hết';
    if (s >= 3600) {
      const h = Math.floor(s / 3600);
      const m = Math.floor((s % 3600) / 60);
      return `${h}h${String(m).padStart(2, '0')}m`;
    }
    if (s >= 60) {
      const m = Math.floor(s / 60);
      const rem = s % 60;
      return `${m}m${String(rem).padStart(2, '0')}s`;
    }
    return `${s}s`;
  }

  function parseHpRatio(hpStr) {
    const m = String(hpStr || '').match(/(\d+)\s*\/\s*(\d+)/);
    if (!m) return 100;
    const cur = Number(m[1]);
    const max = Math.max(1, Number(m[2]));
    return Math.min(100, Math.max(0, Math.round((cur / max) * 100)));
  }

  function renderTabTelemetry(index, tel) {
    const dot = document.getElementById(`dot_${index}`);
    const title = document.getElementById(`title_${index}`);
    const stats = document.getElementById(`stats_${index}`);
    if (!dot || !title || !stats) return;

    dot.classList.remove('online', 'error', 'stopped');
    if (tel.loginBlockedReason) dot.classList.add('error');
    else if (tel.inGame) dot.classList.add('online');

    const pauseBtn = document.getElementById(`pauseBtn_${index}`);
    if (pauseBtn) {
      const remPause = Number(tel?.manualPauseRemSec || 0);
      pauseBtn.classList.toggle('pause-on', remPause > 0);
      pauseBtn.textContent = remPause > 0 ? `✋ ${formatBuffShort(remPause)}` : '✋ 2p';
    }

    const tabLabel = config.tabs[index].label || `Tab ${index + 1}`;
    let nextTitle;
    let nextStats;
    if (tel.inGame) {
      nextTitle = `${tel.heroName || tabLabel} (Lv.${tel.level || '?'})`;
      const parts = [];
      const dtMax = Number(tel.dtLimit) || 140;
      if (Array.isArray(tel.warnings) && tel.warnings.length) parts.push(`⚠ ${tel.warnings.join(', ')}`);
      if (tel.kph > 0) parts.push(`~${tel.kph} quái/h`);
      if (tel.expPerHourPct > 0) {
        parts.push(tel.expPerHourPct >= 100 ? `+${(tel.expPerHourPct / 100).toFixed(1)} Lv/h` : `+${tel.expPerHourPct}%/h`);
      }
      if (tel.recoveryCount > 0) parts.push(`↻${tel.recoveryCount}`);
      if (tel.dtToday !== null) parts.push(`DT ${tel.dtToday}/${dtMax}`);
      if (tel.knb !== '' && tel.knb !== null && tel.knb !== undefined) parts.push(`KNB ${tel.knb}`);
      if (tel.phucDuyen !== null) parts.push(`PD ${tel.phucDuyen}`);
      const b = tel.buffs;
      if (b) {
        if (b.tt2Rem > 0) parts.push(`TTLĐB ${formatBuffShort(b.tt2Rem)}`);
        if (b.ttRem > 0) parts.push(`TTL ${formatBuffShort(b.ttRem)}`);
        if (b.luckRem > 0) parts.push(`QHT ${formatBuffShort(b.luckRem)}`);
      }
      if (tel.lastActionText) {
        parts.push(tel.lastActionText);
        recordSessionLog(index, tel.lastActionText);
      }
      nextStats = parts.join(' • ');
    } else {
      nextTitle = `Tab ${index + 1} — ${tabLabel}`;
      nextStats = tel.loginBlockedReason ? `Lỗi: ${tel.loginBlockedReason}` : tel.phase;
    }

    if (title.textContent !== nextTitle) title.textContent = nextTitle;
    if (stats.textContent !== nextStats) stats.textContent = nextStats;

    if (config.tabs[index]?.ultraLight) {
      renderUltraOverlay(index, tel);
    }
  }

  function renderUltraOverlay(index, tel) {
    const overlay = document.getElementById(`ultraOverlay_${index}`);
    const tab = config.tabs[index];
    if (!overlay || !tab || !tab.ultraLight) return;

    const autoOn = Boolean(tab.autopilot?.enabled);
    const tabLabel = tab.label || `Tab ${index + 1}`;
    const heroLine = tel?.inGame
      ? `${tel.heroName || tabLabel} (Lv.${tel.level || '?'})`
      : `Tab ${index + 1} — ${tabLabel}`;
    const subLine = tel?.inGame
      ? `${tel.stage || tel.mode || 'Đang hoạt động'}`
      : (tel?.loginBlockedReason ? `Lỗi: ${tel.loginBlockedReason}` : (tel?.phase || 'Đang kết nối...'));

    const hpMp = tel?.hp || tel?.mp ? `${tel.hp || '?'} / ${tel.mp || '?'}` : '—';
    const hpPct = tel?.inGame ? parseHpRatio(tel?.hp) : 100;
    const dtMax = Math.max(1, Number(tel?.dtLimit) || 140);
    const dtNum = tel?.dtToday !== null && tel?.dtToday !== undefined ? Number(tel.dtToday) || 0 : 0;
    const dtVal = tel?.dtToday !== null && tel?.dtToday !== undefined ? `${dtNum}/${dtMax}` : '—';
    const dtPct = Math.min(100, Math.max(0, Math.round((dtNum / dtMax) * 100)));
    const ringCirc = 119.38;
    const ringOffset = (ringCirc * (1 - dtPct / 100)).toFixed(2);

    const knbVal = tel?.knb !== '' && tel?.knb !== null && tel?.knb !== undefined ? String(tel.knb) : '—';
    const goldVal = tel?.gold || '—';
    const pdVal = tel?.phucDuyen !== null && tel?.phucDuyen !== undefined ? String(tel.phucDuyen) : '—';
    const invVal = tel?.invCount !== null && tel?.invCount !== undefined ? `${tel.invCount} món` : '—';
    const b = tel?.buffs || {};
    const buffHtml = [
      { label: '🌺 TTL ĐB', rem: b.tt2Rem || 0, count: b.ttspCount || 0 },
      { label: '🌿 Tiên Thảo Lộ', rem: b.ttRem || 0, count: b.ttCount || 0 },
      { label: '🍶 Quế Hoa Tửu', rem: b.luckRem || 0, count: b.qhtCount || 0 }
    ]
      .map(
        (item) => `
          <div class="buff-pill ${item.rem > 0 ? 'active' : ''}">
            <span>${item.label} (×${item.count})</span>
            <strong>${escapeHtml(formatBuffShort(item.rem))}</strong>
          </div>
        `
      )
      .join('');

    const actionMsg = tel?.loginBlockedReason
      ? `Lỗi: ${tel.loginBlockedReason}`
      : (tel?.lastActionText || 'Đang chạy ngầm ở chế độ Siêu nhẹ');

    const html = `
      <div class="ultra-card">
        <div class="ultra-head">
          <span class="ultra-badge">⚡ SIÊU NHẸ • TAB ${index + 1}</span>
          <span class="ultra-auto-tag ${autoOn ? 'on' : ''}">${autoOn ? 'TỰ ĐỘNG: BẬT' : 'TỰ ĐỘNG: TẮT'}</span>
        </div>
        <div class="ultra-top-split">
          <div class="ultra-hero-panel">
            <div class="ultra-hero">${escapeHtml(heroLine)}</div>
            <div class="ultra-sub">${escapeHtml(subLine)}</div>
            <div class="ultra-hpbar-wrap">
              <div class="ultra-bar-track"><div class="ultra-bar-fill" style="width:${hpPct}%"></div></div>
            </div>
          </div>
          <div class="ultra-ring-card" title="Tiến độ Dã Tẩu hôm nay">
            <svg class="ultra-ring-svg" viewBox="0 0 46 46">
              <circle class="ultra-ring-bg" cx="23" cy="23" r="19"></circle>
              <circle class="ultra-ring-fg" cx="23" cy="23" r="19" stroke-dasharray="${ringCirc}" stroke-dashoffset="${ringOffset}"></circle>
            </svg>
            <div class="ultra-ring-label"><strong>${dtPct}%</strong>Dã Tẩu ${escapeHtml(dtVal)}</div>
          </div>
        </div>
        <div class="ultra-grid">
          <div class="ultra-stat"><span>Sinh / Nội lực</span><strong>${escapeHtml(hpMp)}</strong></div>
          <div class="ultra-stat"><span>KNB / Phúc Duyên</span><strong>${escapeHtml(knbVal)} / ${escapeHtml(pdVal)}</strong></div>
          <div class="ultra-stat"><span>Bạc / Hành trang</span><strong>${escapeHtml(goldVal)} • ${escapeHtml(invVal)}</strong></div>
          <div class="ultra-stat"><span>Lực chiến</span><strong>${escapeHtml(tel?.power || '—')}</strong></div>
        </div>
        <div class="ultra-buffs">${buffHtml}</div>
        <div class="ultra-action-line ${tel?.loginBlockedReason ? 'error' : ''}">${escapeHtml(actionMsg)}</div>
        <button type="button" class="btn-jade ultra-exit-btn" data-exit-ultra="1">Tắt Siêu nhẹ (Xem Game)</button>
      </div>
    `;
    if (overlay.__lastHtml !== html) {
      overlay.__lastHtml = html;
      overlay.innerHTML = html;
    }
  }

  // ==================== ACCOUNTS MODAL (JSON + SLOT 1-3) ====================
  function openAccountsModal() {
    const rows = config.tabs.map((t, i) => `
      <tr>
        <td><strong>Tab ${i + 1}</strong></td>
        <td><input type="text" data-acc-field="label" data-idx="${i}" value="${escapeAttr(t.label)}" /></td>
        <td><input type="text" data-acc-field="username" data-idx="${i}" value="${escapeAttr(t.username)}" placeholder="Tài khoản" /></td>
        <td><input type="password" data-acc-field="password" data-idx="${i}" value="${escapeAttr(t.password)}" placeholder="Mật khẩu" /></td>
        <td>
          <select data-acc-field="characterSlot" data-idx="${i}">
            <option value="0" ${t.characterSlot === 0 ? 'selected' : ''}>Ô 1</option>
            <option value="1" ${t.characterSlot === 1 ? 'selected' : ''}>Ô 2</option>
            <option value="2" ${t.characterSlot === 2 ? 'selected' : ''}>Ô 3</option>
          </select>
        </td>
        <td>
          <button class="btn-mini" data-clear-session="${i}" title="Đăng xuất tài khoản đang lưu ở tab này">Đăng xuất</button>
        </td>
      </tr>
    `).join('');

    accountsTableWrap.innerHTML = `
      <table class="acc-table">
        <thead>
          <tr>
            <th>Tab</th>
            <th>Tên gợi nhớ</th>
            <th>Tài khoản</th>
            <th>Mật khẩu</th>
            <th>Nhân vật</th>
            <th>Phiên đăng nhập</th>
          </tr>
        </thead>
        <tbody>${rows}</tbody>
      </table>
    `;

    accountsTableWrap.querySelectorAll('[data-clear-session]').forEach((btn) => {
      btn.addEventListener('click', async () => {
        const idx = Number(btn.dataset.clearSession);
        const res = await window.vlmAPI.clearTabSession(idx);
        if (res.ok) {
          btn.textContent = 'Đã đăng xuất';
          const wv = webviewMap.get(idx);
          if (wv && isTabPowered(idx)) wv.reload();
        }
      });
    });

    accountsModal.classList.remove('hidden');
  }

  function readAccountsFormIntoConfig() {
    for (let i = 0; i < 4; i++) {
      const q = (f) => accountsTableWrap.querySelector(`[data-acc-field="${f}"][data-idx="${i}"]`);
      if (!q('label')) continue;
      config.tabs[i].label = q('label').value.trim() || `Tài khoản ${i + 1}`;
      config.tabs[i].username = q('username').value.trim();
      config.tabs[i].password = q('password').value;
      config.tabs[i].characterSlot = Number(q('characterSlot').value) || 0;
    }
  }

  // ==================== AUTOPILOT MODAL ====================
  function setZoomModalControls(pct) {
    const clamped = clampZoom(pct);
    apZoomRange.value = String(clamped);
    apZoomPercent.value = String(clamped);
    document.querySelectorAll('.zoom-preset').forEach((b) => {
      b.classList.toggle('active', Number(b.dataset.zoom) === clamped);
    });
  }

  function loadAutoFormForTab(index) {
    const tab = config.tabs[index];
    const ap = tab.autopilot;
    apEnabled.checked = Boolean(ap.enabled);
    apUltraLight.checked = Boolean(tab.ultraLight);
    apStealth.checked = ap.stealthMode !== false;
    apEnsureCombat.checked = ap.ensureAutoCombat !== false;
    apAutoSell.checked = Boolean(ap.autoSellTown);
    apAntiLagCorner.checked = ap.antiLagCorner !== false;
    if (apDisableGpu) apDisableGpu.checked = Boolean(config.disableGpu);
    apAntiLagDelaySec.value = String(ap.antiLagDelaySec ?? 12);
    apIdleSec.value = String(Math.min(300, Math.max(0, Number(ap.autoCloseIdleSec) || 0)));
    setZoomModalControls(tab.zoomPercent);
    apAutoTtsp.checked = Boolean(ap.autoUseTtsp);
    apAutoTt.checked = Boolean(ap.autoUseTt);
    apAutoQht.checked = Boolean(ap.autoUseQht);
    apAutoBuyTtsp.checked = Boolean(ap.autoBuyTtsp);
    apAutoBuyTt.checked = Boolean(ap.autoBuyTt);
    apAutoBuyQht.checked = Boolean(ap.autoBuyQht);
    apBuyQtyTtsp.value = String(Math.min(100, Math.max(1, Number(ap.buyQtyTtsp) || 1)));
    apBuyQtyTt.value = String(Math.min(100, Math.max(1, Number(ap.buyQtyTt) || 1)));
    apBuyQtyQht.value = String(Math.min(100, Math.max(1, Number(ap.buyQtyQht) || 1)));
    apDailyGifts.checked = ap.doDailyGifts !== false;
    apQuest.checked = ap.doQuestHelper !== false;
    apDungeon.checked = ap.doDungeon !== false;
    apWeeklyBoss.checked = ap.doWeeklyBoss !== false;
    apWorldBossHk.checked = ap.doWorldBossHk !== false;
    if (apFieldGoldBoss) apFieldGoldBoss.checked = ap.doFieldGoldBoss !== false;
    apAfterDaily.value = ap.afterDailyMode || 'farm';
    apFarmMap.value = ap.farmAutoByLevel
      ? GAME_DATA.FARM_MAP_AUTO_TOKEN
      : `${ap.farmZone || 0}:${ap.farmAlt || 0}`;
    apMainSkill.value = ap.mainSkillName || '';
    apTargetPriority.value = ap.targetPriority || 'near';
    apTowerKite.value = ap.towerKiteMode || 'auto';
    if (apTowerDailyLimit) {
      const rawLim = ap.towerDailyLimit === undefined || ap.towerDailyLimit === null || ap.towerDailyLimit === '' ? 500 : Number(ap.towerDailyLimit);
      apTowerDailyLimit.value = String(Math.min(50000, Math.max(0, Math.floor(Number.isFinite(rawLim) ? rawLim : 500))));
    }
    if (apTowerAfterLimit) apTowerAfterLimit.value = ap.towerAfterLimitMode === 'keep' ? 'keep' : 'farm';
    if (apAutoTowerEase) apAutoTowerEase.checked = Boolean(ap.autoTowerEase);
    if (apTowerAntiStuck) apTowerAntiStuck.checked = Boolean(ap.towerAntiStuck);
    if (apTowerStuckCd) apTowerStuckCd.value = String(Math.min(180, Math.max(2, Math.floor(Number(ap.towerStuckCooldownMin) || 10))));
    if (apVaAntiReflect) apVaAntiReflect.checked = ap.vaAntiReflect !== false;
    if (apVaSwitchSkill) apVaSwitchSkill.checked = ap.vaSwitchSkill !== false;
    if (apVaReflectSkillMode) apVaReflectSkillMode.value = ['auto', '1x', '3x', '150x'].includes(ap.vaReflectSkillMode) ? ap.vaReflectSkillMode : 'auto';
    if (apVaAutoRestore) apVaAutoRestore.checked = ap.vaAutoRestore !== false;
    evChristmasCheckIn.checked = Boolean(ap.evChristmasCheckIn);
    evChristmasEscort.checked = Boolean(ap.evChristmasEscort);
    evChristmasBoss.checked = Boolean(ap.evChristmasBoss);
    evChristmasTree.checked = Boolean(ap.evChristmasTree);
    syncMainPcEvSectionVisibility();
    const gh = telemetryMap.get(activeAutoModalTab)?.ghSummary || null;
    const ghStatusEl = document.getElementById('evGhLiveStatus');
    if (ghStatusEl) {
      ghStatusEl.innerHTML = gh && gh.hasTree
        ? `🌳 Cây cấp <b>${gh.treeLevel}</b> · Chín <b>${gh.cycles}/${gh.maxCycles}</b> đợt · NV: <b>${gh.tasksClaimed}/${gh.tasksPerDay}</b>`
        : (gh ? `🌳 Trạng thái: <b>${escapeHtml(gh.phase || 'chờ')}</b> (chưa gieo cây)` : 'Sẽ tự đồng bộ trạng thái EV khi acc vào game.');
    }
    const ghHarvestEl = document.getElementById('evGhHarvestEnabled');
    if (ghHarvestEl) ghHarvestEl.checked = Boolean(ap.evGhHarvestEnabled);
    const ghModeEl = document.getElementById('evGhHarvestMode');
    if (ghModeEl) ghModeEl.value = ap.evGhHarvestMode === 'knb' ? 'knb' : 'free';
    const ghWaitEl = document.getElementById('evGhFreeWaitFull');
    if (ghWaitEl) ghWaitEl.checked = Boolean(ap.evGhFreeWaitFull);
    const ghFbEl = document.getElementById('evGhKnbFallbackFree');
    if (ghFbEl) ghFbEl.checked = ap.evGhKnbFallbackFree !== false;
    const ghTasksEl = document.getElementById('evGhAutoTasks');
    if (ghTasksEl) ghTasksEl.checked = Boolean(ap.evGhAutoTasks);
    const ghUpEl = document.getElementById('evGhAutoUpgrade');
    if (ghUpEl) ghUpEl.checked = Boolean(ap.evGhAutoUpgrade);
    const ghRareEl = document.getElementById('evGhUpgradeUseRare');
    if (ghRareEl) ghRareEl.checked = Boolean(ap.evGhUpgradeUseRare);
    const tiersBox = document.getElementById('evGhKnbTiersBox');
    if (tiersBox) {
      const ticked = new Set(Array.isArray(ap.evGhKnbTiers) ? ap.evGhKnbTiers.map(Number) : []);
      const specials = Array.isArray(gh?.specials) ? gh.specials : [];
      tiersBox.innerHTML = specials.length > 0
        ? specials.map((t) => `<label class="chk"><input type="checkbox" class="ev-gh-tier-ck" value="${t.kim}" ${ticked.has(Number(t.kim)) ? 'checked' : ''} /> ${Number(t.kim).toLocaleString('vi-VN')} KNB (${t.shard}% mảnh)</label>`).join('')
        : '<span style="color:#94a3b8;font-size:11px;">Đang chờ server trả danh sách mốc KNB...</span>';
    }
    const shardSel = document.getElementById('evGhKnbShard');
    if (shardSel) {
      const shards = Array.isArray(gh?.choicesShards) ? gh.choicesShards : [];
      const curShard = String(ap.evGhKnbShard || '').trim();
      const opts = ['<option value="">-- Chọn món HKMP --</option>', ...shards.map((nm) => `<option value="${escapeHtml(nm)}" ${curShard === nm ? 'selected' : ''}>${escapeHtml(nm)}</option>`)];
      if (curShard && !shards.includes(curShard)) opts.push(`<option value="${escapeHtml(curShard)}" selected>${escapeHtml(curShard)}</option>`);
      shardSel.innerHTML = opts.join('');
    }
    apAutoRewards.checked = Boolean(ap.autoRewards);
    apAssassinBoat.checked = ap.doAssassinBoat !== false;
    apAutoLdt.checked = ap.autoUseLdt !== false;
    apUseQtyLdt.value = String(Math.min(100, Math.max(0, Number(ap.useQtyLdt) || 0)));
    const rawBuyLdt = Number(ap.buyQtyLdt);
    const normBuyLdt = (ap.buyQtyLdt !== undefined && ap.buyQtyLdt !== '' && Number.isFinite(rawBuyLdt) && (rawBuyLdt === 0 || rawBuyLdt >= 10)) ? 10 : 1;
    if (apAutoBuyLdt1) apAutoBuyLdt1.checked = Boolean(ap.autoBuyLdt) && normBuyLdt === 1;
    if (apAutoBuyLdt10) apAutoBuyLdt10.checked = Boolean(ap.autoBuyLdt) && normBuyLdt === 10;
    apBuyKnbQty.value = String(Math.min(1000, Math.max(0, Number(ap.autoBuyKnbQty) || 0)));
    const selGoldSets = new Set(Array.isArray(ap.sellSharedGoldSets) ? ap.sellSharedGoldSets : []);
    document.querySelectorAll('.ap-sell-gold-set').forEach((el) => {
      el.checked = selGoldSets.has(el.value);
    });
    const exOnEl = document.getElementById('apAutoExchangeGoldSets');
    if (exOnEl) exOnEl.checked = ap.autoExchangeGoldSets === true;
    const selExGoldSets = new Set(Array.isArray(ap.exchangeGoldSets) ? ap.exchangeGoldSets : ['kim_phong', 'thien_hoang', 'dinh_quoc']);
    document.querySelectorAll('.ap-exchange-gold-set').forEach((el) => {
      el.checked = selExGoldSets.has(el.value);
    });
  }

  function collectAutoForm() {
    const isAutoLevel = apFarmMap.value === GAME_DATA.FARM_MAP_AUTO_TOKEN;
    const prevAp = config.tabs[activeAutoModalTab]?.autopilot || {};
    const [parsedZ, parsedA] = (apFarmMap.value || '0:0').split(':').map(Number);
    const farmZone = isAutoLevel ? (Number(prevAp.farmZone) || 0) : (Number.isFinite(parsedZ) ? parsedZ : 0);
    const farmAlt = isAutoLevel ? (Number(prevAp.farmAlt) || 0) : (Number.isFinite(parsedA) ? parsedA : 0);
    const clampQty = (el) => Math.min(100, Math.max(1, Math.floor(Number(el.value) || 1)));
    const clampLdtQty = (el, fallback) => {
      const raw = String(el?.value ?? '').trim();
      if (raw === '') return fallback;
      const n = Number(raw);
      return Number.isFinite(n) ? Math.min(100, Math.max(0, Math.floor(n))) : fallback;
    };
    return {
      enabled: apEnabled.checked,
      stealthMode: apStealth.checked,
      ensureAutoCombat: apEnsureCombat.checked,
      autoSellTown: apAutoSell.checked,
      antiLagCorner: apAntiLagCorner.checked,
      antiLagDelaySec: Math.min(60, Math.max(5, Number(apAntiLagDelaySec.value) || 12)),
      autoCloseIdleSec: Math.min(300, Math.max(0, Math.floor(Number(apIdleSec.value) || 0))),
      autoUseTtsp: apAutoTtsp.checked || apAutoBuyTtsp.checked,
      autoUseTt: apAutoTt.checked || apAutoBuyTt.checked,
      autoUseQht: apAutoQht.checked || apAutoBuyQht.checked,
      autoBuyTtsp: apAutoBuyTtsp.checked,
      autoBuyTt: apAutoBuyTt.checked,
      autoBuyQht: apAutoBuyQht.checked,
      buyQtyTtsp: clampQty(apBuyQtyTtsp),
      buyQtyTt: clampQty(apBuyQtyTt),
      buyQtyQht: clampQty(apBuyQtyQht),
      doDailyGifts: apDailyGifts.checked,
      doQuestHelper: apQuest.checked,
      doDungeon: apDungeon.checked,
      doWeeklyBoss: apWeeklyBoss.checked,
      doWorldBossHk: apWorldBossHk.checked,
      doFieldGoldBoss: apFieldGoldBoss ? Boolean(apFieldGoldBoss.checked) : true,
      afterDailyMode: apAfterDaily.value,
      farmAutoByLevel: isAutoLevel,
      farmZone,
      farmAlt,
      mainSkillName: apMainSkill.value,
      targetPriority: apTargetPriority.value || 'near',
      towerKiteMode: apTowerKite.value,
      towerDailyLimit: (() => {
        const v = apTowerDailyLimit?.value;
        const n = (v === undefined || v === null || v === '') ? 500 : Number(v);
        return Math.min(50000, Math.max(0, Math.floor(Number.isFinite(n) ? n : 500)));
      })(),
      towerAfterLimitMode: apTowerAfterLimit?.value === 'keep' ? 'keep' : 'farm',
      autoTowerEase: Boolean(apAutoTowerEase?.checked),
      towerAntiStuck: Boolean(apTowerAntiStuck?.checked),
      towerStuckCooldownMin: Math.min(180, Math.max(2, Math.floor(Number(apTowerStuckCd?.value) || 10))),
      vaAntiReflect: apVaAntiReflect ? Boolean(apVaAntiReflect.checked) : true,
      vaSwitchSkill: apVaSwitchSkill ? Boolean(apVaSwitchSkill.checked) : true,
      vaReflectSkillMode: apVaReflectSkillMode && ['auto', '1x', '3x', '150x'].includes(apVaReflectSkillMode.value) ? apVaReflectSkillMode.value : 'auto',
      vaAutoRestore: apVaAutoRestore ? Boolean(apVaAutoRestore.checked) : true,
      evChristmasCheckIn: evChristmasCheckIn.checked,
      evChristmasEscort: evChristmasEscort.checked,
      evChristmasBoss: evChristmasBoss.checked,
      evChristmasTree: evChristmasTree.checked,
      evGhHarvestEnabled: Boolean(document.getElementById('evGhHarvestEnabled')?.checked),
      evGhHarvestMode: document.getElementById('evGhHarvestMode')?.value === 'knb' ? 'knb' : 'free',
      evGhFreeWaitFull: Boolean(document.getElementById('evGhFreeWaitFull')?.checked),
      evGhKnbTiers: Array.from(document.querySelectorAll('.ev-gh-tier-ck:checked')).map((el) => Number(el.value)).filter((n) => n > 0),
      evGhKnbShard: String(document.getElementById('evGhKnbShard')?.value || '').trim(),
      evGhKnbFallbackFree: document.getElementById('evGhKnbFallbackFree') ? Boolean(document.getElementById('evGhKnbFallbackFree').checked) : true,
      evGhAutoTasks: Boolean(document.getElementById('evGhAutoTasks')?.checked),
      evGhAutoUpgrade: Boolean(document.getElementById('evGhAutoUpgrade')?.checked),
      evGhUpgradeUseRare: Boolean(document.getElementById('evGhUpgradeUseRare')?.checked),
      evGhGateUnlocked: Boolean(prevAp.evGhGateUnlocked),
      autoRewards: apAutoRewards.checked,
      doAssassinBoat: apAssassinBoat.checked,
      autoUseLdt: apAutoLdt.checked,
      useQtyLdt: clampLdtQty(apUseQtyLdt, 0),
      autoBuyLdt: Boolean(apAutoBuyLdt1?.checked || apAutoBuyLdt10?.checked),
      buyQtyLdt: apAutoBuyLdt10?.checked ? 10 : 1,
      autoBuyKnbQty: Math.min(1000, Math.max(0, Math.floor(Number(apBuyKnbQty.value) || 0))),
      sellSharedGoldSets: Array.from(document.querySelectorAll('.ap-sell-gold-set:checked')).map((el) => el.value),
      autoExchangeGoldSets: document.getElementById('apAutoExchangeGoldSets') ? Boolean(document.getElementById('apAutoExchangeGoldSets').checked) : true,
      exchangeGoldSets: Array.from(document.querySelectorAll('.ap-exchange-gold-set:checked')).map((el) => el.value)
    };
  }

  // ==================== EVENTS ====================
  function bindEvents() {
    tabCountSelect.addEventListener('change', async () => {
      config.tabCount = Math.min(4, Math.max(1, Number(tabCountSelect.value) || 4));
      renderGrid();
      await persistAndPushAll();
    });

    document.getElementById('startAllTabsBtn').addEventListener('click', () => {
      startAllTabs();
    });
    document.getElementById('stopAllTabsBtn').addEventListener('click', () => {
      stopAllTabs();
    });

    layoutGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        config.layout = btn.dataset.layout;
        if (config.layout === 'single') activeSingleIndex = selectedTabIndex;
        syncTopbarFromConfig();
        renderGrid();
        await persistAndPushAll();
      });
    });

    fpsGroup.querySelectorAll('.seg-btn').forEach((btn) => {
      btn.addEventListener('click', async () => {
        config.fpsLimit = Number(btn.dataset.fps);
        syncTopbarFromConfig();
        await persistAndPushAll();
      });
    });

    viewModeSelect.addEventListener('change', async () => {
      const val = viewModeSelect.value;
      if (val === 'ultra-light') {
        config.tabs.forEach((t) => {
          t.ultraLight = true;
        });
      } else {
        config.viewMode = val;
        config.tabs.forEach((t) => {
          t.ultraLight = false;
        });
      }
      for (let i = 0; i < config.tabCount; i++) {
        refreshTabHeaderStatic(i);
      }
      await persistAndPushAll();
    });

    toggleAllAutoBtn.addEventListener('click', async () => {
      const activeTabs = config.tabs.slice(0, config.tabCount);
      const nextState = !activeTabs.some((t) => t.autopilot.enabled);
      for (let i = 0; i < config.tabCount; i++) {
        config.tabs[i].autopilot.enabled = nextState;
        refreshTabHeaderStatic(i);
        renderUltraOverlay(i, telemetryMap.get(i));
      }
      await persistAndPushAll();
    });

    let dailyReportReqSeq = 0;
    const syncLogsScopeButtons = () => {
      const selBtn = document.getElementById('logsOnlySelectedBtn');
      const allBtn = document.getElementById('logsAllTabsBtn');
      const scopeSel = document.getElementById('logsScopeSelect');
      if (!scopeSel) return;
      const isAll = (scopeSel.value || 'ALL') === 'ALL';
      if (selBtn) selBtn.className = isAll ? 'btn-subtle' : 'btn-jade';
      if (allBtn) allBtn.className = isAll ? 'btn-jade' : 'btn-subtle';
    };
    const renderMainPcDailyReport = async (force = false) => {
      const panel = document.getElementById('dailyReportPanel');
      const scopeSel = document.getElementById('logsScopeSelect');
      const logBox = document.getElementById('sessionLogsBox');
      if (!panel || !scopeSel) return;
      const scope = scopeSel.value || 'ALL';
      syncLogsScopeButtons();
      const filteredLogs = sessionLogs.filter((it) => scope === 'ALL' || String(it.tabIdx) === scope);
      if (logBox) {
        logBox.innerHTML = filteredLogs.length
          ? filteredLogs.map((it) => `<div><span style="color:#94a3b8">[${escapeHtml(it.time)}]</span> <b style="color:#fcd34d">[Tab ${it.tabIdx + 1}]</b> ${escapeHtml(it.msg)}</div>`).join('')
          : '<div style="color:#94a3b8">Chưa có nhật ký hoạt động nào trong phiên.</div>';
      }
      const seq = ++dailyReportReqSeq;
      const scopeLabel = scope === 'ALL'
        ? '👥 Tổng hợp tất cả Tab'
        : `👤 Acc đang chọn: Tab ${Number(scope) + 1} · ${escapeHtml(telemetryMap.get(Number(scope))?.charName || config.tabs[Number(scope)]?.label || `Tab ${Number(scope) + 1}`)}`;
      panel.innerHTML = `<div style="color:#fcd34d;margin-bottom:4px;font-weight:bold">${scopeLabel}</div>⏳ Đang tải thống kê chuẩn từ server...`;
      const indices = scope === 'ALL' ? Array.from({ length: config.tabCount }, (_, i) => i) : [Number(scope)];
      const reports = [];
      await Promise.all(indices.map(async (idx) => {
        const wv = webviewMap.get(idx);
        if (!wv) return;
        try {
          const r = await wv.executeJavaScript(`window.__VLM_DAILY_REPORT__ ? window.__VLM_DAILY_REPORT__.fetch(${Boolean(force)}) : { ok: false, error: 'no_bridge' }`);
          if (r && r.ok) reports.push({ tabIdx: idx, ...r });
        } catch {}
      }));
      if (seq !== dailyReportReqSeq) return;
      if (!reports.length) {
        panel.innerHTML = `<div style="color:#fcd34d;margin-bottom:4px;font-weight:bold">${scopeLabel}</div><span style="color:#fbbf24">Chưa có dữ liệu (${scope === 'ALL' ? 'các tab đang offline hoặc chưa vào game' : 'acc đang chọn offline hoặc chưa vào game'}).</span>`;
        return;
      }
      const spentMap = new Map(), earnedMap = new Map(), shardMap = new Map();
      let spentTotal = 0, earnedTotal = 0, shardTotal = 0, towerToday = 0, towerLimit = 500, towerBest = 0;
      let vaFree = 0, vaFreeLimit = 0, vaPaid = 0, vaPaidLimit = 0, vaRunsCnt = 0;
      const bossRows = [];
      for (const r of reports) {
        if (r.vaRuns && typeof r.vaRuns === 'object') {
          vaFree += Number(r.vaRuns.free) || 0;
          vaFreeLimit += Number(r.vaRuns.freeLimit) || 0;
          vaPaid += Number(r.vaRuns.paid) || 0;
          vaPaidLimit += Number(r.vaRuns.paidLimit) || 0;
          vaRunsCnt++;
        }
        spentTotal += Number(r.knbSpent?.total) || 0;
        for (const it of (r.knbSpent?.items || [])) spentMap.set(it.source, (spentMap.get(it.source) || 0) + (Number(it.amount) || 0));
        earnedTotal += Number(r.knbEarned?.total) || 0;
        for (const it of (r.knbEarned?.items || [])) earnedMap.set(it.source, (earnedMap.get(it.source) || 0) + (Number(it.amount) || 0));
        for (const it of (r.shards?.items || [])) {
          const k = `${it.name}||${it.note || 'Khác'}`;
          const prev = shardMap.get(k) || { name: it.name, count: 0, note: it.note || 'Khác' };
          prev.count += Number(it.count) || 0;
          shardMap.set(k, prev);
          shardTotal += Number(it.count) || 0;
        }
        towerToday += Number(r.tower?.today) || 0;
        towerLimit = Math.max(towerLimit, Number(r.tower?.limit) || 500);
        towerBest = Math.max(towerBest, Number(r.tower?.best) || 0);
        if (r.worldBoss && Object.keys(r.worldBoss).length) {
          const ord = ['12h', '20h', '22h'];
          const keys = [...ord.filter((k) => r.worldBoss[k]), ...Object.keys(r.worldBoss).filter((k) => !ord.includes(k))];
          const txt = keys.map((k) => `${k}: ${r.worldBoss[k].rank > 0 ? `Top ${r.worldBoss[k].rank}` : 'đã tham gia'}`).join('; ');
          bossRows.push(scope === 'ALL' ? `<b>${escapeHtml(r.charName || `Tab ${r.tabIdx + 1}`)}</b> (${escapeHtml(txt)})` : escapeHtml(txt));
        }
      }
      const fmtN = (n) => Number(n || 0).toLocaleString('vi-VN');
      const fmtBd = (mp) => mp.size ? [...mp.entries()].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([s, a]) => `${escapeHtml(s)}: ${fmtN(a)}`).join(' · ') : 'không có';
      const shardTxt = shardMap.size ? [...shardMap.values()].sort((a, b) => b.count - a.count).map((it) => `${escapeHtml(it.name)}${it.count > 1 ? ` ×${it.count}` : ''} (${escapeHtml(it.note)})`).join(', ') : 'chưa có';
      const towerTxt = scope === 'ALL'
        ? `Tổng <b>+${fmtN(towerToday)}</b> tầng (${reports.length} tab) · Kỷ lục cao nhất: <b>${fmtN(towerBest)}</b>`
        : `<b>${fmtN(towerToday)}/${fmtN(towerLimit)}</b> tầng · Kỷ lục: <b>${fmtN(towerBest)}</b>`;
      const vaRunsTxt = vaRunsCnt > 0
        ? `Free <b>${fmtN(vaFree)}/${fmtN(vaFreeLimit)}</b> · KNB <b>${fmtN(vaPaid)}/${fmtN(vaPaidLimit)}</b>`
        : '<span style="color:#94a3b8">chưa có dữ liệu</span>';
      panel.innerHTML = `
        <div style="color:#fcd34d;margin-bottom:4px;font-weight:bold">${scopeLabel}</div>
        <div>💸 KNB sử dụng: <b style="color:#f87171">${fmtN(spentTotal)}</b> <span style="color:#94a3b8">(${fmtBd(spentMap)})</span></div>
        <div>💰 KNB kiếm được: <b style="color:#4ade80">${fmtN(earnedTotal)}</b> <span style="color:#94a3b8">(${fmtBd(earnedMap)})</span></div>
        <div>🗼 Số tầng Tháp đã leo / kỷ lục: ${towerTxt}</div>
        <div>⛩️ Vượt Ải hôm nay: ${vaRunsTxt}</div>
        <div>🧩 Mảnh HKMP kiếm được: <b style="color:#fde68a">${fmtN(shardTotal)} mảnh</b> <span style="color:#94a3b8">— ${shardTxt}</span></div>
        <div>🐉 Boss HK đã ăn: ${bossRows.length ? bossRows.join(' | ') : '12h: -; 22h: -'}</div>
      `;
    };
    const openLogsBtn = document.getElementById('openLogsBtn');
    const logsModal = document.getElementById('logsModal');
    const logsScopeSelect = document.getElementById('logsScopeSelect');
    const logsOnlySelectedBtn = document.getElementById('logsOnlySelectedBtn');
    const logsAllTabsBtn = document.getElementById('logsAllTabsBtn');
    const refreshDailyReportBtn = document.getElementById('refreshDailyReportBtn');
    const clearSessionLogsBtn = document.getElementById('clearSessionLogsBtn');
    if (openLogsBtn && logsModal && logsScopeSelect) {
      const getCurrentLogTab = () => (config.layout === 'single' ? activeSingleIndex : selectedTabIndex);
      openLogsBtn.addEventListener('click', () => {
        for (let i = 0; i < config.tabCount; i++) {
          const tel = telemetryMap.get(i);
          if (tel?.lastActionText) recordSessionLog(i, tel.lastActionText);
        }
        const curTab = getCurrentLogTab();
        const curName = telemetryMap.get(curTab)?.charName || config.tabs[curTab]?.label || `Tab ${curTab + 1}`;
        const opts = ['<option value="ALL">Tổng hợp tất cả Tab</option>'];
        for (let i = 0; i < config.tabCount; i++) {
          const nm = telemetryMap.get(i)?.charName || config.tabs[i]?.label || `Tab ${i + 1}`;
          opts.push(`<option value="${i}">Tab ${i + 1} · ${escapeHtml(nm)}</option>`);
        }
        logsScopeSelect.innerHTML = opts.join('');
        logsScopeSelect.value = String(curTab);
        if (logsOnlySelectedBtn) logsOnlySelectedBtn.textContent = `👤 Chỉ acc đang chọn (${curName})`;
        logsModal.classList.remove('hidden');
        void renderMainPcDailyReport(false);
      });
      logsOnlySelectedBtn?.addEventListener('click', () => {
        const curTab = getCurrentLogTab();
        logsScopeSelect.value = String(curTab);
        void renderMainPcDailyReport(false);
      });
      logsAllTabsBtn?.addEventListener('click', () => {
        logsScopeSelect.value = 'ALL';
        void renderMainPcDailyReport(false);
      });
      logsScopeSelect.addEventListener('change', () => void renderMainPcDailyReport(false));
      refreshDailyReportBtn?.addEventListener('click', () => void renderMainPcDailyReport(true));
      clearSessionLogsBtn?.addEventListener('click', () => { sessionLogs.length = 0; void renderMainPcDailyReport(false); });
    }

    document.getElementById('openAccountsBtn').addEventListener('click', openAccountsModal);
    openAutoConfigBtn.addEventListener('click', () => {
      const targetTab = config.layout === 'single' ? activeSingleIndex : selectedTabIndex;
      selectTab(targetTab);
      populateStaticDropdowns();
      loadAutoFormForTab(activeAutoModalTab);
      autoModal.classList.remove('hidden');
    });
    document.getElementById('openUpdateBtn').addEventListener('click', () => {
      updateModal.classList.remove('hidden');
    });
    if (minimizeTrayBtn) {
      minimizeTrayBtn.addEventListener('click', () => {
        window.vlmAPI.minimizeToTray?.().catch(() => {});
      });
    }

    document.querySelectorAll('[data-close]').forEach((btn) => {
      btn.addEventListener('click', () => {
        document.getElementById(btn.dataset.close)?.classList.add('hidden');
      });
    });

    document.getElementById('saveAccountsBtn').addEventListener('click', async () => {
      readAccountsFormIntoConfig();
      for (let i = 0; i < config.tabCount; i++) {
        refreshTabHeaderStatic(i);
      }
      renderSingleTabBar();
      await persistAndPushAll();
      accountsModal.classList.add('hidden');
    });

    document.getElementById('exportJsonBtn').addEventListener('click', async () => {
      readAccountsFormIntoConfig();
      const payload = {
        format: 'volam-idle-pc-accounts-v1',
        exportedAt: new Date().toISOString(),
        accounts: config.tabs.map((t) => ({
          index: t.index,
          label: t.label,
          username: t.username,
          password: t.password,
          characterSlot: t.characterSlot
        }))
      };
      await window.vlmAPI.exportAccountsJson(payload);
    });

    const clearWebCacheBtn = document.getElementById('clearWebCacheBtn');
    if (clearWebCacheBtn) {
      clearWebCacheBtn.addEventListener('click', async () => {
        const confirmed = window.confirm(
          'Xoá toàn bộ lịch sử web và dữ liệu tạm của tất cả 4 tab?\n\nLưu ý: Tài khoản đã lưu và phiên đăng nhập vẫn được giữ nguyên.'
        );
        if (!confirmed) return;

        const origLabel = clearWebCacheBtn.textContent;
        clearWebCacheBtn.disabled = true;
        clearWebCacheBtn.textContent = 'Đang xoá...';
        try {
          for (const wv of webviewMap.values()) {
            try {
              if (typeof wv.clearHistory === 'function') wv.clearHistory();
            } catch (_) {}
          }
          const res = await window.vlmAPI.clearWebCache();
          clearWebCacheBtn.textContent = res && res.ok ? 'Đã xoá lịch sử & dữ liệu tạm ✓' : 'Xoá thất bại';
        } catch (_) {
          clearWebCacheBtn.textContent = 'Xoá thất bại';
        } finally {
          setTimeout(() => {
            clearWebCacheBtn.textContent = origLabel;
            clearWebCacheBtn.disabled = false;
          }, 2500);
        }
      });
    }

    document.getElementById('importJsonBtn').addEventListener('click', async () => {
      const res = await window.vlmAPI.importAccountsJson();
      if (!res.ok || !res.data) return;
      const list = Array.isArray(res.data) ? res.data : res.data.accounts;
      if (!Array.isArray(list)) return;
      list.slice(0, 4).forEach((item, i) => {
        const idx = typeof item.index === 'number' && item.index >= 0 && item.index < 4 ? item.index : i;
        config.tabs[idx].label = item.label || config.tabs[idx].label;
        config.tabs[idx].username = item.username || '';
        config.tabs[idx].password = item.password || '';
        config.tabs[idx].characterSlot = [0, 1, 2].includes(Number(item.characterSlot)) ? Number(item.characterSlot) : 0;
      });
      for (let i = 0; i < config.tabCount; i++) {
        refreshTabHeaderStatic(i);
      }
      renderSingleTabBar();
      await persistAndPushAll();
      openAccountsModal();
    });

    apZoomRange.addEventListener('input', () => setZoomModalControls(apZoomRange.value));
    apZoomPercent.addEventListener('input', () => setZoomModalControls(apZoomPercent.value));
    document.querySelectorAll('.zoom-preset').forEach((btn) => {
      btn.addEventListener('click', () => setZoomModalControls(btn.dataset.zoom));
    });

    document.getElementById('saveSingleAutoBtn').addEventListener('click', async () => {
      const idx = activeAutoModalTab;
      config.disableGpu = Boolean(apDisableGpu && apDisableGpu.checked);
      config.tabs[idx].ultraLight = apUltraLight.checked;
      config.tabs[idx].zoomPercent = clampZoom(apZoomPercent.value);
      config.tabs[idx].autopilot = {
        ...config.tabs[idx].autopilot,
        ...collectAutoForm()
      };
      refreshTabHeaderStatic(idx);
      applyTabZoom(idx);
      syncTopbarFromConfig();
      renderAutoTabStrip();
      await persistAndPushAll();
      autoModal.classList.add('hidden');
    });

    document.getElementById('applyAllTabsAutoBtn').addEventListener('click', async () => {
      const common = collectAutoForm();
      config.disableGpu = Boolean(apDisableGpu && apDisableGpu.checked);
      const ultraAll = apUltraLight.checked;
      const zoomAll = clampZoom(apZoomPercent.value);
      for (let i = 0; i < 4; i++) {
        config.tabs[i].ultraLight = ultraAll;
        config.tabs[i].zoomPercent = zoomAll;
        config.tabs[i].autopilot = {
          ...config.tabs[i].autopilot,
          ...common
        };
        refreshTabHeaderStatic(i);
        applyTabZoom(i);
      }
      syncTopbarFromConfig();
      renderAutoTabStrip();
      await persistAndPushAll();
      autoModal.classList.add('hidden');
    });

    // Updater
    function applyUpdaterIndicator(payload) {
      const state = payload?.state || 'idle';
      currentUpdaterState = state;

      const prefixMap = {
        checking: '⏳ ',
        available: '🔔 ',
        downloading: '⬇️ ',
        downloaded: '✅ ',
        'not-available': '✔ ',
        error: '⚠️ '
      };
      const prefix = prefixMap[state] || '';
      updateStatusBox.textContent = payload?.message ? `${prefix}${payload.message}` : '';

      downloadUpdateBtn.classList.toggle('hidden', state !== 'available');
      installUpdateBtn.classList.toggle('hidden', state !== 'downloaded');

      openUpdateBtn.classList.remove('has-update', 'update-downloading', 'update-ready');
      updateAlertBadge.classList.remove('downloading', 'ready');

      if (state === 'available') {
        openUpdateBtn.classList.add('has-update');
        openUpdateBtn.title = `Có bản cập nhật mới v${payload?.version || ''} — Bấm để tải`;
        updateAlertBadge.textContent = '!';
        updateAlertBadge.classList.remove('hidden');
      } else if (state === 'downloading') {
        openUpdateBtn.classList.add('update-downloading');
        openUpdateBtn.title = payload?.message || 'Đang tải bản cập nhật...';
        updateAlertBadge.textContent = '⬇';
        updateAlertBadge.classList.add('downloading');
        updateAlertBadge.classList.remove('hidden');
      } else if (state === 'downloaded') {
        openUpdateBtn.classList.add('update-ready');
        openUpdateBtn.title = `Đã tải xong v${payload?.version || ''} — Bấm để Cài Đặt & Khởi Động Lại`;
        updateAlertBadge.textContent = '↻';
        updateAlertBadge.classList.add('ready');
        updateAlertBadge.classList.remove('hidden');
      } else {
        openUpdateBtn.title = 'Kiểm tra cập nhật ứng dụng';
        updateAlertBadge.classList.add('hidden');
      }
    }

    document.getElementById('checkUpdateNowBtn').addEventListener('click', () => {
      window.vlmAPI.checkUpdate();
    });
    downloadUpdateBtn.addEventListener('click', () => {
      window.vlmAPI.downloadUpdate();
    });
    installUpdateBtn.addEventListener('click', () => {
      window.vlmAPI.installUpdate();
    });

    window.vlmAPI.onUpdaterStatus((payload) => {
      applyUpdaterIndicator(payload);
    });
  }

  function startAutoUpdateMonitor() {
    const runSilentCheck = () => {
      if (['checking', 'available', 'downloading', 'downloaded'].includes(currentUpdaterState)) return;
      window.vlmAPI.checkUpdate().catch(() => {});
    };
    setTimeout(runSilentCheck, 1500);
    setInterval(runSilentCheck, 30 * 60 * 1000);
  }

  function escapeHtml(str) {
    return String(str || '').replace(/[&<>"']/g, (c) => ({
      '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'
    }[c]));
  }

  function escapeAttr(str) {
    return escapeHtml(str);
  }
})();
