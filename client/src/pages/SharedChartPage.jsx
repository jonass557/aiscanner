import { useEffect, useState, lazy, Suspense } from 'react';
import { Link, useParams } from 'react-router-dom';
import { ArrowRight, AlertTriangle } from 'lucide-react';
import PublicNavbar from '../components/layout/PublicNavbar.jsx';
import PublicFooter from '../components/layout/PublicFooter.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import { shareApi } from '../services/endpoints.js';
import { useLanguage } from '../context/LanguageContext.jsx';
import { savePostAuthRedirect } from '../utils/authRedirect.js';

const Backtesting = lazy(() => import('./dashboard/Backtesting.jsx'));

/**
 * Public viewer for a shared chart analysis link (/share/chart/:shareId).
 * Displays the sharer's exact trading pair, timeframe, replay candle, and all
 * drawn annotations/rectangles/trendlines on the interactive chart interface.
 */
export default function SharedChartPage() {
  const { shareId } = useParams();
  const { lang } = useLanguage();
  const isEn = lang === 'en';

  const [loading, setLoading] = useState(true);
  const [sharedChart, setSharedChart] = useState(null);
  const [error, setError] = useState('');

  useEffect(() => {
    let cancelled = false;
    setLoading(true);
    setError('');

    shareApi
      .getChartShare(shareId)
      .then(({ data }) => {
        if (cancelled) return;
        const doc = data?.data?.sharedChart || null;
        if (!doc) {
          setError(isEn ? 'Shared analysis not found.' : 'Analyse partagée introuvable.');
          return;
        }
        setSharedChart(doc);
        if (doc.referralCode) {
          try {
            localStorage.setItem('ai_scanner_ref', String(doc.referralCode).toUpperCase());
          } catch {}
        }
        savePostAuthRedirect(`/share/chart/${doc.shareId}`);
      })
      .catch((err) => {
        if (cancelled) return;
        setError(
          err?.response?.data?.message ||
            (isEn ? 'This shared analysis could not be found.' : 'Cette analyse partagée est introuvable.')
        );
      })
      .finally(() => {
        if (!cancelled) setLoading(false);
      });

    return () => {
      cancelled = true;
    };
  }, [shareId, isEn]);

  if (loading) {
    return (
      <div className="min-h-screen bg-[#090d16] flex items-center justify-center">
        <Spinner />
      </div>
    );
  }

  if (error || !sharedChart) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <PublicNavbar />
        <main className="mx-auto max-w-2xl px-6 pt-32 pb-24 text-center">
          <div className="mx-auto mb-4 flex h-14 w-14 items-center justify-center rounded-2xl border border-amber-500/30 bg-amber-500/10 text-amber-400">
            <AlertTriangle className="h-7 w-7" />
          </div>
          <h1 className="text-2xl sm:text-3xl font-black text-white">
            {isEn ? 'Shared Analysis Not Found' : 'Analyse partagée introuvable'}
          </h1>
          <p className="mt-3 text-sm text-slate-400">{error}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <Link
              to="/feature/backtesting"
              className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 to-emerald-400 px-6 py-3 text-sm font-black text-slate-950"
            >
              {isEn ? 'Open Live Chart' : 'Ouvrir le graphique live'} <ArrowRight className="h-4 w-4" />
            </Link>
          </div>
        </main>
        <PublicFooter />
      </div>
    );
  }

  return (
    <Suspense fallback={<Spinner />}>
      <Backtesting guestPreview sharedAnalysis={sharedChart} />
    </Suspense>
  );
}
