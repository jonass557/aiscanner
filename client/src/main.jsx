import React from 'react';
import ReactDOM from 'react-dom/client';
import { BrowserRouter } from 'react-router-dom';
import toast, { Toaster, ToastBar } from 'react-hot-toast';
import { X } from 'lucide-react';
import App from './App.jsx';
import { AuthProvider } from './context/AuthContext.jsx';
import { ThemeProvider } from './context/ThemeContext.jsx';
import { LanguageProvider } from './context/LanguageContext.jsx';
import './index.css';

// Fallback PWA install prompt capture (preserves any prompt already captured early by /pwa-capture.js)
if (typeof window !== 'undefined' && !window.__aiscannerPwaInitialized) {
  window.__aiscannerPwaInitialized = true;
  window.__deferredPwaPrompt = window.__deferredPwaPrompt || null;
  window.addEventListener('beforeinstallprompt', (e) => {
    e.preventDefault();
    window.__deferredPwaPrompt = e;
    window.dispatchEvent(new CustomEvent('aiscanner:pwa-prompt-ready'));
  });
  window.addEventListener('appinstalled', () => {
    window.__deferredPwaPrompt = null;
    window.dispatchEvent(new CustomEvent('aiscanner:pwa-installed'));
  });

  if ('serviceWorker' in navigator && import.meta.env.PROD) {
    window.addEventListener('load', () => {
      navigator.serviceWorker.register('/sw.js', { scope: '/' }).catch(() => {});
    });
  }
}

ReactDOM.createRoot(document.getElementById('root')).render(
  <React.StrictMode>
    <BrowserRouter>
      <LanguageProvider>
        <ThemeProvider>
          <AuthProvider>
            <App />
            <Toaster
              position="top-right"
              toastOptions={{
                duration: 5000,
                style: { borderRadius: '12px', background: '#1f2937', color: '#fff' },
              }}
            >
              {(t) => (
                <ToastBar toast={t}>
                  {({ icon, message }) => (
                    <div className="flex items-center gap-2">
                      {icon}
                      <div className="flex-1 text-sm leading-snug">{message}</div>
                      {t.type !== 'loading' && (
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            toast.dismiss(t.id);
                          }}
                          aria-label="Fermer la notification"
                          className="ml-1 shrink-0 rounded-lg p-1 text-gray-400 hover:bg-white/10 hover:text-white transition"
                        >
                          <X className="h-3.5 w-3.5" />
                        </button>
                      )}
                    </div>
                  )}
                </ToastBar>
              )}
            </Toaster>
          </AuthProvider>
        </ThemeProvider>
      </LanguageProvider>
    </BrowserRouter>
  </React.StrictMode>
);
