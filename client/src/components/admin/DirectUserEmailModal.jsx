import { useEffect, useState } from 'react';
import toast from 'react-hot-toast';
import { Mail, Send, Sparkles, CheckCircle2, MailWarning } from 'lucide-react';
import Modal from '../ui/Modal.jsx';
import Button from '../ui/Button.jsx';
import { adminApi } from '../../services/endpoints.js';
import { getErrorMessage } from '../../services/api.js';

const USER_EMAIL_TEMPLATES = [
  {
    id: 'otp_reminder',
    label: '⚠️ Relance vérification email (OTP)',
    subject: 'Action requise : finalisez la validation de votre compte AI Chart Scanner',
    title: 'Finalisez la validation de votre adresse email',
    content: `Nous avons constaté que votre compte AI Chart Scanner n'est pas encore vérifié par code OTP.

- Connectez-vous sur la plateforme et cliquez sur « Renvoyer le code » (pensez à vérifier vos dossiers Spam / Courrier indésirable / Promotions).
- Si vous ne recevez toujours pas votre code, répondez simplement à cet email ou contactez notre support WhatsApp : nous activerons votre compte immédiatement pour vous.

À très vite sur votre tableau de bord !`,
    ctaText: 'Valider mon compte maintenant',
    ctaUrl: '/login',
  },
  {
    id: 'account_ready',
    label: '✅ Compte prêt — Connectez-vous',
    subject: '✅ Votre compte AI Chart Scanner est prêt — Connectez-vous !',
    title: 'Accédez dès maintenant à votre Dashboard',
    content: `Votre compte AI Chart Scanner est désormais prêt à être utilisé.

- Connectez-vous avec votre adresse email d'inscription et votre mot de passe.
- Profitez immédiatement du Backtesting & Replay ×15, de l'AI Chart Scanner et de tous les outils disponibles sur votre espace.

Bon trading !`,
    ctaText: 'Me connecter à mon Dashboard',
    ctaUrl: '/login',
  },
  {
    id: 'new_features',
    label: '🚀 Nouveautés & Outils PRO',
    subject: '🚀 Découvrez les nouveaux outils Orderflow & Backtesting ×15 sur AI Chart Scanner',
    title: 'De nouvelles fonctionnalités vous attendent',
    content: `Nous avons ajouté de puissants outils institutionnels sur AI Chart Scanner :

- Backtesting & Replay historique jusqu'à ×15 et Multi-Graphiques (My Layout).
- Outils Orderflow PRO : Orderbook (DOM), Liquidity Heatmap, Liquidity Footprint et Volume Profile.

Connectez-vous dès aujourd'hui pour les tester !`,
    ctaText: 'Ouvrir la plateforme',
    ctaUrl: '/dashboard/backtesting',
  },
];

/**
 * Direct 1-to-1 Email Modal from Admin Dashboard to any specific registered user's email address.
 */
