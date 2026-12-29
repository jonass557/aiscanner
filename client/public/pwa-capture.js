// Synchronous early PWA install prompt capture (loaded from <head> before deferred ES modules)
(function () {
  if (typeof window === 'undefined') return;
  if (window.__aiscannerPwaInitialized) return;
  window.__aiscannerPwaInitialized = true;
  window.__deferredPwaPrompt = window.__deferredPwaPrompt || null;

  window.addEventListener('beforeinstallprompt', function (e) {
    e.preventDefault();
    window.__deferredPwaPrompt = e;
    window.dispatchEvent(new CustomEvent('aiscanner:pwa-prompt-ready'));
  });

  window.addEventListener('appinstalled', function () {
    window.__deferredPwaPrompt = null;
    window.dispatchEvent(new CustomEvent('aiscanner:pwa-installed'));
  });

  if ('serviceWorker' in navigator) {
    var host = window.location.hostname;
    var isSecure = window.location.protocol === 'https:' || host === 'localhost' || host === '127.0.0.1';
    if (isSecure) {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(function () {});
    }
  }
})();
