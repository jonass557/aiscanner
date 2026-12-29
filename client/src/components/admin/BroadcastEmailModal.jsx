import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import {
  Send,
  Mail,
  Users,
  Sparkles,
  CheckCircle2,
  AlertTriangle,
  History,
  Eye,
  FlaskConical,
} from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { adminApi } from '../../services/endpoints.js';
import { getErrorMessage } from '../../services/api.js';
import { formatDate } from '../../utils/format.js';

const BROADCAST_TEMPLATES = [
  {
    id: 'orderflow_launch',
    label: '🚀 Lancement Outils Orderflow PRO',
    subject: '🚀 Nouveauté AI Chart Scanner : Orderbook, Heatmap, Footprint & Volume Profile !',
    title: '5 nouveaux outils institutionnels disponibles sur vos graphiques',
    content: `Nous venons de déployer une mise à jour majeure sur AI Chart Scanner pour porter vos analyses au niveau institutionnel :

- Liquidity Heatmap : visualisez directement sur le graphique les ordres acheteurs, vendeurs ainsi que les zones de Stop Loss (BSL / SSL).
- Orderbook (DOM) en temps réel : suivez la concentration des lots acheteurs et vendeurs par niveau de prix avec l'heure exacte de placement.
- Liquidity Footprint : analysez les clusters Bid × Ask, les déséquilibres (300% Imbalances) et les zones d'absorption directement dans chaque bougie.
- Volume Profile (VAH · POC · VAL) : identifiez instantanément les zones d'équilibre, de forte activité et de rejet du marché.
- Guide pratique intégré : un bouton "?" vous explique étape par étape comment combiner ces outils pour prendre de meilleures décisions.

Connectez-vous dès maintenant pour découvrir ces nouveautés dans votre espace Backtesting & Graphiques !`,
    ctaText: 'Découvrir les nouveaux outils',
    ctaUrl: '/dashboard/backtesting',
  },
  {
    id: 'platform_update',
    label: '✨ Mise à jour de la plateforme',
    subject: '✨ Nouvelles améliorations disponibles sur AI Chart Scanner',
    title: 'Votre plateforme de trading IA vient d’être mise à jour',
    content: `De nouvelles fonctionnalités et améliorations de performance viennent d'être activées sur votre compte AI Chart Scanner :

- Graphiques plus fluides avec prix en temps réel et multi-graphiques (My Layout).
- Analyses IA calibrées avec précision sur les structures réelles du marché.
- Backtesting accéléré jusqu'à 15x avec sauvegarde de vos analyses et favoris.

Connectez-vous dès aujourd'hui pour profiter de la nouvelle version.`,
    ctaText: 'Accéder à mon tableau de bord',
    ctaUrl: '/dashboard',
  },
  {
    id: 'upgrade_promo',
    label: '🎁 Passer au Plan Payant',
    subject: '🔥 Débloquez tous les outils PRO sur AI Chart Scanner',
    title: 'Passez au niveau supérieur avec l’accès complet illimité',
    content: `Profitez de l'intégralité de la suite AI Chart Scanner sans aucune limite :

- Scans IA illimités & Assistant Trading IA en temps réel.
- Suite complète Orderflow PRO : Orderbook, Liquidity Heatmap, Liquidity Footprint, Volume & Delta et Volume Profile.
- Sessions de Backtesting illimitées, multi-écrans et alertes opportunités.

Activez votre plan dès maintenant depuis votre espace abonnement.`,
    ctaText: 'Voir les plans disponibles',
    ctaUrl: '/dashboard/subscription',
  },
];

