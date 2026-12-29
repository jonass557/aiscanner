import { useState, useEffect } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import toast from 'react-hot-toast';
import { Mail, Lock, User, Phone, Sparkles } from 'lucide-react';
import AuthShell from '../../layouts/AuthShell.jsx';
import Input from '../../components/ui/Input.jsx';
import Button from '../../components/ui/Button.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { paymentApi } from '../../services/endpoints.js';
import { getErrorMessage } from '../../services/api.js';
import { clearPostAuthRedirect, getPostAuthRedirect, savePostAuthRedirect } from '../../utils/authRedirect.js';

/** Client-side password rule mirroring the backend Joi schema. */
const passwordValid = (p) => p.length >= 8 && /[a-z]/.test(p) && /[A-Z]/.test(p) && /\d/.test(p);

const getDeviceFingerprint = () => {
  let fp = localStorage.getItem('aiscanner_device_fp');
  if (!fp) {
    const raw = `${navigator.userAgent}_${screen.width}x${screen.height}_${screen.colorDepth}_${Intl.DateTimeFormat().resolvedOptions().timeZone}_${navigator.language}`;
    let hash = 0;
    for (let i = 0; i < raw.length; i++) {
      hash = ((hash << 5) - hash) + raw.charCodeAt(i);
      hash |= 0;
    }
    fp = `DEV_${Math.abs(hash).toString(36)}_${Math.random().toString(36).substring(2, 9)}`;
    localStorage.setItem('aiscanner_device_fp', fp);
  }
  return fp;
};

