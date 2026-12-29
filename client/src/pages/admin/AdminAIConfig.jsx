import { useEffect, useState } from 'react';
import {
  Cpu, CheckCircle2, XCircle, Info, Save, PlugZap, Eye, Sparkles,
  CreditCard, Smartphone, Copy, Check, Zap, Layers, Image as ImageIcon, MessageCircle,
} from 'lucide-react';
import Badge from '../../components/ui/Badge.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import Button from '../../components/ui/Button.jsx';
import Input from '../../components/ui/Input.jsx';
import { adminApi } from '../../services/endpoints.js';
import { useTheme } from '../../context/ThemeContext.jsx';

/**
 * Configuration IA avancée, Passerelles de Paiement iKeePay & Modèles Gemini.
 * Permet à l'administrateur de gérer en direct :
 * - Les clés API Google Gemini et modèles de vision
 * - La passerelle de paiement iKeePay (clés publiques/secrètes, mobile money, webhooks)
 * - Les paramètres globaux sans interruption de service
 */

const DEFAULT_GEMINI_MODEL = 'gemini-3.8-flash';

const GEMINI_MODELS = [
  { id: 'gemini-3.8-flash', label: 'Gemini 3.8 Flash (Par défaut — Analyse Rapide & Vision)', badge: 'Par défaut' },
  { id: 'gemini-4-hydrogen', label: 'Gemini 4 Hydrogène (Nouvelle Génération — Ultra Rapide)', badge: 'Gen 4' },
  { id: 'gemini-4-neon', label: 'Gemini 4 Neon (Haute Performance Multimodale)', badge: 'Gen 4' },
  { id: 'gemini-4-carbon', label: 'Gemini 4 Carbon (Raisonnement Institutionnel Profond)', badge: 'Gen 4 Pro' },
  { id: 'gemini-3.6-flash', label: 'Gemini 3.6 Flash (Rapide, Vision & JSON)', badge: 'Flash 3.6' },
  { id: 'gemini-3.5-flash-lite', label: 'Gemini 3.5 Flash-Lite (Ultra Rapide & Haute Disponibilité)', badge: 'Flash-Lite' },
];

const normalizeGeminiModel = (model) => {
  const m = String(model || '').trim();
  return GEMINI_MODELS.some((item) => item.id === m) ? m : DEFAULT_GEMINI_MODEL;
};

const FIELD_META = {
  'ai.provider': { label: 'Fournisseur de raisonnement actif', hint: 'gemini | openai | claude | nvidia' },
  'vision.provider': { label: 'Fournisseur de vision actif', hint: 'gemini | openai | claude | nvidia | mock' },
  'ai.gemini.apiKey': { label: 'Clé API Google Gemini', secret: true },
  'ai.gemini.model': { label: 'Modèle Gemini actif', hint: 'gemini-3.8-flash' },
  'ai.openai.apiKey': { label: 'Clé API OpenAI', secret: true },
  'ai.openai.model': { label: 'Modèle OpenAI', hint: 'gpt-4o' },
  'ai.claude.apiKey': { label: 'Clé API Anthropic Claude', secret: true },
  'ai.claude.model': { label: 'Modèle Claude', hint: 'claude-3-opus-20240229' },
  'ai.nvidia.apiKey': { label: 'Clé API NVIDIA NIM', secret: true },
  'ai.nvidia.model': { label: 'Modèle NVIDIA', hint: 'meta/llama-3.2-90b-vision-instruct' },
  'ai.nvidia.baseUrl': { label: 'URL de base NVIDIA', hint: 'https://integrate.api.nvidia.com/v1' },
  'marketData.twelveData.apiKey': { label: 'Clé API TwelveData (Flux Forex / Or / Indices temps réel)', secret: true },
  'payments.provider': { label: 'Passerelle de paiement active', hint: 'ikeepay | sebpay | demo' },
  'payments.ikeepay.publicKey': { label: 'Clé Publique iKeePay (pk_live_... ou pk_test_...)', secret: false, hint: 'pk_live_...' },
  'payments.ikeepay.secretKey': { label: 'Clé Secrète iKeePay (sk_live_... ou sk_test_...)', secret: true },
  'payments.ikeepay.baseUrl': { label: 'URL API iKeePay', hint: 'https://api.ikeepay.com' },
  'payments.ikeepay.checkoutUrl': { label: 'URL Inline Checkout iKeePay', hint: 'https://ikeepay.com/checkout/v1/inline' },
  'payments.ikeepay.mobileMoneyEnabled': {
    label: 'Activer Mobile Money iKeePay (Orange, MTN, Moov, Wave, etc.)',
    hint: 'Permet aux utilisateurs de souscrire par portefeuille mobile ou carte bancaire.',
    toggle: true,
  },
  'payments.sebpay.publicKey': { label: 'Clé publique SebPay', secret: true },
  'payments.sebpay.secretKey': { label: 'Clé secrète SebPay', secret: true },
  'payments.sebpay.baseUrl': { label: 'URL de base SebPay', hint: 'https://new.sebpay.bj/api' },
  'payments.sebpay.callbackUrl': { label: 'URL de callback SebPay' },
  'brokers.deriv.appId': {
    label: 'Deriv App ID (AI Managed Trading — Jetons pat_...)',
    hint: 'App ID de votre application PAT créée sur developers.deriv.com (préconfiguré : 35abxETTpVErJ5gtPy1IL).',
  },
  'brokers.metaapi.token': {
    label: 'MetaApi Cloud Auth Token (MT4 / MT5 — XM, Exness, Deriv MT5, IC Markets...)',
    hint: 'Token API généré depuis app.metaapi.cloud pour connecter automatiquement les comptes MT4/MT5 des utilisateurs.',
    secret: true,
  },
  'features.requireEmailVerification': {
    label: 'Vérification email obligatoire',
    hint: "Exige un code OTP par email avant de scanner. Désactivé, l'accès est immédiat.",
    toggle: true,
  },
  'freePlan.maxScans': {
    label: 'Plan Gratuit — Scans AI Scanner max',
    hint: 'Nombre maximum de scans AI Scanner inclus dans le Plan Gratuit.',
  },
  'freePlan.maxSavedStrategies': {
    label: 'Plan Gratuit — Stratégies enregistrées max',
    hint: 'Nombre maximum de stratégies sauvegardables dans le Plan Gratuit.',
  },
  'freePlan.maxBacktestSessionsPerDay': {
    label: 'Plan Gratuit — Sessions Backtesting / jour',
    hint: 'Nombre maximum de sessions Backtesting quotidiennes sur le Plan Gratuit.',
  },
  'freePlan.maxDrawingTools': {
    label: 'Plan Gratuit — Outils de tracé graphique max',
    hint: 'Nombre cumulé maximum d’outils de tracé sur le Plan Gratuit.',
  },
  'seo.googleSiteVerification': {
    label: 'Google Search Console — Code de vérification (SEO)',
    hint: 'Collez uniquement la valeur "content" de votre balise <meta name="google-site-verification" content="..."> fournie par Google Search Console.',
  },
  'seo.bingSiteVerification': {
    label: 'Bing Webmaster Tools — Code de vérification (optionnel)',
    hint: 'Valeur "content" de la balise msvalidate.01 pour l’indexation Bing/Edge.',
  },
  'contact.whatsappUrl': {
    label: 'Lien du Support WhatsApp (Bouton flottant)',
    hint: 'Lien WhatsApp affiché sur le bouton flottant (ex: https://wa.me/22900000000 ou lien de groupe).',
  },
  'branding.logoUrl': {
    label: 'Logo de la Navbar (URL ou image importée)',
    hint: 'Remplace le logo dans la barre de navigation publique, utilisateur et admin.',
  },
  'branding.chartLogoUrl': {
    label: 'Logo du Graphique (Filigrane LiveChart & Backtesting)',
    hint: 'Affiche votre logo en bas à gauche des graphiques et du Backtesting Replay.',
  },
  'branding.faviconUrl': {
    label: 'Favicon du site (URL ou icône importée)',
    hint: 'Icône affichée dans l’onglet / barre de navigation du navigateur.',
  },
};