export default function DirectUserEmailModal({ user, open, onClose }) {
  const [subject, setSubject] = useState('');
  const [title, setTitle] = useState('');
  const [content, setContent] = useState('');
  const [ctaText, setCtaText] = useState('Me connecter à mon compte');
  const [ctaUrl, setCtaUrl] = useState('/login');
  const [sending, setSending] = useState(false);

  useEffect(() => {
    if (!open || !user) return;
    // Smart default template depending on whether user's email is verified or not
    const defaultTpl = user.isVerified ? USER_EMAIL_TEMPLATES[1] : USER_EMAIL_TEMPLATES[0];
    setSubject(defaultTpl.subject);
    setTitle(defaultTpl.title);
    setContent(defaultTpl.content);
    setCtaText(defaultTpl.ctaText);
    setCtaUrl(
      defaultTpl.ctaUrl === '/login' && user.email
        ? `/login?email=${encodeURIComponent(user.email)}`
        : defaultTpl.ctaUrl
    );
  }, [open, user]);

  if (!user) return null;

  const applyTemplate = (tpl) => {
    setSubject(tpl.subject);
    setTitle(tpl.title);
    setContent(tpl.content);
    setCtaText(tpl.ctaText);
    setCtaUrl(
      tpl.ctaUrl === '/login' && user.email
        ? `/login?email=${encodeURIComponent(user.email)}`
        : tpl.ctaUrl
    );
  };

  const handleSend = async (e) => {
    e.preventDefault();
    if (!subject.trim() || !content.trim()) {
      toast.error("Veuillez saisir l'objet et le message.");
      return;
    }
    setSending(true);
    try {
      const { data } = await adminApi.sendUserEmail(user._id || user.userId, {
        subject: subject.trim(),
        title: title.trim() || subject.trim(),
        content: content.trim(),
        ctaText: ctaText.trim(),
        ctaUrl: ctaUrl.trim(),
      });
      toast.success(data?.message || `Email envoyé avec succès à ${user.email} !`);
      onClose?.();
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
      title={`Envoyer un email à ${user.email}`}
      size="lg"
    >
      <form onSubmit={handleSend} className="space-y-4">
        {/* Recipient Summary */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/60 p-3 flex flex-wrap items-center justify-between gap-2 text-xs">
          <div className="flex items-center gap-2 min-w-0">
            <Mail className="h-4 w-4 text-cyan-500 shrink-0" />
            <div className="min-w-0">
              <p className="font-bold text-slate-900 dark:text-white truncate">
                {user.firstName ? `${user.firstName} ${user.lastName || ''}` : 'Utilisateur'}
              </p>
              <p className="font-mono text-[11px] text-slate-500 dark:text-slate-300 truncate">
                Destinataire : {user.email}
              </p>
            </div>
          </div>
          {user.isVerified ? (
            <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-2 py-0.5 text-[10px] font-bold text-emerald-500">
              <CheckCircle2 className="h-3 w-3" /> Email vérifié
            </span>
          ) : (
            <span className="inline-flex items-center gap-1 rounded-full bg-amber-500/15 border border-amber-500/35 px-2 py-0.5 text-[10px] font-bold text-amber-500">
              <MailWarning className="h-3 w-3" /> Email non vérifié (OTP)
            </span>
          )}
        </div>

        {/* 1-click templates */}
        <div className="space-y-1.5">
          <div className="flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-indigo-400">
            <Sparkles className="h-3.5 w-3.5" />
            <span>Modèles rapides</span>
          </div>
          <div className="flex flex-wrap gap-1.5">
            {USER_EMAIL_TEMPLATES.map((tpl) => (
              <button
                key={tpl.id}
                type="button"
                onClick={() => applyTemplate(tpl)}
                className="rounded-lg border border-indigo-500/30 bg-white dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-indigo-400 hover:text-indigo-500 transition"
              >
                {tpl.label}
              </button>
            ))}
          </div>
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Objet *
            </label>
            <input
              type="text"
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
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
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div>
          <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
            Message *
          </label>
          <textarea
            rows={6}
            required
            value={content}
            onChange={(e) => setContent(e.target.value)}
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 leading-relaxed"
          />
        </div>

        <div className="grid gap-3 sm:grid-cols-2">
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Texte du bouton (optionnel)
            </label>
            <input
              type="text"
              value={ctaText}
              onChange={(e) => setCtaText(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
          <div>
            <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
              Lien du bouton
            </label>
            <input
              type="text"
              value={ctaUrl}
              onChange={(e) => setCtaUrl(e.target.value)}
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-800 px-3 py-2 text-xs font-mono text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500"
            />
          </div>
        </div>

        <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
          <Button type="button" variant="ghost" onClick={onClose} disabled={sending}>
            Annuler
          </Button>
          <Button type="submit" loading={sending} className="!bg-gradient-to-r !from-cyan-600 !to-indigo-600 !text-white">
            <Send className="h-3.5 w-3.5 mr-1.5" />
            Envoyer à {user.email}
          </Button>
        </div>
      </form>
    </Modal>
  );
}