export default function BroadcastEmailModal({ open, onClose, adminEmail = '' }) {
  const [audience, setAudience] = useState('all');
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [ctaText, setCtaText] = useState('Découvrir sur AI Chart Scanner');
  const [ctaUrl, setCtaUrl] = useState('/dashboard/backtesting');
  const [testEmail, setTestEmail] = useState(adminEmail || '');
  const [showPreview, setShowPreview] = useState(false);

  const [counts, setCounts] = useState({ all: 0, verified: 0, unverified: 0, paid: 0, free: 0 });
  const [history, setHistory] = useState([]);
  const [loadingMeta, setLoadingMeta] = useState(false);
  const [sending, setSending] = useState(false);
  const [sendingTest, setSendingTest] = useState(false);
  const [lastReport, setLastReport] = useState(null);

  const loadMeta = async () => {
    setLoadingMeta(true);
    try {
      const { data } = await adminApi.broadcastHistory();
      setCounts(data?.data?.counts || { all: 0, verified: 0, unverified: 0, paid: 0, free: 0 });
      setHistory(data?.data?.history || []);
    } catch {
      // keep existing
    } finally {
      setLoadingMeta(false);
    }
  };

  useEffect(() => {
    if (open) {
      setLastReport(null);
      if (adminEmail && !testEmail) setTestEmail(adminEmail);
      loadMeta();
    }
  }, [open, adminEmail]);

  const applyTemplate = (tpl) => {
    setSubject(tpl.subject);
    setTitle(tpl.title);
    setContent(tpl.content);
    setCtaText(tpl.ctaText);
    setCtaUrl(tpl.ctaUrl);
    toast.success(`Modèle « ${tpl.label} » appliqué.`);
  };

  const selectedCount = counts[audience] ?? 0;

  const handleSendTest = async () => {
    if (!subject.trim() || !content.trim()) {
      toast.error("Veuillez renseigner l'objet et le message avant d'envoyer un test.");
      return;
    }
    const target = (testEmail || adminEmail || '').trim();
    if (!target || !target.includes('@')) {
      toast.error('Veuillez saisir une adresse email de test valide.');
      return;
    }
    setSendingTest(true);
    try {
      const { data } = await adminApi.broadcastEmail({
        audience: 'test',
        testEmail: target,
        subject: subject.trim(),
        title: title.trim() || subject.trim(),
        content: content.trim(),
        ctaText: ctaText.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      toast.success(data?.message || `Email de test envoyé à ${target}.`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSendingTest(false);
    }
  };

  const handleSendBroadcast = async () => {
    if (!subject.trim() || !content.trim()) {
      toast.error("Veuillez renseigner l'objet et le message de votre email.");
      return;
    }
    const audienceLabel =
      audience === 'all'
        ? `TOUS les utilisateurs inscrits (${selectedCount})`
        : audience === 'verified'
        ? `les utilisateurs avec email vérifié (${selectedCount})`
        : audience === 'unverified'
        ? `les utilisateurs avec email NON vérifié (${selectedCount})`
        : audience === 'paid'
        ? `les abonnés payants / essai actif (${selectedCount})`
        : `les utilisateurs du plan gratuit (${selectedCount})`;

    if (
      !window.confirm(
        `Confirmer l'envoi de cet email à ${audienceLabel} ?\n\nObjet : ${subject.trim()}`
      )
    ) {
      return;
    }

    setSending(true);
    setLastReport(null);
    try {
      const { data } = await adminApi.broadcastEmail({
        audience,
        subject: subject.trim(),
        title: title.trim() || subject.trim(),
        content: content.trim(),
        ctaText: ctaText.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      setLastReport(data?.data || null);
      toast.success(data?.message || 'Campagne email envoyée avec succès !');
      loadMeta();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSending(false);
    }
  };

  return (
    <Modal
      open={open}
      onClose={onClose}
      title="Envoyer un Email aux Utilisateurs (Nouveautés & Mises à jour)"
      size="xl"
    >
      <div className="space-y-4">
        {/* Quick ready-to-use templates */}
        <div className="rounded-xl border border-indigo-500/30 bg-indigo-500/5 p-3">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-400 mb-2">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Modèles rapides prêts à l’emploi (1 clic)</span>
          </div>
          <div className="flex flex-wrap gap-2">
            {BROADCAST_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="rounded-lg border border-indigo-500/30 bg-white dark:bg-slate-800 px-2.5 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-500 transition"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        {/* Audience Selection */}
        <div>
          <label className="block text-xs font-bold uppercase tracking-wider text-slate-500 mb-2">
            <Users className="inline h-3.5 w-3.5 mr-1" />
            Destinataires ({loadingMeta ? '…' : `${selectedCount} utilisateur(s)`})
          </label>
          <div className="grid grid-cols-2 sm:grid-cols-5 gap-2">
            {[
              { id: 'all', label: 'Tous les inscrits', count: counts.all },
              { id: 'unverified', label: 'Non vérifiés (OTP)', count: counts.unverified ?? 0 },
              { id: 'verified', label: 'Emails vérifiés', count: counts.verified },
              { id: 'paid', label: 'Payants / Essai', count: counts.paid },
              { id: 'free', label: 'Plan Gratuit', count: counts.free },
            ].map((opt) => (
              <button
                key={opt.id}
                type="button"
                onClick={() => setAudience(opt.id)}
                className={`rounded-xl border px-3 py-2 text-left transition ${
                  audience === opt.id
                    ? 'border-brand-500 bg-brand-500/15 text-brand-600 dark:text-brand-300 shadow-sm'
                    : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 hover:border-slate-400'
                }`}
              >
                <div className="text-[11px] font-bold">{opt.label}</div>
                <div className="text-sm font-black mt-0.5">{opt.count}</div>
              </button>
            ))}
          </div>
        </div>

        {/* Form fields */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Objet de l’email *
            </label>
            <input
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder="Ex: 🚀 Nouvelles fonctionnalités sur AI Chart Scanner"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Titre dans l’email
            </label>
            <input
              type="text"
              value={title}
              onChange={(e) => setTitle(e.target.value)}
              placeholder="Ex: Découvrez nos 5 nouveaux outils Orderflow"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div>
          <div className="flex items-center justify-between mb-1">
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300">
              Message * <span className="font-normal text-slate-400">(utilisez « - » au début d’une ligne pour créer une liste à puces)</span>
            </label>
            <button
              type="button"
              onClick={() => setShowPreview((v) => !v)}
              className="inline-flex items-center gap-1 text-[11px] font-bold text-brand-500 hover:underline"
            >
              <Eye className="h-3.5 w-3.5" />
              {showPreview ? 'Masquer aperçu' : 'Aperçu email'}
            </button>
          </div>
          <textarea
            rows={7}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder="Décrivez les nouvelles fonctionnalités, améliorations ou annonces à partager avec vos traders..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 leading-relaxed"
          />
        </div>

        {/* Optional CTA Button */}
        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Texte du bouton d’action (optionnel)
            </label>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              placeholder="Ex: Découvrir les nouveautés"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lien du bouton (chemin ou URL)
            </label>
            <input
              type="text"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              placeholder="/dashboard/backtesting"
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        {/* Live Visual Preview */}
        {showPreview && (
          <div className="rounded-xl border border-slate-200 dark:border-slate-700 overflow-hidden bg-slate-100 dark:bg-slate-950 p-3">
            <div className="max-w-lg mx-auto rounded-xl overflow-hidden shadow border border-slate-200 bg-white text-slate-800">
              <div className="bg-gradient-to-r from-indigo-500 to-purple-500 px-5 py-4">
                <div className="text-white font-black text-base">AI Chart Scanner</div>
              </div>
              <div className="p-5 space-y-2 text-xs">
                <h3 className="text-base font-bold text-slate-900">
                  {title || subject || 'Titre de votre annonce'}
                </h3>
                <p className="font-semibold text-slate-800">Bonjour Trader,</p>
                <div className="whitespace-pre-wrap text-slate-600 leading-relaxed">
                  {content || 'Votre message apparaîtra ici...'}
                </div>
                {ctaUrl && (
                  <div className="pt-2">
                    <span className="inline-block rounded-lg bg-indigo-600 px-4 py-2 text-xs font-bold text-white">
                      {ctaText || 'Ouvrir la plateforme'}
                    </span>
                  </div>
                )}
              </div>
            </div>
          </div>
        )}

        {/* Delivery Report */}
        {lastReport && (
          <div
            className={`rounded-xl border p-3.5 text-xs ${
              lastReport.failedCount > 0
                ? 'border-amber-500/40 bg-amber-500/10 text-amber-200'
                : 'border-emerald-500/40 bg-emerald-500/10 text-emerald-200'
            }`}
          >
            <div className="flex items-center gap-2 font-bold">
              {lastReport.failedCount > 0 ? (
                <AlertTriangle className="h-4 w-4 text-amber-400" />
              ) : (
                <CheckCircle2 className="h-4 w-4 text-emerald-400" />
              )}
              <span>
                Rapport d’envoi : {lastReport.sentCount} envoyé(s) / {lastReport.totalRecipients} destinataire(s)
                {lastReport.failedCount > 0 ? ` · ${lastReport.failedCount} échec(s)` : ''}
              </span>
            </div>
            {Array.isArray(lastReport.failedEmails) && lastReport.failedEmails.length > 0 && (
              <ul className="mt-2 space-y-0.5 text-[11px] font-mono text-amber-300/90">
                {lastReport.failedEmails.slice(0, 5).map((f) => (
                  <li key={f.email}>
                    • {f.email} : {f.error}
                  </li>
                ))}
              </ul>
            )}
          </div>
        )}

        {/* Test Email Box + Primary Send Action */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700/80 bg-slate-50 dark:bg-slate-800/40 p-3 flex flex-col sm:flex-row sm:items-center gap-2.5 justify-between">
          <div className="flex items-center gap-2 flex-1">
            <FlaskConical className="h-4 w-4 text-cyan-500 shrink-0" />
            <input
              type="email"
              value={testEmail}
              onChange={(e) => setTestEmail(e.target.value)}
              placeholder="Email de test (ex: votre email admin)"
              className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs text-slate-900 dark:text-white focus:outline-none"
            />
            <Button
              variant="secondary"
              onClick={handleSendTest}
              loading={sendingTest}
              disabled={sending}
              className="!text-xs !py-1.5 !px-3 shrink-0"
            >
              Envoyer un test
            </Button>
          </div>
          <div className="flex items-center gap-2 justify-end shrink-0">
            <Button variant="ghost" onClick={onClose} disabled={sending}>
              Fermer
            </Button>
            <Button
              onClick={handleSendBroadcast}
              loading={sending}
              disabled={sendingTest || selectedCount === 0}
              className="!bg-gradient-to-r !from-indigo-600 !to-cyan-600 !text-white !font-bold"
            >
              <Send className="h-3.5 w-3.5 mr-1.5" />
              Envoyer ({selectedCount})
            </Button>
          </div>
        </div>

        {/* Recent Campaigns History */}
        {history.length > 0 && (
          <div className="border-t border-slate-200 dark:border-slate-800 pt-3">
            <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-slate-400 mb-2">
              <History className="h-3.5 w-3.5" />
              <span>Dernières campagnes envoyées</span>
            </div>
            <div className="max-h-36 overflow-y-auto space-y-1.5">
              {history.slice(0, 6).map((h) => (
                <div
                  key={h._id}
                  className="flex items-center justify-between gap-2 rounded-lg border border-slate-200/70 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/60 px-3 py-1.5 text-[11px]"
                >
                  <div className="flex items-center gap-2 min-w-0">
                    <Mail className="h-3.5 w-3.5 text-indigo-400 shrink-0" />
                    <span className="font-semibold text-slate-800 dark:text-slate-200 truncate">
                      {h.metadata?.subject || h.message}
                    </span>
                  </div>
                  <div className="flex items-center gap-2 shrink-0 text-[10px] text-slate-400 font-mono">
                    <span className="text-emerald-500 font-bold">
                      {h.metadata?.sentCount ?? 0}/{h.metadata?.totalRecipients ?? 0}
                    </span>
                    <span>{formatDate(h.createdAt)}</span>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