const CATEGORY_TITLES = {
  ai: 'Fournisseurs IA (Gemini · OpenAI · Claude · NVIDIA)',
  vision: 'Moteur de Vision par Ordinateur (Graphiques)',
  payments: 'Passerelles de Paiements & Abonnements (iKeePay & Mobile Money)',
  features: 'Fonctionnalités & Sécurité',
};

const TESTABLE = ['gemini', 'openai', 'claude', 'nvidia', 'ikeepay', 'metaapi'];

export default function AdminAIConfig() {
  const { refreshBranding } = useTheme();
  const [aiConfig, setAiConfig] = useState(null);
  const [groups, setGroups] = useState({});
  const [values, setValues] = useState({});
  const [loading, setLoading] = useState(true);
  const [saving, setSaving] = useState(false);
  const [flash, setFlash] = useState(null);
  const [tests, setTests] = useState({});
  const [showGeminiKey, setShowGeminiKey] = useState(false);
  const [showIkeepaySecret, setShowIkeepaySecret] = useState(false);
  const [showMetaApiToken, setShowMetaApiToken] = useState(false);
  const [copiedWebhook, setCopiedWebhook] = useState(false);

  const load = async () => {
    const [{ data: cfg }, { data: st }] = await Promise.all([adminApi.aiConfig(), adminApi.settings()]);
    const grouped = st.data.settings;
    setGroups(grouped);
    const seed = {};
    Object.values(grouped).flat().forEach((f) => {
      seed[f.key] = f.secret ? '' : f.value ?? '';
    });
    seed['ai.gemini.model'] = normalizeGeminiModel(seed['ai.gemini.model'] || cfg?.data?.providers?.gemini?.model);
    if (cfg?.data?.providers?.gemini) {
      cfg.data.providers.gemini.model = seed['ai.gemini.model'];
    }
    setAiConfig(cfg.data);
    setValues(seed);
  };

  useEffect(() => {
    load().finally(() => setLoading(false));
  }, []);

  const onChange = (key, val) => {
    setValues((v) => ({ ...v, [key]: val }));
    if (key === 'ai.gemini.model') {
      const normalized = normalizeGeminiModel(val);
      setAiConfig((prev) =>
        prev?.providers?.gemini
          ? { ...prev, providers: { ...prev.providers, gemini: { ...prev.providers.gemini, model: normalized } } }
          : prev
      );
      setTests((t) => ({ ...t, gemini: null }));
    }
  };

  const save = async (customPayload = null) => {
    setSaving(true);
    setFlash(null);
    let payload = customPayload;
    if (!payload) {
      payload = [];
      Object.values(groups).flat().forEach((f) => {
        const val = values[f.key];
        if (f.secret) {
          if (val && val.trim()) payload.push({ key: f.key, value: val.trim() });
        } else {
          payload.push({ key: f.key, value: val ?? '' });
        }
      });
    }

    try {
      await adminApi.updateSettings(payload);
      await refreshBranding();
      setFlash({ tone: 'green', text: 'Paramètres enregistrés avec succès ! Clés et configurations mises à jour.' });
      await load();
    } catch (err) {
      setFlash({ tone: 'red', text: err.response?.data?.message || "Échec de l'enregistrement des paramètres." });
    } finally {
      setSaving(false);
    }
  };

  const activateGeminiGlobally = async () => {
    const payload = [
      { key: 'ai.provider', value: 'gemini' },
      { key: 'vision.provider', value: 'gemini' },
    ];
    if (values['ai.gemini.model']) {
      payload.push({ key: 'ai.gemini.model', value: values['ai.gemini.model'] });
    }
    if (values['ai.gemini.apiKey'] && values['ai.gemini.apiKey'].trim()) {
      payload.push({ key: 'ai.gemini.apiKey', value: values['ai.gemini.apiKey'].trim() });
    }
    await save(payload);
  };

  const activateIkeepayGlobally = async () => {
    const payload = [
      { key: 'payments.provider', value: 'ikeepay' },
    ];
    if (values['payments.ikeepay.publicKey']) {
      payload.push({ key: 'payments.ikeepay.publicKey', value: values['payments.ikeepay.publicKey'].trim() });
    }
    if (values['payments.ikeepay.secretKey'] && values['payments.ikeepay.secretKey'].trim()) {
      payload.push({ key: 'payments.ikeepay.secretKey', value: values['payments.ikeepay.secretKey'].trim() });
    }
    if (values['payments.ikeepay.mobileMoneyEnabled'] !== undefined) {
      payload.push({ key: 'payments.ikeepay.mobileMoneyEnabled', value: values['payments.ikeepay.mobileMoneyEnabled'] });
    }
    await save(payload);
  };

  const runTest = async (provider) => {
    setTests((t) => ({ ...t, [provider]: { loading: true } }));
    try {
      const extra = {};
      if (provider === 'gemini') {
        extra.model = normalizeGeminiModel(values['ai.gemini.model'] || aiConfig?.providers?.gemini?.model);
        extra.persistOnSuccess = true;
        if (values['ai.gemini.apiKey']?.trim()) extra.apiKey = values['ai.gemini.apiKey'].trim();
      } else if (provider === 'openai' || provider === 'claude' || provider === 'nvidia') {
        const modelKey = 'ai.' + provider + '.model';
        const apiKeyName = 'ai.' + provider + '.apiKey';
        if (values[modelKey]) extra.model = values[modelKey];
        if (values[apiKeyName]?.trim()) extra.apiKey = values[apiKeyName].trim();
      } else if (provider === 'metaapi') {
        if (values['brokers.metaapi.token']?.trim()) extra.apiKey = values['brokers.metaapi.token'].trim();
      }
      const { data } = await adminApi.testProvider(provider, extra);
      setTests((t) => ({ ...t, [provider]: { loading: false, ...data.data } }));
      if (provider === 'gemini' && data?.data?.ok) {
        await load();
        setFlash({
          tone: 'green',
          text: `Modèle ${data.data.model || extra.model} testé avec succès et mis à jour sur toute la plateforme.`,
        });
      }
    } catch (err) {
      setTests((t) => ({
        ...t,
        [provider]: { loading: false, ok: false, message: err.response?.data?.message || 'Test échoué.' },
      }));
    }
  };

  const webhookUrl = typeof window !== 'undefined'
    ? `${window.location.origin}/api/v1/payments/webhook/ikeepay`
    : '/api/v1/payments/webhook/ikeepay';

  const copyWebhook = () => {
    navigator.clipboard.writeText(webhookUrl);
    setCopiedWebhook(true);
    setTimeout(() => setCopiedWebhook(false), 2000);
  };

  const handleImageFile = (key, file) => {
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result !== 'string') return;
      const rawUrl = reader.result;
      // Resize raster images nicely so base64 always fits within server limit
      if (rawUrl.length > 220000 && !file.name.endsWith('.svg') && !file.name.endsWith('.ico')) {
        const img = new Image();
        img.onload = () => {
          const maxDim = key === 'branding.faviconUrl' ? 128 : 512;
          const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
          const canvas = document.createElement('canvas');
          canvas.width = Math.max(1, Math.round(img.width * scale));
          canvas.height = Math.max(1, Math.round(img.height * scale));
          const ctx = canvas.getContext('2d');
          ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
          onChange(key, canvas.toDataURL('image/png'));
        };
        img.src = rawUrl;
      } else {
        onChange(key, rawUrl);
      }
    };
    reader.readAsDataURL(file);
  };

  const handleDeleteLogo = async (key) => {
    onChange(key, 'none');
    await save([{ key, value: 'none' }]);
  };

  const handleResetLogo = async (key) => {
    onChange(key, '');
    await save([{ key, value: '' }]);
  };

  if (loading) return <Spinner label="Chargement de la configuration…" />;

  const geminiConfigured = aiConfig?.providers?.gemini?.configured;
  const isGeminiActive = aiConfig?.activeProvider === 'gemini';

  const ikeepayConfigured = Boolean(
    values['payments.ikeepay.secretKey'] ||
    aiConfig?.payments?.ikeepay?.secretKeyPreview ||
    aiConfig?.payments?.ikeepay?.configured
  );
  const isIkeepayActive = (values['payments.provider'] || aiConfig?.activePaymentProvider) === 'ikeepay';

  return (
    <div className="space-y-6">
      <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
        <div>
          <h1 className="flex items-center gap-2 text-2xl font-bold">
            <Sparkles className="h-6 w-6 text-cyan-400" /> Centre de Contrôle IA &amp; Passerelles
          </h1>
          <p className="mt-1 text-sm text-slate-400">
            Gérez vos clés API Gemini, configurez les paiements iKeePay / Mobile Money et appliquez les réglages en temps réel.
          </p>
        </div>
        <div className="flex items-center gap-3">
          <Button onClick={() => save()} loading={saving} variant="primary" className="shadow-lg shadow-cyan-500/20">
            <Save className="h-4 w-4" /> Enregistrer les modifications
          </Button>
        </div>
      </div>

      {flash && (
        <div
          className={`flex items-center gap-3 rounded-xl p-4 text-sm font-medium ${
            flash.tone === 'green'
              ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-400'
              : 'border border-red-500/30 bg-red-500/10 text-red-400'
          }`}
        >
          {flash.tone === 'green' ? <CheckCircle2 className="h-5 w-5" /> : <XCircle className="h-5 w-5" />}
          {flash.text}
        </div>
      )}

      {/* Carte spéciale 1 : Passerelle de Paiement iKeePay & Mobile Money */}
      <div className="relative overflow-hidden rounded-2xl border border-amber-500/30 bg-gradient-to-br from-slate-900 via-slate-800 to-amber-950/30 p-6 shadow-xl">
        <div className="absolute right-0 top-0 -mr-16 -mt-16 h-48 w-48 rounded-full bg-amber-500/10 blur-3xl" />
        <div className="relative z-10 space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-amber-500/20 text-amber-400 ring-1 ring-amber-500/40">
                <CreditCard className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-white">iKeePay &amp; Mobile Money (Passerelle de Paiement)</h2>
                  {ikeepayConfigured ? (
                    <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> Configuré</Badge>
                  ) : (
                    <Badge tone="yellow"><XCircle className="h-3.5 w-3.5" /> Clé manquante</Badge>
                  )}
                  {isIkeepayActive && (
                    <span className="rounded-full bg-amber-500/20 px-2.5 py-0.5 text-xs font-semibold text-amber-300 ring-1 ring-amber-500/40">
                      ★ Passerelle Active
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Intégration officielle iKeePay H2H (https://api.ikeepay.com) : Encaissements (Payin), Retraits (Payout) &amp; Webhooks HMAC SHA-256 via clé secrète x-api-key.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={tests['ikeepay']?.loading}
                onClick={() => runTest('ikeepay')}
                className="border-amber-500/40 text-amber-300 hover:bg-amber-500/10"
              >
                <PlugZap className="h-4 w-4" /> Tester iKeePay
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={activateIkeepayGlobally}
                className="bg-amber-500 text-slate-950 hover:bg-amber-400 font-semibold shadow-lg shadow-amber-500/20"
              >
                Activer iKeePay pour le Site
              </Button>
            </div>
          </div>

          {tests['ikeepay'] && !tests['ikeepay'].loading && (
            <div
              className={`rounded-xl p-3 text-xs ${
                tests['ikeepay'].ok
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-red-500/30 bg-red-500/10 text-red-300'
              }`}
            >
              {tests['ikeepay'].message}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Clé Publique iKeePay (pk_live_... ou pk_test_...)
              </label>
              <input
                type="text"
                value={values['payments.ikeepay.publicKey'] ?? ''}
                onChange={(e) => onChange('payments.ikeepay.publicKey', e.target.value)}
                placeholder="Ex : pk_live_cc90c4cc40f2437a80b0b88dd3b8bd3b"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
              />
              <p className="mt-1 text-xs text-slate-400">
                Visible dans votre espace marchand sur <a href="https://ikeepay.com" target="_blank" rel="noreferrer" className="text-amber-400 underline">ikeepay.com</a>.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Clé Secrète iKeePay H2H (x-api-key · sk_live_... ou sk_test_...) *
              </label>
              <div className="relative">
                <input
                  type={showIkeepaySecret ? 'text' : 'password'}
                  value={values['payments.ikeepay.secretKey'] ?? ''}
                  onChange={(e) => onChange('payments.ikeepay.secretKey', e.target.value)}
                  placeholder={
                    aiConfig?.payments?.ikeepay?.secretKeyPreview
                      ? `${aiConfig.payments.ikeepay.secretKeyPreview} (Laissez vide pour conserver)`
                      : 'Ex : sk_live_...'
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 pr-10 text-sm text-white placeholder-slate-500 focus:border-amber-500 focus:outline-none focus:ring-1 focus:ring-amber-500"
                />
                <button
                  type="button"
                  onClick={() => setShowIkeepaySecret(!showIkeepaySecret)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Obligatoire pour les requêtes H2H (Payin, Payout, Verify) et la signature HMAC SHA-256 des webhooks (X-Ikeepay-Signature). Chiffrée en AES-256.
              </p>
            </div>
          </div>

          {/* Webhook URL information box */}
          <div className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 rounded-xl border border-slate-700 bg-slate-900/80 p-3.5">
            <div>
              <span className="text-xs font-semibold text-amber-300">URL de Webhook iKeePay (Notifications Instantanées) :</span>
              <p className="font-mono text-xs text-slate-300 select-all break-all">{webhookUrl}</p>
            </div>
            <button
              type="button"
              onClick={copyWebhook}
              className="flex items-center gap-1.5 rounded-lg bg-slate-800 px-3 py-1.5 text-xs font-medium text-slate-200 hover:bg-slate-700 transition shrink-0"
            >
              {copiedWebhook ? <Check className="h-3.5 w-3.5 text-emerald-400" /> : <Copy className="h-3.5 w-3.5" />}
              {copiedWebhook ? 'Copié !' : 'Copier l\'URL'}
            </button>
          </div>
        </div>
      </div>

      {/* Carte spéciale 1b : Deriv App ID (AI Managed Trading & Ordres Directs) */}
      <div className="relative overflow-hidden rounded-2xl border border-rose-500/30 bg-gradient-to-br from-slate-900 via-slate-800 to-rose-950/30 p-6 shadow-xl">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-rose-500/20 text-rose-400 ring-1 ring-rose-500/40 font-black text-lg">
                D
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-white">Deriv API (AI Managed Trading — Connexion Directe)</h2>
                  {values['brokers.deriv.appId'] ? (
                    <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> App ID Actif</Badge>
                  ) : (
                    <Badge tone="yellow"><XCircle className="h-3.5 w-3.5" /> À configurer</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Identifiant d&apos;application PAT (<code className="text-rose-300">developers.deriv.com</code>) utilisé automatiquement par tous les utilisateurs pour connecter leur jeton Deriv (<code className="text-rose-300">pat_...</code>).
                </p>
              </div>
            </div>
            <Button
              variant="primary"
              size="sm"
              loading={saving}
              onClick={() => save([{ key: 'brokers.deriv.appId', value: (values['brokers.deriv.appId'] || '').trim() }])}
              className="bg-rose-600 hover:bg-rose-500 text-white font-semibold shrink-0"
            >
              <Save className="h-4 w-4" /> Enregistrer Deriv App ID
            </Button>
          </div>

          <div className="grid gap-3 md:grid-cols-2 items-end">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Deriv App ID (Application PAT)
              </label>
              <input
                type="text"
                value={values['brokers.deriv.appId'] ?? ''}
                onChange={(e) => onChange('brokers.deriv.appId', e.target.value)}
                placeholder="Ex : 35abxETTpVErJ5gtPy1IL"
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 font-mono text-sm text-white placeholder-slate-500 focus:border-rose-500 focus:outline-none focus:ring-1 focus:ring-rose-500"
              />
            </div>
            <p className="text-xs text-slate-400">
              Préconfiguré avec <code className="text-emerald-300">35abxETTpVErJ5gtPy1IL</code>. Vous pouvez le modifier à tout moment depuis ce panneau sans redémarrer le serveur.
            </p>
          </div>
        </div>
      </div>

      {/* Carte spéciale 1c : MetaApi Cloud Bridge (MT4 / MT5 — XM, Exness, Deriv MT5, IC Markets...) */}
      <div className="relative overflow-hidden rounded-2xl border border-indigo-500/30 bg-gradient-to-br from-slate-900 via-slate-800 to-indigo-950/30 p-6 shadow-xl">
        <div className="relative z-10 space-y-4">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-indigo-500/20 text-indigo-400 ring-1 ring-indigo-500/40 font-black text-base">
                MT5
              </div>
              <div>
                <div className="flex items-center gap-2 flex-wrap">
                  <h2 className="text-xl font-bold text-white">MetaApi Cloud Bridge (MT4 / MT5 — XM, Exness, Deriv MT5…)</h2>
                  {aiConfig?.brokers?.metaapi?.configured ? (
                    <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> Token Actif</Badge>
                  ) : (
                    <Badge tone="yellow"><XCircle className="h-3.5 w-3.5" /> À configurer</Badge>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Permet aux utilisateurs de connecter leurs comptes <strong>MetaTrader 4 &amp; 5</strong> (XM, Exness, Deriv MT5, IC Markets, FBS…) avec Login + Mot de passe + Serveur.
                </p>
              </div>
            </div>
            <div className="flex flex-wrap gap-2 shrink-0">
              <Button
                variant="secondary"
                size="sm"
                loading={tests['metaapi']?.loading}
                onClick={() => runTest('metaapi')}
                className="border-indigo-500/40 text-indigo-300 hover:bg-indigo-500/10"
              >
                <PlugZap className="h-4 w-4" /> Tester MetaApi
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={() => {
                  const tokenVal = (values['brokers.metaapi.token'] || '').trim();
                  if (!tokenVal) {
                    setFlash({ tone: 'red', text: 'Collez d’abord votre token API MetaApi avant d’enregistrer.' });
                    return;
                  }
                  save([{ key: 'brokers.metaapi.token', value: tokenVal }]);
                }}
                className="bg-indigo-600 hover:bg-indigo-500 text-white font-semibold"
              >
                <Save className="h-4 w-4" /> Enregistrer Token MetaApi
              </Button>
            </div>
          </div>

          {tests['metaapi'] && !tests['metaapi'].loading && (
            <div
              className={`rounded-xl p-3 text-xs ${
                tests['metaapi'].ok
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-red-500/30 bg-red-500/10 text-red-300'
              }`}
            >
              {tests['metaapi'].message}
            </div>
          )}

          <div className="grid gap-3 md:grid-cols-2 items-end">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                MetaApi Auth Token (<code className="text-indigo-300">app.metaapi.cloud</code>)
                {aiConfig?.brokers?.metaapi?.tokenPreview && (
                  <span className="ml-2 font-mono text-[11px] text-slate-400">
                    actuel : {aiConfig.brokers.metaapi.tokenPreview}
                  </span>
                )}
              </label>
              <div className="relative">
                <input
                  type={showMetaApiToken ? 'text' : 'password'}
                  value={values['brokers.metaapi.token'] ?? ''}
                  onChange={(e) => onChange('brokers.metaapi.token', e.target.value)}
                  placeholder={aiConfig?.brokers?.metaapi?.configured ? 'Laissez vide pour conserver le token actuel' : 'Collez votre MetaApi API Token (eyJ...)'}
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 pr-10 font-mono text-sm text-white placeholder-slate-500 focus:border-indigo-500 focus:outline-none focus:ring-1 focus:ring-indigo-500"
                />
                <button
                  type="button"
                  onClick={() => setShowMetaApiToken((v) => !v)}
                  className="absolute right-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-white"
                  title={showMetaApiToken ? 'Masquer' : 'Afficher'}
                >
                  {showMetaApiToken ? <EyeOff className="h-4 w-4" /> : <Eye className="h-4 w-4" />}
                </button>
              </div>
            </div>
            <p className="text-xs text-slate-400 leading-relaxed">
              Créez votre compte sur <code className="text-indigo-300">app.metaapi.cloud</code> → <strong>API access → Generate token</strong>, puis collez-le ici. Tous les utilisateurs pourront ensuite connecter leurs comptes XM, Exness, Deriv MT5, etc.
            </p>
          </div>
        </div>
      </div>

      {/* Carte spéciale 2 : Configuration Google Gemini Ultra-Performant */}
      <div className="relative overflow-hidden rounded-2xl border border-cyan-500/30 bg-gradient-to-br from-slate-900 via-slate-800 to-cyan-950/40 p-6 shadow-xl">
        <div className="absolute right-0 top-0 -mr-16 -mt-16 h-48 w-48 rounded-full bg-cyan-500/10 blur-3xl" />
        <div className="relative z-10 space-y-5">
          <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
            <div className="flex items-center gap-3">
              <div className="flex h-12 w-12 items-center justify-center rounded-xl bg-cyan-500/20 text-cyan-400 ring-1 ring-cyan-500/40">
                <Zap className="h-6 w-6" />
              </div>
              <div>
                <div className="flex items-center gap-2">
                  <h2 className="text-xl font-bold text-white">Google Gemini (IA Principale Ultra-Rapide)</h2>
                  {geminiConfigured ? (
                    <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> Clé Active</Badge>
                  ) : (
                    <Badge tone="yellow"><XCircle className="h-3.5 w-3.5" /> Clé manquante</Badge>
                  )}
                  {isGeminiActive && (
                    <span className="rounded-full bg-cyan-500/20 px-2.5 py-0.5 text-xs font-semibold text-cyan-300 ring-1 ring-cyan-500/40">
                      ★ Fournisseur Actif
                    </span>
                  )}
                </div>
                <p className="text-xs text-slate-400">
                  Modèles multimodaux de dernière génération avec vision de graphiques trading et latence inférieure à 2 secondes.
                </p>
              </div>
            </div>

            <div className="flex flex-wrap gap-2">
              <Button
                variant="secondary"
                size="sm"
                loading={tests['gemini']?.loading}
                onClick={() => runTest('gemini')}
                className="border-cyan-500/40 text-cyan-300 hover:bg-cyan-500/10"
              >
                <PlugZap className="h-4 w-4" /> Tester {normalizeGeminiModel(values['ai.gemini.model'] || aiConfig?.providers?.gemini?.model)}
              </Button>
              <Button
                variant="primary"
                size="sm"
                loading={saving}
                onClick={activateGeminiGlobally}
                className="bg-cyan-500 text-slate-950 hover:bg-cyan-400 font-semibold"
              >
                Activer Gemini pour Tout le Site
              </Button>
            </div>
          </div>

          {tests['gemini'] && !tests['gemini'].loading && (
            <div
              className={`rounded-xl p-3 text-xs ${
                tests['gemini'].ok
                  ? 'border border-emerald-500/30 bg-emerald-500/10 text-emerald-300'
                  : 'border border-red-500/30 bg-red-500/10 text-red-300'
              }`}
            >
              {tests['gemini'].message}
            </div>
          )}

          <div className="grid gap-4 md:grid-cols-2">
            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Sélectionner le Modèle Gemini (Dernière Génération)
              </label>
              <select
                value={normalizeGeminiModel(values['ai.gemini.model'] || aiConfig?.providers?.gemini?.model)}
                onChange={(e) => onChange('ai.gemini.model', e.target.value)}
                className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 text-sm text-white focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
              >
                {GEMINI_MODELS.map((m) => (
                  <option key={m.id} value={m.id}>
                    {m.label}
                  </option>
                ))}
              </select>
              <p className="mt-1 text-xs text-slate-400">
                <strong>gemini-3.8-flash</strong> est le modèle par défaut. Changer de modèle met immédiatement à jour la carte de test ci-dessous, puis le valide sur toute la plateforme dès que le test réussit.
              </p>
            </div>

            <div>
              <label className="mb-1 block text-xs font-semibold text-slate-300">
                Modifier ou Remplacer la Clé API Gemini
              </label>
              <div className="relative">
                <input
                  type={showGeminiKey ? 'text' : 'password'}
                  value={values['ai.gemini.apiKey'] ?? ''}
                  onChange={(e) => onChange('ai.gemini.apiKey', e.target.value)}
                  placeholder={
                    aiConfig?.providers?.gemini?.keyPreview
                      ? `${aiConfig.providers.gemini.keyPreview} (Laissez vide pour conserver)`
                      : 'Collez votre clé API Gemini (commence par AIza... ou AQ...)'
                  }
                  className="w-full rounded-xl border border-slate-700 bg-slate-900/90 px-3 py-2.5 pr-10 text-sm text-white placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500"
                />
                <button
                  type="button"
                  onClick={() => setShowGeminiKey(!showGeminiKey)}
                  className="absolute right-2.5 top-2.5 text-slate-400 hover:text-white"
                >
                  <Eye className="h-4 w-4" />
                </button>
              </div>
              <p className="mt-1 text-xs text-slate-400">
                Obtenez une clé gratuitement sur <a href="https://aistudio.google.com/app/apikey" target="_blank" rel="noreferrer" className="text-cyan-400 underline">aistudio.google.com</a>.
              </p>
            </div>
          </div>
        </div>
      </div>

      {/* Résumé des fournisseurs actifs */}
      <div className="grid gap-4 md:grid-cols-3">
        <SummaryCard icon={Cpu} label="Fournisseur Raisonnement Actif" value={aiConfig.activeProvider} />
        <SummaryCard icon={Eye} label="Fournisseur Vision Actif" value={aiConfig.activeVisionProvider} />
        <SummaryCard icon={CreditCard} label="Passerelle Paiements" value={aiConfig.activePaymentProvider} />
      </div>

      {/* Statut de tous les fournisseurs IA */}
      <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-4">
        {Object.entries(aiConfig.providers).map(([name, p]) => {
          const test = tests[name];
          const liveModel = name === 'gemini'
            ? normalizeGeminiModel(values['ai.gemini.model'] || p.model)
            : (values[`ai.${name}.model`] || p.model || '—');
          return (
            <div key={name} className="rounded-2xl p-5 border border-slate-800 bg-slate-900/90 shadow-lg">
              <div className="flex items-center justify-between">
                <h3 className="font-semibold capitalize text-white">{name}</h3>
                {p.configured ? (
                  <Badge tone="green"><CheckCircle2 className="h-3.5 w-3.5" /> Configuré</Badge>
                ) : (
                  <Badge tone="gray"><XCircle className="h-3.5 w-3.5" /> Non configuré</Badge>
                )}
              </div>
              <dl className="mt-3 space-y-1.5 text-sm">
                <div className="flex justify-between gap-2">
                  <dt className="text-slate-400">Modèle</dt>
                  <dd className="truncate font-mono text-xs text-cyan-300">{liveModel}</dd>
                </div>
                <div className="flex justify-between">
                  <dt className="text-slate-400">Clé</dt>
                  <dd className="font-mono text-xs text-slate-300">{p.keyPreview || '—'}</dd>
                </div>
              </dl>
              {TESTABLE.includes(name) && (
                <div className="mt-3">
                  <Button variant="secondary" className="w-full text-xs border-slate-700 bg-slate-800 hover:bg-slate-700 text-slate-200" loading={test?.loading} onClick={() => runTest(name)}>
                    <PlugZap className="h-3.5 w-3.5" /> Tester la connexion
                  </Button>
                  {test && !test.loading && (
                    <p className={`mt-2 text-xs ${test.ok ? 'text-emerald-400' : 'text-rose-400'}`}>{test.message}</p>
                  )}
                </div>
              )}
            </div>
          );
        })}
      </div>

      {/* Identité Visuelle (Logos Navbar, Graphique, Favicon) & Lien WhatsApp */}
      <div className="rounded-2xl p-6 border border-indigo-500/30 bg-slate-900/90 shadow-xl space-y-5">
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-slate-800 pb-3">
          <div>
            <h2 className="text-lg font-bold text-white flex items-center gap-2">
              <ImageIcon className="h-5 w-5 text-cyan-400" /> Identité Visuelle (Logos Navbar, Graphique, Favicon) &amp; Support WhatsApp
            </h2>
            <p className="text-xs text-slate-400 mt-0.5">
              Ajoutez, modifiez ou supprimez à tout moment le logo de la navbar, le logo affiché sur les graphiques et le favicon du navigateur.
            </p>
          </div>
          <Button
            loading={saving}
            onClick={() =>
              save([
                { key: 'branding.logoUrl', value: values['branding.logoUrl'] ?? '' },
                { key: 'branding.chartLogoUrl', value: values['branding.chartLogoUrl'] ?? '' },
                { key: 'branding.faviconUrl', value: values['branding.faviconUrl'] ?? '' },
                { key: 'contact.whatsappUrl', value: values['contact.whatsappUrl'] ?? '' },
              ])
            }
          >
            <Save className="h-4 w-4" /> Enregistrer Logos, Favicon &amp; WhatsApp
          </Button>
        </div>

        <div className="grid gap-5 md:grid-cols-3">
          {[
            {
              key: 'branding.logoUrl',
              title: 'Logo Navbar',
              accept: 'image/*',
              placeholder: "URL du logo Navbar (https://...)",
              desc: 'Barre de navigation publique, Dashboard & Admin.',
            },
            {
              key: 'branding.chartLogoUrl',
              title: 'Logo Graphique & Backtesting',
              accept: 'image/*',
              placeholder: "URL du logo Graphique (https://...)",
              desc: 'Filigrane en bas à gauche sur Graphique & Backtesting.',
            },
            {
              key: 'branding.faviconUrl',
              title: 'Favicon (Onglet navigateur)',
              accept: 'image/*,.ico',
              placeholder: "URL du favicon (https://...)",
              desc: 'Icône affichée dans l’onglet du navigateur.',
            },
          ].map((item) => {
            const curVal = values[item.key] ?? '';
            const isDeleted = curVal === 'none';
            const previewSrc = isDeleted ? null : (curVal || '/aiscanner-logo.jpg');
            return (
              <div key={item.key} className="space-y-3 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                <div className="flex items-center justify-between gap-2">
                  <div>
                    <label className="block text-xs font-bold uppercase tracking-wider text-slate-200">
                      {item.title}
                    </label>
                    <p className="text-[11px] text-slate-400 mt-0.5">{item.desc}</p>
                  </div>
                  {isDeleted && (
                    <span className="rounded bg-rose-500/20 px-2 py-0.5 text-[10px] font-bold text-rose-300 border border-rose-500/30">
                      Supprimé
                    </span>
                  )}
                </div>

                <div className="flex items-center gap-3">
                  {previewSrc ? (
                    <img
                      src={previewSrc}
                      alt={item.title}
                      className="h-12 w-12 rounded-xl object-contain border border-slate-700 bg-slate-900 p-1 shrink-0"
                    />
                  ) : (
                    <div className="h-12 w-12 rounded-xl border border-dashed border-rose-500/40 bg-rose-950/20 flex items-center justify-center text-[10px] text-rose-400 font-semibold shrink-0">
                      Aucun
                    </div>
                  )}
                  <div className="flex flex-col gap-1.5 min-w-0 flex-1">
                    <input
                      type="file"
                      accept={item.accept}
                      onChange={(e) => handleImageFile(item.key, e.target.files?.[0])}
                      className="w-full text-xs text-slate-300 file:mr-2 file:rounded-lg file:border-0 file:bg-indigo-600 file:px-2.5 file:py-1 file:text-xs file:font-bold file:text-white hover:file:bg-indigo-500 cursor-pointer"
                    />
                    <div className="flex flex-wrap gap-1.5">
                      <button
                        type="button"
                        onClick={() => handleDeleteLogo(item.key)}
                        className="rounded-lg border border-rose-500/40 bg-rose-500/10 px-2.5 py-1 text-[11px] font-semibold text-rose-300 hover:bg-rose-500/20 transition"
                      >
                        Supprimer
                      </button>
                      <button
                        type="button"
                        onClick={() => handleResetLogo(item.key)}
                        className="rounded-lg border border-slate-700 bg-slate-800/80 px-2.5 py-1 text-[11px] font-semibold text-slate-300 hover:bg-slate-700 transition"
                      >
                        Par défaut
                      </button>
                    </div>
                  </div>
                </div>

                <input
                  type="text"
                  value={isDeleted ? '' : curVal}
                  onChange={(e) => onChange(item.key, e.target.value)}
                  placeholder={item.placeholder}
                  className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2 text-xs text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none"
                />
              </div>
            );
          })}
        </div>

        {/* WhatsApp URL */}
        <div className="space-y-2 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
          <label className="flex items-center gap-1.5 text-xs font-bold uppercase tracking-wider text-emerald-400">
            <MessageCircle className="h-3.5 w-3.5" /> Lien WhatsApp Accueil
          </label>
          <p className="text-[11px] text-slate-400">
            Redirige le bouton WhatsApp flottant de la page d&apos;accueil vers ce lien.
          </p>
          <input
            type="url"
            value={values['contact.whatsappUrl'] ?? ''}
            onChange={(e) => onChange('contact.whatsappUrl', e.target.value)}
            placeholder="https://wa.me/22900000000"
            className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3 py-2.5 text-xs text-slate-100 placeholder-slate-500 focus:border-emerald-500 focus:outline-none"
          />
        </div>
      </div>

      {/* Paramètres éditables groupés */}
      {Object.entries(groups).map(([category, fields]) => (
        <div key={category} className="rounded-2xl p-6 border border-slate-800 bg-slate-900/90 shadow-xl">
          <h2 className="mb-4 text-lg font-bold text-white border-b border-slate-800/80 pb-3">{CATEGORY_TITLES[category] || category}</h2>
          <div className="grid gap-5 md:grid-cols-2">
            {fields.map((f) => {
              const meta = FIELD_META[f.key] || { label: f.key };
              if (meta.toggle) {
                const on = values[f.key] === true || values[f.key] === 'true';
                return (
                  <div key={f.key} className="md:col-span-2 flex items-center justify-between gap-4 rounded-xl border border-slate-800 bg-slate-950/70 p-4">
                    <div>
                      <p className="font-semibold text-white">{meta.label}</p>
                      {meta.hint && <p className="mt-0.5 text-xs text-slate-400">{meta.hint}</p>}
                      <p className={`mt-1 text-xs font-semibold ${on ? 'text-emerald-400' : 'text-slate-500'}`}>
                        {on ? 'Activée' : 'Désactivée'}
                      </p>
                    </div>
                    <button
                      type="button"
                      role="switch"
                      aria-checked={on}
                      onClick={() => onChange(f.key, !on)}
                      className={`relative inline-flex h-7 w-12 shrink-0 items-center rounded-full transition ${on ? 'bg-amber-500' : 'bg-slate-700'}`}
                    >
                      <span className={`inline-block h-5 w-5 transform rounded-full bg-white transition ${on ? 'translate-x-6' : 'translate-x-1'}`} />
                    </button>
                  </div>
                );
              }
              if (f.key === 'ai.gemini.model') {
                return (
                  <div key={f.key} className="space-y-1.5">
                    <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                      {meta.label}
                    </label>
                    <select
                      value={normalizeGeminiModel(values[f.key] || aiConfig?.providers?.gemini?.model)}
                      onChange={(e) => onChange(f.key, e.target.value)}
                      className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 transition"
                    >
                      {GEMINI_MODELS.map((m) => (
                        <option key={m.id} value={m.id}>
                          {m.label}
                        </option>
                      ))}
                    </select>
                    {meta.hint && <p className="text-[11px] text-slate-400">{meta.hint}</p>}
                  </div>
                );
              }
              return (
                <div key={f.key} className="space-y-1.5">
                  <label className="block text-xs font-semibold uppercase tracking-wider text-slate-300">
                    {meta.label}
                  </label>
                  <input
                    type={f.secret ? 'password' : 'text'}
                    value={values[f.key] ?? ''}
                    onChange={(e) => onChange(f.key, e.target.value)}
                    placeholder={
                      f.secret
                        ? f.configured
                          ? `${f.preview} — laisser vide pour conserver`
                          : 'Non configurée'
                        : meta.hint || ''
                    }
                    className="w-full rounded-xl border border-slate-700 bg-slate-950 px-3.5 py-2.5 text-sm text-slate-100 placeholder-slate-500 focus:border-cyan-500 focus:outline-none focus:ring-1 focus:ring-cyan-500 transition"
                  />
                  {meta.hint && <p className="text-[11px] text-slate-400">{meta.hint}</p>}
                </div>
              );
            })}
          </div>
        </div>
      ))}

      {/* Barre d'enregistrement finale */}
      <div className="flex items-center gap-4">
        <Button onClick={() => save()} loading={saving} variant="primary" className="shadow-lg shadow-cyan-500/20">
          <Save className="h-4 w-4" /> Enregistrer les paramètres
        </Button>
      </div>

      <div className="rounded-2xl flex items-start gap-3 p-5 border border-slate-800 bg-slate-900/70 shadow-lg">
        <Info className="mt-0.5 h-5 w-5 shrink-0 text-cyan-400" />
        <p className="text-sm text-slate-400">
          Les clés secrètes sont chiffrées au repos (AES-256-GCM). Dès que vous enregistrez une nouvelle clé ou un nouveau modèle, les changements prennent effet immédiatement pour tous les utilisateurs du site sans interruption ni redémarrage.
        </p>
      </div>
    </div>
  );
}

function SummaryCard({ icon: Icon, label, value }) {
  return (
    <div className="rounded-2xl flex items-center gap-4 p-5 border border-slate-800 bg-slate-900/90 shadow-lg">
      <div className="flex h-11 w-11 items-center justify-center rounded-xl bg-gradient-to-br from-cyan-500 to-indigo-600 text-slate-950 font-bold shadow-md shadow-cyan-500/20">
        <Icon className="h-5 w-5" />
      </div>
      <div>
        <p className="text-xs uppercase tracking-wider text-slate-400">{label}</p>
        <p className="text-lg font-bold capitalize text-white">{value || '—'}</p>
      </div>
    </div>
  );
}
