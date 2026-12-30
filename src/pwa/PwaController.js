import { registerSW } from 'virtual:pwa-register';

/**
 * Lightweight PWA controller handling:
 * - Service Worker registration & auto-update
 * - Native install prompt (Windows, Mac, Android Chrome/Edge)
 * - Guided iOS Safari "Add to Home Screen" modal (iPhone / iPad)
 * - Standalone detection (hides install buttons once installed)
 * - Non-intrusive offline status indicator
 */
export function initPwaController() {
  // In dev mode, unregister any previously installed dev SW so module updates are never stale.
  // In production builds, register the Workbox PWA Service Worker cleanly.
  if (import.meta.env.DEV) {
    if (typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      navigator.serviceWorker
        .getRegistrations()
        .then((regs) => {
          for (const reg of regs) {
            reg.unregister().catch(() => {});
          }
        })
        .catch(() => {});
    }
  } else {
    try {
      registerSW({
        immediate: true,
        onRegisteredSW(_swUrl, r) {
          if (r) {
            setInterval(() => {
              r.update().catch(() => {});
            }, 60 * 60 * 1000);
          }
        },
        onRegisterError() {
          // Ignore registration errors in restricted preview iframes
        },
      });
    } catch (_err) {
      // Graceful no-op if SW API is unavailable
    }
  }

  const installButtons = Array.from(document.querySelectorAll('[data-pwa-install-btn]'));
  const iosModal = document.getElementById('pwa-ios-modal');
  const iosCloseBtn = document.getElementById('btn-pwa-ios-close');
  const offlineBanner = document.getElementById('pwa-offline-banner');

  let deferredPrompt = null;

  const isStandalone = () =>
    window.matchMedia('(display-mode: standalone)').matches ||
    window.navigator.standalone === true;

  const isIOSDevice = () => {
    const ua = window.navigator.userAgent.toLowerCase();
    const isAppleTouch =
      /iphone|ipad|ipod/.test(ua) ||
      (navigator.platform === 'MacIntel' && navigator.maxTouchPoints > 1);
    return isAppleTouch;
  };

  const iosTitleEl = document.getElementById('pwa-ios-title');
  const iosCopyEl = iosModal ? iosModal.querySelector('.pwa-ios-copy') : null;

  function syncInstallButtons() {
    const installed = isStandalone();
    const ios = isIOSDevice();
    const canShow = !installed;

    for (const btn of installButtons) {
      btn.classList.toggle('hidden', !canShow);
      const labelEl = btn.querySelector('.pwa-install-label');
      if (labelEl) {
        labelEl.textContent = deferredPrompt
          ? 'Instalar app'
          : ios
            ? 'Instalar en iOS'
            : 'Instalar app';
      }
    }
  }

  function openInstallGuide(mode = 'desktop') {
    if (!iosModal) return;
    const inIframe = (() => {
      try {
        return window.self !== window.top;
      } catch {
        return true;
      }
    })();

    if (iosTitleEl && iosCopyEl) {
      if (mode === 'ios') {
        iosTitleEl.textContent = 'Instalar en iPhone / iPad';
        iosCopyEl.innerHTML =
          '1. Toca el botón <strong>Compartir</strong> en la barra inferior de Safari.<br />' +
          '2. Desliza y selecciona <strong>Agregar a inicio</strong> para abrir Desk Racer como app.';
      } else if (inIframe) {
        iosTitleEl.textContent = 'Instalar Desk Racer (PWA)';
        iosCopyEl.innerHTML =
          '1. Abre la aplicación en una <strong>pestaña nueva del navegador</strong> (fuera de esta vista previa), ya que los navegadores bloquean instalar PWAs dentro de un marco integrado.<br />' +
          '2. En <strong>Chrome / Edge (PC o Android)</strong> pulsa este mismo botón <strong>Instalar app</strong> o elige <strong>Menú (⋮) → Instalar Desk Racer / Agregar a pantalla principal</strong>.';
      } else {
        iosTitleEl.textContent = 'Instalar Desk Racer (PWA)';
        iosCopyEl.innerHTML =
          '1. En <strong>Chrome / Edge (PC)</strong> haz clic en el ícono de instalar en la barra de direcciones o abre <strong>Menú (⋮) → Guardar y compartir → Instalar Desk Racer</strong>.<br />' +
          '2. En <strong>Android</strong> abre <strong>Menú (⋮) → Instalar aplicación</strong>.<br />' +
          '3. En <strong>Safari Mac</strong> usa <strong>Archivo → Agregar al Dock</strong>.';
      }
    }
    iosModal.classList.remove('hidden');
  }

  function closeIosGuide() {
    if (iosModal) {
      iosModal.classList.add('hidden');
    }
  }

  async function handleInstallClick(e) {
    if (e) {
      e.preventDefault();
      e.stopPropagation();
    }
    if (deferredPrompt) {
      try {
        await deferredPrompt.prompt();
        const choice = await deferredPrompt.userChoice;
        if (choice && choice.outcome === 'accepted') {
          deferredPrompt = null;
        }
      } catch (_err) {
        // Ignore prompt dismissal errors
      }
      syncInstallButtons();
      return;
    }
    openInstallGuide(isIOSDevice() ? 'ios' : 'desktop');
  }

  for (const btn of installButtons) {
    btn.addEventListener('click', handleInstallClick);
  }

  if (iosCloseBtn) {
    iosCloseBtn.addEventListener('click', (e) => {
      e.stopPropagation();
      closeIosGuide();
    });
  }

  if (iosModal) {
    iosModal.addEventListener('click', (e) => {
      if (e.target === iosModal) {
        closeIosGuide();
      }
    });
  }

  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    deferredPrompt = e;
    syncInstallButtons();
  });

  window.addEventListener('appinstalled', () => {
    deferredPrompt = null;
    closeIosGuide();
    syncInstallButtons();
  });

  // Offline / Online indicator
  function syncOnlineStatus() {
    if (!offlineBanner) return;
    const online = typeof navigator !== 'undefined' ? navigator.onLine : true;
    offlineBanner.classList.toggle('hidden', online);
  }

  window.addEventListener('online', syncOnlineStatus);
  window.addEventListener('offline', syncOnlineStatus);

  syncInstallButtons();
  syncOnlineStatus();

  return {
    syncInstallButtons,
  };
}
