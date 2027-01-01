// Cô lập hoàn toàn nút Cập Nhật & tự kiểm tra bản mới (tách khỏi renderer.js để lỗi ở tính năng khác không làm liệt Cập Nhật)
(function () {
  try {
    const appVersionBadge = document.getElementById('appVersionBadge');
    const updateModal = document.getElementById('updateModal');
    const openUpdateBtn = document.getElementById('openUpdateBtn');
    const updateAlertBadge = document.getElementById('updateAlertBadge');
    const updateStatusBox = document.getElementById('updateStatusBox');
    const checkUpdateNowBtn = document.getElementById('checkUpdateNowBtn');
    const downloadUpdateBtn = document.getElementById('downloadUpdateBtn');
    const installUpdateBtn = document.getElementById('installUpdateBtn');
    let currentUpdaterState = 'idle';

    if (appVersionBadge && window.vlmAPI?.getVersion) {
      window.vlmAPI.getVersion().then((ver) => {
        if (ver && !appVersionBadge.textContent.trim()) {
          appVersionBadge.textContent = `v${ver}`;
        }
      }).catch(() => {});
    }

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
      if (updateStatusBox) {
        updateStatusBox.textContent = payload?.message ? `${prefix}${payload.message}` : '';
      }

      if (downloadUpdateBtn) downloadUpdateBtn.classList.toggle('hidden', state !== 'available');
      if (installUpdateBtn) installUpdateBtn.classList.toggle('hidden', state !== 'downloaded');

      if (openUpdateBtn) {
        openUpdateBtn.classList.remove('has-update', 'update-downloading', 'update-ready');
      }
      if (updateAlertBadge) {
        updateAlertBadge.classList.remove('downloading', 'ready');
      }

      if (state === 'available') {
        if (openUpdateBtn) {
          openUpdateBtn.classList.add('has-update');
          openUpdateBtn.title = `Có bản cập nhật mới v${payload?.version || ''} — Bấm để tải`;
        }
        if (updateAlertBadge) {
          updateAlertBadge.textContent = '!';
          updateAlertBadge.classList.remove('hidden');
        }
      } else if (state === 'downloading') {
        if (openUpdateBtn) {
          openUpdateBtn.classList.add('update-downloading');
          openUpdateBtn.title = payload?.message || 'Đang tải bản cập nhật...';
        }
        if (updateAlertBadge) {
          updateAlertBadge.textContent = '⬇';
          updateAlertBadge.classList.add('downloading');
          updateAlertBadge.classList.remove('hidden');
        }
      } else if (state === 'downloaded') {
        if (openUpdateBtn) {
          openUpdateBtn.classList.add('update-ready');
          openUpdateBtn.title = `Đã tải xong v${payload?.version || ''} — Bấm để Cài Đặt & Khởi Động Lại`;
        }
        if (updateAlertBadge) {
          updateAlertBadge.textContent = '↻';
          updateAlertBadge.classList.add('ready');
          updateAlertBadge.classList.remove('hidden');
        }
      } else {
        if (openUpdateBtn) openUpdateBtn.title = 'Kiểm tra cập nhật ứng dụng';
        if (updateAlertBadge) updateAlertBadge.classList.add('hidden');
      }
    }

    if (openUpdateBtn && updateModal) {
      openUpdateBtn.addEventListener('click', () => {
        updateModal.classList.remove('hidden');
      });
    }
    if (updateModal) {
      updateModal.querySelectorAll('[data-close="updateModal"]').forEach((btn) => {
        btn.addEventListener('click', () => {
          updateModal.classList.add('hidden');
        });
      });
    }
    if (checkUpdateNowBtn) {
      checkUpdateNowBtn.addEventListener('click', () => {
        window.vlmAPI?.checkUpdate?.().catch(() => {});
      });
    }
    if (downloadUpdateBtn) {
      downloadUpdateBtn.addEventListener('click', () => {
        window.vlmAPI?.downloadUpdate?.().catch(() => {});
      });
    }
    if (installUpdateBtn) {
      installUpdateBtn.addEventListener('click', () => {
        window.vlmAPI?.installUpdate?.().catch(() => {});
      });
    }
    if (window.vlmAPI?.onUpdaterStatus) {
      window.vlmAPI.onUpdaterStatus((payload) => {
        applyUpdaterIndicator(payload);
      });
    }

    const runSilentCheck = () => {
      if (['checking', 'available', 'downloading', 'downloaded'].includes(currentUpdaterState)) return;
      window.vlmAPI?.checkUpdate?.().catch(() => {});
    };
    setTimeout(runSilentCheck, 1500);
    setInterval(runSilentCheck, 30 * 60 * 1000);
  } catch (err) {
    console.error('[updater-isolated] Lỗi khởi tạo cập nhật:', err);
  }
})();
