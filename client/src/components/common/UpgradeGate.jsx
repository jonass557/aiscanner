import { Link } from 'react-router-dom';
import { Crown, Lock, Sparkles, CheckCircle2, ArrowRight, Gift, Zap } from 'lucide-react';
import { getFeatureByPath } from '../../utils/featureCatalog.js';

/**
 * Displayed when a Free Plan user attempts to access a paid-only feature
 * or reaches a Free Plan quota (10 scans, 10 backtest sessions/day, 1 strategy).
 */
export default function UpgradeGate({
  featurePath,
  title,
  reason,
  compact = false,
  onClose = null,
}) {
  const feature = featurePath ? getFeatureByPath(featurePath) : null;
  const displayTitle = title || feature?.title || 'Fonctionnalité réservée aux plans payants';
  const displayReason =
    reason ||
    feature?.description ||
    'Cette fonctionnalité n’est pas incluse dans le Plan Gratuit. Passez à un plan payant pour débloquer l’intégralité de la plateforme.';

  return (
    <div
      className={`${
        compact
          ? 'rounded-2xl border border-amber-500/40 bg-[#0d1428] p-5 shadow-2xl'
          : 'mx-auto my-8 max-w-2xl rounded-3xl border border-amber-500/35 bg-gradient-to-b from-[#0f1730] via-[#0b1124] to-[#080d1d] p-6 sm:p-8 shadow-2xl'
      } text-slate-100`}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-2xl bg-gradient-to-br from-amber-400 via-orange-500 to-rose-500 text-slate-950 shadow-lg shadow-amber-500/25">
            <Lock className="h-6 w-6" />
          </div>
          <div>
            <span className="inline-flex items-center gap-1.5 rounded-full border border-amber-500/40 bg-amber-500/15 px-2.5 py-0.5 text-[10px] font-black uppercase tracking-wider text-amber-300">
              <Crown className="h-3 w-3" />
              Plan Payant Requis
            </span>
            <h2 className="mt-1 text-lg sm:text-2xl font-black text-white">{displayTitle}</h2>
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-slate-700 px-2.5 py-1 text-xs font-bold text-slate-400 hover:bg-slate-800 hover:text-white"
          >
            Fermer
          </button>
        )}
      </div>

      <p className="mt-4 text-sm leading-relaxed text-slate-300">{displayReason}</p>

      <div className="mt-5 rounded-2xl border border-emerald-500/30 bg-emerald-500/10 p-4">
        <div className="flex items-center gap-2 text-xs font-black uppercase tracking-wider text-emerald-300">
          <Gift className="h-4 w-4 text-emerald-400" />
          Essai gratuit disponible sur nos plans payants
        </div>
        <ul className="mt-2.5 grid gap-2 sm:grid-cols-2 text-xs text-slate-200">
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Accès 100% illimité à tous les outils IA
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Scans AI Scanner illimités (∞)
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Sessions de backtesting illimitées / jour
          </li>
          <li className="flex items-center gap-2">
            <CheckCircle2 className="h-3.5 w-3.5 text-emerald-400 shrink-0" />
            Stratégies enregistrées illimitées
          </li>
        </ul>
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-3">
        <Link
          to="/dashboard/subscription"
          className="inline-flex items-center gap-2 rounded-xl bg-gradient-to-r from-amber-400 via-orange-500 to-cyan-500 px-5 py-3 text-sm font-black text-slate-950 shadow-lg shadow-amber-500/20 hover:brightness-110 transition"
        >
          <Sparkles className="h-4 w-4" />
          Passer à un plan supérieur
          <ArrowRight className="h-4 w-4" />
        </Link>
        {!compact && (
          <Link
            to="/dashboard/backtesting"
            className="inline-flex items-center gap-2 rounded-xl border border-slate-700 bg-slate-900 px-4 py-3 text-xs font-bold text-slate-200 hover:border-cyan-500/50 hover:text-white transition"
          >
            <Zap className="h-3.5 w-3.5 text-cyan-400" />
            Retour au Backtesting (Inclus)
          </Link>
        )}
      </div>
    </div>
  );
}
