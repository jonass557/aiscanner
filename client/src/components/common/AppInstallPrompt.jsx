import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import { Download, Smartphone, X, Share, PlusSquare, CheckCircle2, Sparkles } from 'lucide-react';
import { useLanguage } from '../../context/LanguageContext.jsx';

const DISMISS_KEY = 'aiscanner_app_install_dismissed_at';
const DISMISS_TTL_MS = 24 * 60 * 60 * 1000; // 24 hours snooze on "Plus tard"

function detectIsStandalone() {
  if (typeof window === 'undefined') return false;
  return Boolean(
    window.matchMedia?.('(display-mode: standalone)')?.matches ||
      window.navigator?.standalone === true
  );
}

function detectIsIos() {
  if (typeof navigator === 'undefined') return false;
  return /iPad|iPhone|iPod/.test(navigator.userAgent) && !window.MSStream;
}

function detectIsAndroidInAppBrowser() {
  if (typeof navigator === 'undefined') return false;
  const ua = navigator.userAgent || '';
  return /Android/i.test(ua) && /(FBAN|FBAV|Instagram|WhatsApp|Line|Snapchat|TikTok|Telegram|wv\))/i.test(ua);
}

function waitForDeferredPrompt(timeoutMs = 1800) {
  return new Promise((resolve) => {
    if (typeof window === 'undefined') return resolve(null);
    if (window.__deferredPwaPrompt) return resolve(window.__deferredPwaPrompt);
    let settled = false;
    const onReady = () => {
      if (settled) return;
      settled = true;
      window.removeEventListener('aiscanner:pwa-prompt-ready', onReady);
      clearTimeout(timer);
      resolve(window.__deferredPwaPrompt || null);
    };
    const timer = setTimeout(() => {
      if (settled) return;
      settled = true;
      window.removeEventListener('aiscanner:pwa-prompt-ready', onReady);
      resolve(window.__deferredPwaPrompt || null);
    }, timeoutMs);
    window.addEventListener('aiscanner:pwa-prompt-ready', onReady);
  });
}

/**
 * Dashboard App Download / Install Notification Banner & Modal Guide.
 * - Automatically notifies users upon entering their dashboard to download/install the AIScanner app.
 * - Uses native 1-click PWA install (`beforeinstallprompt`) on Android/Chrome/Edge/PC.
 * - Shows a clear 2-step install guide on iOS Safari or browsers without native prompt.
 * - Automatically hides when already running inside the installed standalone app.
 */