export default function Register() {
  const { register } = useAuth();
  const navigate = useNavigate();
  const [searchParams] = useSearchParams();

  const paramEmail = searchParams.get('email') || '';
  const paramName = searchParams.get('name') || '';
  const orderId = searchParams.get('orderId') || '';
  const signupSource = (searchParams.get('source') || '').trim().toLowerCase();
  const isShareSignup = signupSource === 'share';
  const selectedPlan = isShareSignup ? 'free' : searchParams.get('plan') || '1mois';
  const isFreePlanSignup = selectedPlan.toLowerCase() === 'free' || isShareSignup;
  const redirectTarget = getPostAuthRedirect(searchParams.toString());
  const storedRef = typeof window !== 'undefined' ? (localStorage.getItem('ai_scanner_ref') || '') : '';
  const referralCode = (searchParams.get('ref') || searchParams.get('referralCode') || storedRef || '').trim().toUpperCase();

  useEffect(() => {
    if (redirectTarget) savePostAuthRedirect(redirectTarget);
  }, [redirectTarget]);

  const [checkingGate, setCheckingGate] = useState(!orderId && !isFreePlanSignup);
  const [trialDaysInfo, setTrialDaysInfo] = useState(null);
  const [freePlanLimits, setFreePlanLimits] = useState({
    maxScans: 10,
    maxSavedStrategies: 1,
    maxBacktestSessionsPerDay: 10,
    maxDrawingTools: 30,
  });

  useEffect(() => {
    paymentApi
      .getConfig()
      .then(({ data }) => {
        const d = data?.data || {};
        if (d.freePlanLimits && typeof d.freePlanLimits === 'object') {
          setFreePlanLimits((prev) => ({ ...prev, ...d.freePlanLimits }));
        }
        if (orderId || isFreePlanSignup) {
          setCheckingGate(false);
          return;
        }
        if (d.hasActivePlans && d.freeTrialEnabled === false) {
          toast('Veuillez choisir un forfait pour créer votre compte.', { icon: '💳' });
          window.location.href = '/#pricing';
          return;
        }
        const plansList = Array.isArray(d.plans) ? d.plans : [];
        const matchedPlan = plansList.find((p) => p?.id === selectedPlan);
        const resolvedTrialDays = Number(matchedPlan?.trial?.days) > 0
          ? Number(matchedPlan.trial.days)
          : Number(d.freeTrialDays);
        if (d.freeTrialEnabled !== false && resolvedTrialDays > 0) {
          setTrialDaysInfo(resolvedTrialDays);
        }
        setCheckingGate(false);
      })
      .catch(() => setCheckingGate(false));
  }, [orderId, selectedPlan, isFreePlanSignup]);

  const [form, setForm] = useState({
    firstName: paramName ? paramName.split(' ')[0] : '',
    lastName: paramName ? paramName.split(' ').slice(1).join(' ') : '',
    email: paramEmail,
    phone: searchParams.get('phone') || '',
    password: '',
  });
  const [loading, setLoading] = useState(false);
  const [errors, setErrors] = useState({});

  if (checkingGate) {
    return null;
  }

  const submit = async (e) => {
    e.preventDefault();
    const next = {};
    if (!passwordValid(form.password)) {
      next.password = 'Au moins 8 caractères avec majuscule, minuscule et chiffre.';
    }
    const cleanPhone = String(form.phone || '').replace(/[^\d+]/g, '');
    if (!orderId && (!cleanPhone || cleanPhone.length < 8)) {
      next.phone = 'Veuillez saisir un numéro de téléphone valide (WhatsApp / Mobile).';
    }
    setErrors(next);
    if (Object.keys(next).length) return;

    setLoading(true);
    try {
      const fp = getDeviceFingerprint();
      const res = await register({
        ...form,
        plan: isFreePlanSignup ? 'free' : selectedPlan,
        ...(isShareSignup ? { source: 'share' } : {}),
        deviceFingerprint: fp,
        orderId,
        ref: referralCode,
      });

      toast.success('Compte créé avec succès ! Un code OTP vous a été envoyé par email.');
      if (res?.data?.requireEmailVerification || res?.requireEmailVerification) {
        const redirectPart = redirectTarget ? `&redirect=${encodeURIComponent(redirectTarget)}` : '';
        navigate(`/verify-email?email=${encodeURIComponent(form.email)}${redirectPart}`, { replace: true });
      } else {
        clearPostAuthRedirect();
        navigate(redirectTarget || '/dashboard', { replace: true });
      }
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  };

  return (
    <AuthShell
      title={
        orderId
          ? 'Finaliser votre inscription'
          : isFreePlanSignup
          ? 'Inscription au Plan Gratuit'
          : 'Créer votre compte & Démarrer'
      }
      subtitle={
        orderId
          ? 'Votre commande a été enregistrée. Choisissez un mot de passe pour activer votre accès.'
          : isFreePlanSignup
          ? 'Créez votre compte Plan Gratuit maintenant — vous pourrez passer à un plan payant plus tard à tout moment.'
          : 'Profitez de toutes les fonctionnalités et des scans illimités.'
      }
      footer={
        <>
          Vous avez déjà un compte ?{' '}
          <Link
            to={redirectTarget ? `/login?redirect=${encodeURIComponent(redirectTarget)}` : '/login'}
            className="font-semibold text-cyan-400 hover:underline"
          >
            Se connecter
          </Link>
        </>
      }
    >
      {orderId ? (
        <div className="mb-5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-300 flex items-center justify-between">
          <span>✅ Souscription validée ({selectedPlan.toUpperCase()})</span>
          <span className="font-mono text-[10px] text-emerald-400">{orderId}</span>
        </div>
      ) : isFreePlanSignup ? (
        <div className="mb-5 rounded-xl border border-emerald-500/40 bg-emerald-500/10 p-3 text-xs text-emerald-200 flex items-start gap-2">
          <Sparkles className="h-4 w-4 text-emerald-400 shrink-0 mt-0.5" />
          <span>
            <strong>Plan Gratuit (Free Plan) :</strong> Backtesting &amp; Replay (
            <strong>{freePlanLimits.maxBacktestSessionsPerDay}</strong> sessions/jour),{' '}
            <strong>{freePlanLimits.maxSavedStrategies}</strong> stratégie{freePlanLimits.maxSavedStrategies > 1 ? 's' : ''} enregistrée{freePlanLimits.maxSavedStrategies > 1 ? 's' : ''},{' '}
            <strong>{freePlanLimits.maxScans}</strong> scans AI Scanner et{' '}
            <strong>{freePlanLimits.maxDrawingTools}</strong> utilisations d’outils de tracé inclus. Vous pourrez upgrader plus tard depuis votre tableau de bord. Votre code OTP vous sera envoyé par email.
          </span>
        </div>
      ) : (
        <div className="mb-5 rounded-xl border border-cyan-500/40 bg-cyan-500/10 p-3 text-xs text-cyan-200 flex items-center gap-2">
          <Sparkles className="h-4 w-4 text-cyan-400 shrink-0" />
          <span>
            <strong>
              Essai Gratuit {trialDaysInfo || 7} {(trialDaysInfo || 7) === 1 ? 'Jour' : 'Jours'} Détecté :
            </strong>{' '}
            Accès 100% complet et illimité. Votre code de validation OTP vous sera envoyé par email.
          </span>
        </div>
      )}

      <form onSubmit={submit} className="space-y-4">
        <div className="grid grid-cols-2 gap-3">
          <Input
            label="Prénom"
            icon={User}
            placeholder="John"
            value={form.firstName}
            onChange={(e) => setForm({ ...form, firstName: e.target.value })}
          />
          <Input
            label="Nom"
            placeholder="Doe"
            value={form.lastName}
            onChange={(e) => setForm({ ...form, lastName: e.target.value })}
          />
        </div>

        <Input
          label="Adresse Email"
          type="email"
          icon={Mail}
          placeholder="vous@example.com"
          required
          value={form.email}
          onChange={(e) => setForm({ ...form, email: e.target.value })}
        />

        <Input
          label="Numéro de Téléphone (WhatsApp / Mobile)"
          type="tel"
          icon={Phone}
          placeholder="+237 6XXXXXXXX ou +33 6XXXXXXXX"
          required={!orderId}
          value={form.phone}
          onChange={(e) => setForm({ ...form, phone: e.target.value })}
          error={errors.phone}
          hint="Requis pour la vérification anti-abus du Free Trial"
        />

        <Input
          label="Mot de passe"
          type="password"
          icon={Lock}
          placeholder="••••••••"
          required
          value={form.password}
          onChange={(e) => setForm({ ...form, password: e.target.value })}
          error={errors.password}
          hint="Au moins 8 caractères (majuscule, minuscule et chiffre)"
        />

        <Button type="submit" variant="primary" loading={loading} className="w-full">
          {orderId ? "Créer mon compte & Recevoir mon code OTP" : "Créer mon compte"}
        </Button>

        <p className="text-center text-xs text-slate-500">
          En vous inscrivant, vous acceptez nos conditions d'utilisation.
        </p>
      </form>
    </AuthShell>
  );
}
