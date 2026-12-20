import { useEffect, useState, lazy, Suspense } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import {
  ArrowRight,
  CheckCircle2,
  Gift,
  Lock,
  LogIn,
  Share2,
  Sparkles,
  UserPlus,
  Zap,
} from 'lucide-react';
import PublicNavbar from '../components/layout/PublicNavbar.jsx';
import PublicFooter from '../components/layout/PublicFooter.jsx';
import Spinner from '../components/ui/Spinner.jsx';
import { useAuth } from '../context/AuthContext.jsx';
import { paymentApi } from '../services/endpoints.js';
import { getFeatureBySlug, shareFeatureLink } from '../utils/featureCatalog.js';
import { savePostAuthRedirect } from '../utils/authRedirect.js';

const Backtesting = lazy(() => import('./dashboard/Backtesting.jsx'));

/**
 * Public landing interface for any shared feature link (/feature/:slug).
 * - Authenticated users are forwarded straight into the live feature inside /dashboard.
 * - Guests see the feature's interface preview, Free Plan / Free Trial details,
 *   and clear Sign Up / Login CTAs that redirect straight back to this feature after auth.
 */
export default function FeatureSharePage() {
  const { slug } = useParams();
  const [searchParams] = useSearchParams();
  const navigate = useNavigate();
  const { isAuthenticated, loading, user } = useAuth();

  const feature = getFeatureBySlug(slug);
  const [trialDays, setTrialDays] = useState(7);
  const [freeTrialEnabled, setFreeTrialEnabled] = useState(true);

  useEffect(() => {
    const ref = (searchParams.get('ref') || '').trim().toUpperCase();
    if (ref) {
      localStorage.setItem('ai_scanner_ref', ref);
    }
  }, [searchParams]);

  useEffect(() => {
    if (feature) {
      savePostAuthRedirect(feature.dashboardPath);
    }
  }, [feature]);

  useEffect(() => {
    if (!loading && isAuthenticated && feature) {
      navigate(feature.dashboardPath, { replace: true });
    }
  }, [loading, isAuthenticated, feature, navigate]);

  useEffect(() => {
    paymentApi
      .getConfig()
      .then(({ data }) => {
        const d = data?.data || {};
        setFreeTrialEnabled(d.freeTrialEnabled !== false);
        if (Number(d.freeTrialDays) > 0) setTrialDays(Number(d.freeTrialDays));
      })
      .catch(() => {});
  }, []);

  if (!feature) {
    return (
      <div className="min-h-screen bg-slate-950 text-slate-100">
        <PublicNavbar />
        <main className="mx-auto max-w-2xl px-6 pt-32 pb-24 text-center">
          <h1 className="text-3xl font-black text-white">Fonctionnalité introuvable</h1>
          <p className="mt-3 text-sm text-slate-400">
            Ce lien de partage ne correspond à aucune fonctionnalité active.
          </p>
          <Link
            to="/tools"
            className="mt-6 inline-flex items-center gap-2 rounded-xl bg-cyan-500 px-6 py-3 text-sm font-bold text-slate-950"
          >
            Découvrir tous les outils <ArrowRight className="h-4 w-4" />
          </Link>
        </main>
        <PublicFooter />
      </div>
    );
  }

  // Shared Backtesting & Replay link lands directly on the live interactive chart & backtesting UI
  // in guest preview mode (with Sign In / Create Free Account header bar).
  if (feature.slug === 'backtesting' && !isAuthenticated) {
    return (
      <Suspense fallback={<Spinner />}>
        <Backtesting guestPreview />
      </Suspense>
    );
  }

  const refParam = (searchParams.get('ref') || '').trim().toUpperCase();
  const refQuery = refParam ? `&ref=${encodeURIComponent(refParam)}` : '';
  const redirectQuery = encodeURIComponent(feature.dashboardPath);
  const signupPlan = feature.isFreeIncluded ? 'free' : '1mois';
  const registerUrl = `/register?plan=${signupPlan}&redirect=${redirectQuery}${refQuery}`;
  const trialRegisterUrl = `/register?plan=1mois&redirect=${redirectQuery}${refQuery}`;
  const loginUrl = `/login?redirect=${redirectQuery}`;

  const handleShare = async () => {
    try {
      const res = await shareFeatureLink({
        slug: feature.slug,
        title: feature.title,
        referralCode: user?.referralCode || refParam,
      });
      if (res.method === 'clipboard') {
        toast.success('Lien de partage copié !');
      }
    } catch {
      toast.error('Impossible de copier le lien.');
    }
  };

  return (
    <div className="min-h-screen bg-slate-950 text-slate-100">
      <PublicNavbar />

      <main className="relative pt-28 pb-20 px-4 sm:px-6">
        <div className="pointer-events-none fixed -top-24 left-1/3 h-80 w-80 rounded-full bg-cyan-500/15 blur-[130px]" />

        <div className="mx-auto max-w-5xl">
          {/* Header card */}
          <div className="rounded-3xl border border-slate-800 bg-slate-900/85 p-6 sm:p-10 shadow-2xl backdrop-blur-xl">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex flex-wrap items-center gap-2">
                <span
                  className={`inline-flex items-center gap-1.5 rounded-full bg-gradient-to-r ${feature.gradient} px-3.5 py-1 text-[11px] font-black uppercase tracking-wider text-slate-950`}
                >
                  <Sparkles className="h-3.5 w-3.5" />
                  {feature.badge}
                </span>
                {feature.isFreeIncluded ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-emerald-500/40 bg-emerald-500/15 px-3 py-1 text-[11px] font-bold text-emerald-300">
                    <Zap className="h-3.5 w-3.5" />
                    Inclus dans le Plan Gratuit
                  </span>
                ) : freeTrialEnabled ? (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-cyan-500/40 bg-cyan-500/15 px-3 py-1 text-[11px] font-bold text-cyan-300">
                    <Gift className="h-3.5 w-3.5" />
                    Essai Gratuit {trialDays} {trialDays === 1 ? 'Jour' : 'Jours'} Inclus
                  </span>
                ) : (
                  <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-3 py-1 text-[11px] font-bold text-amber-300">
                    Plan Payant
                  </span>
                )}
              </div>

              <button
                type="button"
                onClick={handleShare}
                className="inline-flex items-center gap-1.5 rounded-xl border border-slate-700 bg-slate-800/80 px-3 py-1.5 text-xs font-bold text-slate-200 hover:border-cyan-500/50 hover:text-white transition"
              >
                <Share2 className="h-3.5 w-3.5 text-cyan-400" />
                Partager
              </button>
            </div>

            <h1 className="mt-5 text-3xl sm:text-5xl font-black tracking-tight text-white">
              {feature.title}
            </h1>
            <p className="mt-3 text-base sm:text-lg text-cyan-200/90 font-medium">{feature.tagline}</p>
            <p className="mt-2 text-sm leading-relaxed text-slate-300 max-w-3xl">{feature.description}</p>

            {/* Interactive workspace preview frame */}
            <div className="relative mt-8 overflow-hidden rounded-2xl border border-slate-700/80 bg-[#080e1f] p-6 sm:p-8">
              <div className="flex items-center justify-between border-b border-slate-800 pb-3 text-xs text-slate-400">
                <div className="flex items-center gap-2">
                  <span className="h-2.5 w-2.5 rounded-full bg-rose-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-amber-500/70" />
                  <span className="h-2.5 w-2.5 rounded-full bg-emerald-500/70" />
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    AIScanner · {feature.dashboardPath}
                  </span>
                </div>
                <span className="inline-flex items-center gap-1 rounded-full bg-slate-800 px-2.5 py-0.5 text-[10px] font-bold text-cyan-300">
                  <Lock className="h-3 w-3" /> Connexion requise pour lancer
                </span>
              </div>

              <div className="mt-6 grid gap-4 md:grid-cols-2">
                {feature.highlights.map((item) => (
                  <div
                    key={item}
                    className="flex items-start gap-2.5 rounded-xl border border-slate-800/80 bg-slate-900/70 p-3.5 text-sm text-slate-200"
                  >
                    <CheckCircle2 className="mt-0.5 h-4 w-4 shrink-0 text-cyan-400" />
                    <span>{item}</span>
                  </div>
                ))}
              </div>

              {feature.freeQuotaNote && (
                <p className="mt-4 text-xs font-semibold text-emerald-300">{feature.freeQuotaNote}</p>
              )}

              {/* Auth CTA overlay bar */}
              <div className="mt-7 rounded-2xl border border-cyan-500/35 bg-gradient-to-r from-cyan-950/60 via-slate-900/90 to-indigo-950/60 p-5">
                <p className="text-sm font-bold text-white">
                  Pour utiliser <span className="text-cyan-300">{feature.title}</span>, inscrivez-vous ou connectez-vous :
                </p>
                <p className="mt-1 text-xs text-slate-300">
                  {feature.isFreeIncluded
                    ? 'Vous serez redirigé automatiquement vers cet outil dès votre connexion.'
                    : freeTrialEnabled
                    ? `Toutes les fonctionnalités payantes disposent d’un essai gratuit de ${trialDays} jour${trialDays > 1 ? 's' : ''}. Vous serez ramené directement sur cet outil après connexion.`
                    : 'Vous serez ramené directement sur cet outil dès votre connexion.'}
                </p>

                <div className="mt-4 flex flex-wrap items-center gap-3">
                  <Link
                    to={registerUrl}
                    className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-cyan-500 via-teal-400 to-indigo-600 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-cyan-500/20 hover:brightness-110 transition"
                  >
                    <UserPlus className="h-4 w-4" />
                    {feature.isFreeIncluded
                      ? 'S’inscrire Gratuitement'
                      : freeTrialEnabled
                      ? `Démarrer l’Essai Gratuit (${trialDays}j)`
                      : 'Créer un compte'}
                    <ArrowRight className="h-4 w-4" />
                  </Link>

                  {feature.isFreeIncluded && freeTrialEnabled && (
                    <Link
                      to={trialRegisterUrl}
                      className="inline-flex items-center gap-2 rounded-xl border border-emerald-500/40 bg-emerald-500/15 px-4 py-3 text-xs font-bold text-emerald-300 hover:bg-emerald-500/25 transition"
                    >
                      <Gift className="h-4 w-4" />
                      Essai Complet ({trialDays}j illimité)
                    </Link>
                  )}

                  <Link
                    to={loginUrl}
                    className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-5 py-3 text-sm font-bold text-white hover:border-cyan-500/50 transition"
                  >
                    <LogIn className="h-4 w-4 text-cyan-400" />
                    Se connecter
                  </Link>
                </div>
              </div>
            </div>
          </div>
        </div>
      </main>

      <PublicFooter />
    </div>
  );
}