export default function AppInstallPrompt({ compactTrigger = false, onCloseExternal = null }) {
  const { lang } = useLanguage();
  const isEn = lang === 'en';

  const [isInstalled, setIsInstalled] = useState(() => detectIsStandalone());
  const [deferredPrompt, setDeferredPrompt] = useState(() =>
    typeof window !== 'undefined' ? window.__deferredPwaPrompt || null : null
  );
  const [dismissed, setDismissed] = useState(() => {
    try {
      const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
      return ts > 0 && Date.now() - ts < DISMISS_TTL_MS;
    } catch {
      return false;
    }
  });
  const [showManualModal, setShowManualModal] = useState(false);
  const [installing, setInstalling] = useState(false);

  const isIos = detectIsIos();

  useEffect(() => {
    const onPromptReady = () => {
      if (window.__deferredPwaPrompt) {
        setDeferredPrompt(window.__deferredPwaPrompt);
      }
    };
    const onInstalled = () => {
      setIsInstalled(true);
      setDeferredPrompt(null);
      setShowManualModal(false);
      toast.success(
        isEn
          ? 'AIScanner app installed successfully!'
          : 'Application AIScanner installée avec succès !'
      );
    };
    window.addEventListener('aiscanner:pwa-prompt-ready', onPromptReady);
    window.addEventListener('aiscanner:pwa-installed', onInstalled);
    return () => {
      window.removeEventListener('aiscanner:pwa-prompt-ready', onPromptReady);
      window.removeEventListener('aiscanner:pwa-installed', onInstalled);
    };
  }, [isEn]);

  const handleInstallClick = useCallback(async () => {
    let promptEvent =
      deferredPrompt || (typeof window !== 'undefined' ? window.__deferredPwaPrompt : null);

    // If user clicked right after loading before SW finished activating, wait briefly for the native prompt
    if (!promptEvent && !isIos && typeof navigator !== 'undefined' && 'serviceWorker' in navigator) {
      setInstalling(true);
      try {
        await navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
        promptEvent = await waitForDeferredPrompt(1800);
        if (promptEvent) setDeferredPrompt(promptEvent);
      } finally {
        setInstalling(false);
      }
    }

    if (promptEvent && typeof promptEvent.prompt === 'function') {
      setInstalling(true);
      try {
        await promptEvent.prompt();
        const choice = await promptEvent.userChoice;
        if (choice?.outcome === 'accepted') {
          setIsInstalled(true);
          window.__deferredPwaPrompt = null;
          setDeferredPrompt(null);
          toast.success(
            isEn ? 'Installing AIScanner app…' : 'Téléchargement et installation d’AIScanner en cours…'
          );
        }
      } catch {
        setShowManualModal(true);
      } finally {
        setInstalling(false);
      }
      return;
    }

    // Android in-app WebView (WhatsApp, Facebook, Instagram...) blocks native PWA install -> open in Chrome automatically
    if (detectIsAndroidInAppBrowser() && typeof window !== 'undefined') {
      const targetUrl = `${window.location.host}${window.location.pathname}${window.location.search}`;
      window.location.href = `intent://${targetUrl}#Intent;scheme=https;package=com.android.chrome;end`;
      return;
    }

    // iOS Safari or browser without native Web Install API -> show crisp visual install guide
    setShowManualModal(true);
  }, [deferredPrompt, isEn, isIos]);

  const handleDismiss = () => {
    setDismissed(true);
    try {
      localStorage.setItem(DISMISS_KEY, String(Date.now()));
    } catch {}
    onCloseExternal?.();
  };

  if (isInstalled) return null;

  const manualModal = showManualModal && (
    <div
      className="fixed inset-0 z-[170] flex items-center justify-center bg-black/75 p-4 backdrop-blur-sm"
      onClick={() => setShowManualModal(false)}
    >
      <div
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-md rounded-2xl border border-cyan-500/40 bg-[#0d1428] p-5 sm:p-6 text-slate-100 shadow-2xl space-y-4"
      >
        <div className="flex items-start justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-emerald-400 text-slate-950 shadow-lg">
              <Smartphone className="h-5 w-5" />
            </div>
            <div>
              <h3 className="text-sm sm:text-base font-black text-white">
                {isEn ? 'Install AIScanner App' : 'Télécharger l’application AIScanner'}
              </h3>
              <p className="text-[11px] text-slate-400">
                {isIos
                  ? 'iPhone / iPad (Safari)'
                  : isEn
                  ? 'Android, Windows & Mac'
                  : 'Android, Windows & Mac'}
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={() => setShowManualModal(false)}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>

        {isIos ? (
          <ol className="space-y-2.5 text-xs text-slate-200">
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <Share className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong>1.</strong>{' '}
                {isEn
                  ? 'Tap the Share button at the bottom of Safari.'
                  : 'Appuyez sur le bouton Partager en bas de votre écran Safari.'}
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <PlusSquare className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>2.</strong>{' '}
                {isEn
                  ? 'Scroll down and tap "Add to Home Screen", then tap "Add".'
                  : 'Faites défiler et touchez « Sur l’écran d’accueil », puis appuyez sur « Ajouter ».'}
              </span>
            </li>
          </ol>
        ) : (
          <ol className="space-y-2.5 text-xs text-slate-200">
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <Download className="h-4 w-4 text-cyan-400 shrink-0 mt-0.5" />
              <span>
                <strong>1.</strong>{' '}
                {isEn
                  ? 'Open your browser menu (⋮ at top-right on Chrome/Android or the install icon in the address bar on PC).'
                  : 'Ouvrez le menu de votre navigateur (⋮ en haut à droite sur Chrome/Android ou l’icône d’installation dans la barre d’adresse sur PC).'}
              </span>
            </li>
            <li className="flex items-start gap-2.5 rounded-xl border border-slate-800 bg-slate-900/70 p-3">
              <CheckCircle2 className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
              <span>
                <strong>2.</strong>{' '}
                {isEn
                  ? 'Tap "Install app" or "Add to Home screen" to launch AIScanner in full screen like a native app.'
                  : 'Cliquez sur « Installer l’application » ou « Ajouter à l’écran d’accueil » pour profiter d’AIScanner en plein écran.'}
              </span>
            </li>
          </ol>
        )}

        <div className="flex justify-end">
          <button
            type="button"
            onClick={() => setShowManualModal(false)}
            className="rounded-xl bg-cyan-500 hover:bg-cyan-400 px-4 py-2 text-xs font-black text-slate-950 transition"
          >
            {isEn ? 'Got it' : 'Compris'}
          </button>
        </div>
      </div>
    </div>
  );

  // Compact topbar trigger button (always available even after dismissing the notification banner)
  if (compactTrigger) {
    return (
      <>
        <button
          type="button"
          onClick={handleInstallClick}
          disabled={installing}
          className="flex items-center gap-1 rounded-lg border border-emerald-500/40 bg-emerald-500/15 px-2 py-1 sm:px-2.5 text-[10px] sm:text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition whitespace-nowrap shrink-0"
          title={isEn ? 'Download AIScanner App' : 'Télécharger l’application AIScanner'}
        >
          <Download className="h-3 w-3 sm:h-3.5 sm:w-3.5 shrink-0" />
          <span className="hidden md:inline">{isEn ? 'Install App' : 'Télécharger l’App'}</span>
        </button>
        {manualModal}
      </>
    );
  }

  if (dismissed) return manualModal;

  return (
    <>
      <div className="mb-4 rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-[#0e1934] via-[#101e3d] to-[#0c1b30] px-4 py-3 shadow-lg shadow-cyan-950/40 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
        <div className="flex items-start sm:items-center gap-3 min-w-0">
          <div className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-400 via-teal-400 to-emerald-500 text-slate-950 shadow-md shadow-cyan-500/25">
            <Smartphone className="h-5 w-5" />
          </div>
          <div className="min-w-0">
            <div className="flex items-center gap-1.5">
              <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/20 border border-emerald-500/35 px-2 py-0.5 text-[9.5px] font-black uppercase tracking-wider text-emerald-300">
                <Sparkles className="h-2.5 w-2.5" />
                {isEn ? 'Official App' : 'Application Officielle'}
              </span>
              <span className="text-xs sm:text-sm font-black text-white truncate">
                {isEn ? 'Download the AIScanner App' : 'Téléchargez l’application AIScanner'}
              </span>
            </div>
            <p className="mt-0.5 text-[11px] sm:text-xs text-slate-300 leading-snug">
              {isEn
                ? 'Install AIScanner on your phone or PC for instant 1-tap access to live charts, AI scans & real-time alerts.'
                : 'Installez AIScanner sur votre téléphone ou PC pour accéder en 1 clic à vos graphiques, scans IA et alertes en plein écran.'}
            </p>
          </div>
        </div>

        <div className="flex items-center gap-2 shrink-0 justify-end">
          <button
            type="button"
            onClick={handleInstallClick}
            disabled={installing}
            className="inline-flex items-center gap-1.5 rounded-xl bg-gradient-to-r from-cyan-400 to-emerald-400 hover:brightness-110 px-3.5 py-2 text-xs font-black text-slate-950 shadow-md shadow-cyan-500/20 transition whitespace-nowrap"
          >
            <Download className="h-3.5 w-3.5" />
            <span>
              {installing
                ? isEn
                  ? 'Installing…'
                  : 'Installation…'
                : isEn
                ? 'Download App'
                : 'Télécharger l’application'}
            </span>
          </button>
          <button
            type="button"
            onClick={handleDismiss}
            className="rounded-lg border border-slate-700/80 px-2.5 py-2 text-[11px] font-semibold text-slate-400 hover:bg-slate-800 hover:text-white transition"
            title={isEn ? 'Remind me later' : 'Plus tard'}
          >
            <X className="h-3.5 w-3.5" />
          </button>
        </div>
      </div>
      {manualModal}
    </>
  );
}
