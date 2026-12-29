import { useEffect, useState, useCallback } from 'react';
import toast from 'react-hot-toast';
import {
  Search,
  Pencil,
  Trash2,
  ChevronLeft,
  ChevronRight,
  ShieldCheck,
  Clock,
  Calendar,
  AlertTriangle,
  UserCheck,
  Smartphone,
  Globe,
  Sparkles,
  PlusCircle,
  MailCheck,
  MailWarning,
  Send,
  Mail,
  Radio,
} from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Spinner from '../../components/ui/Spinner.jsx';
import Modal from '../../components/ui/Modal.jsx';
import Input from '../../components/ui/Input.jsx';
import BroadcastEmailModal from '../../components/admin/BroadcastEmailModal.jsx';
import DirectUserEmailModal from '../../components/admin/DirectUserEmailModal.jsx';
import { useAuth } from '../../context/AuthContext.jsx';
import { adminApi } from '../../services/endpoints.js';
import { getErrorMessage } from '../../services/api.js';
import { formatDate } from '../../utils/format.js';

/** Admin user management: list, search, custom trial days, subscription dates, anti-abuse audit. */
export default function AdminUsers() {
  const { user: currentAdmin } = useAuth();
  const [users, setUsers] = useState([]);
  const [availablePlans, setAvailablePlans] = useState([]);
  const [meta, setMeta] = useState({ page: 1, totalPages: 1, total: 0 });
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState('');
  const [emailFilter, setEmailFilter] = useState('all'); // 'all' | 'unverified' | 'online'
  const [page, setPage] = useState(1);
  const [editing, setEditing] = useState(null);
  const [form, setForm] = useState({});
  const [saving, setSaving] = useState(false);
  const [verifyingId, setVerifyingId] = useState(null);
  const [toDelete, setToDelete] = useState(null);
  const [broadcastOpen, setBroadcastOpen] = useState(false);
  const [emailTargetUser, setEmailTargetUser] = useState(null);

  const load = useCallback(async () => {
    setLoading(true);
    try {
      const { data } = await adminApi.users({
        page,
        limit: 15,
        search: search || undefined,
        isVerified: emailFilter === 'unverified' ? 'false' : undefined,
        online: emailFilter === 'online' ? 'true' : undefined,
      });
      setUsers(data.data.users || []);
      setMeta(data.meta || { page: 1, totalPages: 1, total: 0 });
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setLoading(false);
    }
  }, [page, search, emailFilter]);

  useEffect(() => {
    adminApi
      .plans()
      .then(({ data }) => setAvailablePlans(data?.data?.plans || []))
      .catch(() => {});
  }, []);

  useEffect(() => {
    const t = setTimeout(load, search ? 400 : 0);
    return () => clearTimeout(t);
  }, [load, search]);

  const openEdit = (u) => {
    setEditing(u);
    const now = Date.now();
    const trialEndMs = u.trial?.endsAt ? new Date(u.trial.endsAt).getTime() : 0;
    const remainingDays = trialEndMs > now ? Math.ceil((trialEndMs - now) / (1000 * 60 * 60 * 24)) : (u.trial?.days || 0);

    setForm({
      plan: u.subscription?.plan || '1mois',
      status: u.subscription?.status || 'active',
      role: u.role || 'user',
      isVerified: Boolean(u.isVerified),
      trialDays: remainingDays,
      extendDays: 0,
      referralEnabled: Boolean(u.referral?.enabled),
      commissionRate: u.referral?.commissionRate || 20,
    });
  };

  const handleAddTrialDays = (days) => {
    setForm((prev) => ({
      ...prev,
      trialDays: Math.max(0, Number(prev.trialDays || 0) + days),
    }));
  };

  const save = async () => {
    setSaving(true);
    try {
      await adminApi.updateUser(editing._id, {
        plan: form.plan,
        status: form.status,
        role: form.role,
        isVerified: form.isVerified,
        trialDays: Number(form.trialDays),
        referralEnabled: Boolean(form.referralEnabled),
        commissionRate: Number(form.commissionRate),
      });
      toast.success('Utilisateur et statut parrainage mis à jour avec succès.');
      setEditing(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  const handleDisableSubscription = async (u) => {
    if (!window.confirm(`Désactiver l'abonnement de ${u.email} ? L'utilisateur devra payer un nouvel abonnement pour accéder à la plateforme.`)) {
      return;
    }
    try {
      await adminApi.updateUser(u._id, { disableSubscription: true });
      toast.success(`Abonnement de ${u.email} désactivé.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleReactivateSubscription = async (u) => {
    try {
      await adminApi.updateUser(u._id, { reactivateSubscription: true });
      toast.success(`Abonnement de ${u.email} réactivé.`);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  const handleVerifyEmail = async (u) => {
    setVerifyingId(u._id);
    try {
      const { data } = await adminApi.verifyUserEmail(u._id);
      toast.success(
        data?.message ||
          `Email activé pour ${u.email}. L'utilisateur peut se connecter immédiatement.`
      );
      if (editing && editing._id === u._id) {
        setEditing((prev) => (prev ? { ...prev, isVerified: true } : prev));
        setForm((prev) => ({ ...prev, isVerified: true }));
      }
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setVerifyingId(null);
    }
  };

  const confirmDelete = async () => {
    try {
      await adminApi.deleteUser(toDelete._id);
      toast.success('Utilisateur supprimé.');
      setToDelete(null);
      load();
    } catch (err) {
      toast.error(getErrorMessage(err));
    }
  };

  // KPI calculations
  const now = Date.now();
  const activeCount = users.filter((u) => u.subscription?.status === 'active').length;
  const inTrialCount = users.filter(
    (u) => u.trial?.isActive && u.trial?.endsAt && new Date(u.trial.endsAt).getTime() > now
  ).length;
  const expiredCount = users.filter(
    (u) => u.subscription?.status === 'expired' || (u.trial?.endsAt && new Date(u.trial.endsAt).getTime() <= now && u.subscription?.status !== 'active')
  ).length;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h1 className="text-xl font-bold text-slate-900 dark:text-white flex items-center gap-2">
            Gestion des Utilisateurs & Abonnements
          </h1>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            {meta.total} utilisateurs inscrits. Supervisez les abonnements, validez les emails OTP et envoyez des annonces de mise à jour.
          </p>
        </div>
        <button
          type="button"
          onClick={() => setBroadcastOpen(true)}
          className="inline-flex items-center justify-center gap-2 rounded-xl bg-gradient-to-r from-indigo-600 to-cyan-600 hover:brightness-110 px-4 py-2.5 text-xs font-bold text-white shadow-md shadow-indigo-500/20 transition shrink-0"
        >
          <Send className="h-3.5 w-3.5" />
          <span>Envoyer un Email aux utilisateurs</span>
        </button>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-2 gap-4 sm:grid-cols-4">
        <div className="card p-4 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Total Utilisateurs</span>
          <p className="mt-1 text-2xl font-black text-slate-900 dark:text-white">{meta.total}</p>
        </div>
        <div className="card p-4 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Abonnés Actifs</span>
          <p className="mt-1 text-2xl font-black text-emerald-500">{activeCount}</p>
        </div>
        <div className="card p-4 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">En Essai Gratuit</span>
          <p className="mt-1 text-2xl font-black text-brand-500">{inTrialCount}</p>
        </div>
        <div className="card p-4 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900">
          <span className="text-[11px] font-semibold uppercase tracking-wider text-slate-500">Essai / Abonnement Expiré</span>
          <p className="mt-1 text-2xl font-black text-amber-500">{expiredCount}</p>
        </div>
      </div>

      {/* Search Bar & OTP Filter */}
      <div className="card p-3 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 flex flex-col sm:flex-row gap-2.5 sm:items-center">
        <div className="relative flex-1">
          <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
          <input
            className="w-full pl-9 pr-4 py-2 text-xs bg-slate-50 dark:bg-slate-800/60 border border-slate-200 dark:border-slate-700/60 rounded-xl focus:outline-none focus:ring-2 focus:ring-brand-500 text-slate-900 dark:text-slate-100 placeholder-slate-400"
            placeholder="Rechercher par email, prénom, nom..."
            value={search}
            onChange={(e) => {
              setPage(1);
              setSearch(e.target.value);
            }}
          />
        </div>
        <div className="flex items-center gap-1.5 shrink-0">
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setEmailFilter('all');
            }}
            className={`px-3 py-2 rounded-xl text-xs font-bold border transition ${
              emailFilter === 'all'
                ? 'border-brand-500 bg-brand-500/15 text-brand-600 dark:text-brand-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
            }`}
          >
            Tous
          </button>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setEmailFilter('unverified');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
              emailFilter === 'unverified'
                ? 'border-amber-500 bg-amber-500/15 text-amber-600 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-amber-500'
            }`}
          >
            <MailWarning className="h-3.5 w-3.5" />
            <span>Non vérifiés (OTP)</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setPage(1);
              setEmailFilter('online');
            }}
            className={`inline-flex items-center gap-1.5 px-3 py-2 rounded-xl text-xs font-bold border transition ${
              emailFilter === 'online'
                ? 'border-emerald-500 bg-emerald-500/15 text-emerald-600 dark:text-emerald-300'
                : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-emerald-500'
            }`}
          >
            <Radio className="h-3.5 w-3.5" />
            <span>En ligne</span>
          </button>
        </div>
      </div>

      {/* Table */}
      {loading ? (
        <div className="flex justify-center py-16"><Spinner label="Chargement des utilisateurs..." /></div>
      ) : (
        <div className="card overflow-hidden border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 p-0 shadow-sm">
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 text-left uppercase text-slate-400 dark:border-slate-800 text-[10px]">
                <tr>
                  <th className="px-4 py-3 font-semibold">Utilisateur</th>
                  <th className="px-4 py-3 font-semibold">Plan</th>
                  <th className="px-4 py-3 font-semibold">Statut</th>
                  <th className="px-4 py-3 font-semibold">Début Abonnement</th>
                  <th className="px-4 py-3 font-semibold">Expiration Abonnement</th>
                  <th className="px-4 py-3 font-semibold">Essai Gratuit</th>
                  <th className="px-4 py-3 font-semibold text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                {users.map((u) => {
                  const trialEndMs = u.trial?.endsAt ? new Date(u.trial.endsAt).getTime() : 0;
                  const isTrialActive = Boolean(u.trial?.isActive && trialEndMs > now);
                  const remainingDays = trialEndMs > now ? Math.ceil((trialEndMs - now) / (1000 * 60 * 60 * 24)) : 0;
                  const isOnline = Boolean(u.lastSeenAt && now - new Date(u.lastSeenAt).getTime() <= 5 * 60 * 1000);

                  return (
                    <tr key={u._id} className="hover:bg-slate-50/60 dark:hover:bg-slate-800/30">
                      <td className="px-4 py-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                          <span className="font-semibold text-slate-900 dark:text-white">
                            {u.firstName ? `${u.firstName} ${u.lastName || ''}` : '—'}
                          </span>
                          {isOnline && (
                            <span
                              className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/35 px-2 py-0.5 text-[9px] font-bold text-emerald-400"
                              title={u.lastActiveFeature ? `Actif sur : ${u.lastActiveFeature}` : 'En ligne'}
                            >
                              <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                              En ligne{u.lastActiveFeature ? ` · ${u.lastActiveFeature}` : ''}
                            </span>
                          )}
                          {u.referral?.enabled && (
                            <span className="inline-flex items-center rounded-full bg-cyan-500/10 px-2 py-0.5 text-[9px] font-bold text-cyan-400 border border-cyan-500/20">
                              Partenaire ({u.referral.commissionRate || 20}%)
                            </span>
                          )}
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 mt-0.5">
                          <span className="text-[11px] text-slate-500 font-mono">{u.email}</span>
                          {u.isVerified ? (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-emerald-500/10 border border-emerald-500/25 px-1.5 py-0.5 text-[9px] font-bold text-emerald-500">
                              <MailCheck className="h-2.5 w-2.5" /> Email vérifié
                            </span>
                          ) : (
                            <span className="inline-flex items-center gap-0.5 rounded-full bg-amber-500/15 border border-amber-500/35 px-1.5 py-0.5 text-[9px] font-bold text-amber-500">
                              <MailWarning className="h-2.5 w-2.5" /> Non vérifié (OTP)
                            </span>
                          )}
                        </div>
                        {u.registrationIp && (
                          <div className="text-[10px] text-slate-400 flex items-center gap-1 mt-0.5">
                            <Globe className="h-3 w-3" /> {u.registrationIp}
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        <span className="font-bold uppercase tracking-wider text-brand-600 dark:text-brand-400 bg-brand-500/10 px-2 py-0.5 rounded">
                          {u.subscription?.plan || 'pro'}
                        </span>
                        {u.subscription?.renewalCount > 0 && (
                          <div className="mt-1">
                            <span className="inline-flex items-center gap-1 rounded bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-600 dark:text-emerald-400">
                              🔄 Réabonné ({u.subscription.renewalCount}x)
                            </span>
                          </div>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {u.subscription?.status === 'active' ? (
                          <Badge tone="green">Actif</Badge>
                        ) : u.subscription?.status === 'expired' ? (
                          <Badge tone="red">Expiré</Badge>
                        ) : (
                          <Badge tone="gray">{u.subscription?.status || 'Inactif'}</Badge>
                        )}
                      </td>

                      <td className="px-4 py-3 text-slate-500">
                        {u.subscription?.startDate ? formatDate(u.subscription.startDate) : formatDate(u.createdAt)}
                      </td>

                      <td className="px-4 py-3 text-slate-700 dark:text-slate-300 font-medium">
                        {u.subscription?.endDate ? (
                          formatDate(u.subscription.endDate)
                        ) : u.trial?.endsAt ? (
                          formatDate(u.trial.endsAt)
                        ) : (
                          <span className="text-slate-400">—</span>
                        )}
                      </td>

                      <td className="px-4 py-3">
                        {isTrialActive ? (
                          <div className="flex items-center gap-1.5">
                            <span className="h-2 w-2 rounded-full bg-cyan-400 animate-pulse"></span>
                            <span className="font-bold text-cyan-600 dark:text-cyan-400">
                              {remainingDays} {remainingDays === 1 ? 'jour restant' : 'jours restants'}
                            </span>
                          </div>
                        ) : u.trial?.isUsed ? (
                          <span className="text-slate-400 text-[11px]">Terminé ({u.trial.days}j)</span>
                        ) : (
                          <span className="text-slate-400 text-[11px]">Non démarré</span>
                        )}
                      </td>

                      <td className="px-4 py-3 text-right">
                        <div className="flex flex-wrap items-center justify-end gap-1">
                          <button
                            type="button"
                            onClick={() => setEmailTargetUser(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-indigo-500/35 bg-indigo-500/15 text-indigo-400 hover:bg-indigo-500/25 text-[11px] font-bold flex items-center gap-1 transition"
                            title={`Envoyer un email directement à ${u.email}`}
                          >
                            <Mail className="h-3 w-3" /> Email
                          </button>
                          {!u.isVerified && (
                            <button
                              type="button"
                              disabled={verifyingId === u._id}
                              onClick={() => handleVerifyEmail(u)}
                              className="px-2.5 py-1.5 rounded-lg border border-cyan-500/40 bg-cyan-500/15 text-cyan-500 hover:bg-cyan-500/25 text-[11px] font-bold flex items-center gap-1 disabled:opacity-50 transition"
                              title="Activer manuellement l'email (débloque les utilisateurs qui ne reçoivent pas le code OTP)"
                            >
                              <MailCheck className="h-3 w-3" />
                              {verifyingId === u._id ? 'Activation…' : 'Activer email'}
                            </button>
                          )}
                          <button
                            onClick={() => openEdit(u)}
                            className="px-2.5 py-1.5 rounded-lg border border-emerald-500/30 bg-emerald-500/10 text-emerald-500 hover:bg-emerald-500/20 text-[11px] font-bold flex items-center gap-1"
                            title="Activer ou modifier le plan de cet utilisateur"
                          >
                            <Sparkles className="h-3 w-3" /> Activer Plan
                          </button>
                          {u.role !== 'admin' && (
                            u.subscription?.status === 'active' ? (
                              <button
                                onClick={() => handleDisableSubscription(u)}
                                className="px-2.5 py-1.5 rounded-lg border border-amber-500/30 bg-amber-500/10 text-amber-500 hover:bg-amber-500/20 text-[11px] font-bold"
                                title="Désactiver l'abonnement (oblige à repayer)"
                              >
                                Désactiver
                              </button>
                            ) : (
                              <button
                                onClick={() => handleReactivateSubscription(u)}
                                className="px-2.5 py-1.5 rounded-lg border border-cyan-500/30 bg-cyan-500/10 text-cyan-400 hover:bg-cyan-500/20 text-[11px] font-bold"
                                title="Réactiver le plan de cet utilisateur"
                              >
                                Réactiver
                              </button>
                            )
                          )}
                          <button
                            onClick={() => openEdit(u)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-600 dark:text-slate-300 hover:text-brand-500"
                            title="Modifier les jours d'essai et l'abonnement"
                          >
                            <Pencil className="h-3.5 w-3.5" />
                          </button>
                          <button
                            onClick={() => setToDelete(u)}
                            className="p-1.5 rounded-lg border border-red-500/20 bg-red-500/10 text-red-500 hover:bg-red-500/20"
                            title="Supprimer l'utilisateur"
                          >
                            <Trash2 className="h-3.5 w-3.5" />
                          </button>
                        </div>
                      </td>
                    </tr>
                  );
                })}
              </tbody>
            </table>
          </div>

          <div className="flex items-center justify-between border-t border-slate-100 px-4 py-3 dark:border-slate-800">
            <span className="text-xs text-slate-400">Page {meta.page} sur {meta.totalPages}</span>
            <div className="flex gap-2">
              <button disabled={page <= 1} onClick={() => setPage((p) => p - 1)} className="btn-secondary !px-2.5 !py-1.5 disabled:opacity-40">
                <ChevronLeft className="h-4 w-4" />
              </button>
              <button disabled={page >= meta.totalPages} onClick={() => setPage((p) => p + 1)} className="btn-secondary !px-2.5 !py-1.5 disabled:opacity-40">
                <ChevronRight className="h-4 w-4" />
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Edit modal */}
      <Modal
        open={Boolean(editing)}
        onClose={() => setEditing(null)}
        title={`Gestion Utilisateur & Essai : ${editing?.email || ''}`}
        size="lg"
      >
        {editing && (
          <div className="space-y-4">
            {/* One-click Email OTP activation banner when user is unverified */}
            {!editing.isVerified && (
              <div className="rounded-xl border border-amber-500/40 bg-amber-500/10 p-3.5 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                <div className="flex items-start gap-2.5">
                  <MailWarning className="h-4 w-4 text-amber-500 shrink-0 mt-0.5" />
                  <div>
                    <p className="text-xs font-bold text-amber-700 dark:text-amber-300">
                      Email non vérifié (en attente de code OTP)
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      Si cet utilisateur ne parvient pas à recevoir le code OTP, activez son email en 1 clic pour lui donner l’accès immédiat.
                    </p>
                  </div>
                </div>
                <button
                  type="button"
                  disabled={verifyingId === editing._id}
                  onClick={() => handleVerifyEmail(editing)}
                  className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-500 px-3.5 py-2 text-xs font-bold text-white shadow transition shrink-0 disabled:opacity-50"
                >
                  <MailCheck className="h-3.5 w-3.5" />
                  {verifyingId === editing._id ? 'Activation…' : 'Activer l’email maintenant'}
                </button>
              </div>
            )}

            {/* Free Trial Control (Individual Days modification) */}
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Clock className="h-4 w-4 text-cyan-500" />
                  <span className="text-xs font-bold uppercase tracking-wider text-cyan-800 dark:text-cyan-300">
                    Jours d'Essai Gratuit Individuel
                  </span>
                </div>
                <span className="text-xs font-mono font-bold text-cyan-500">
                  {form.trialDays} jours configurés
                </span>
              </div>

              <p className="text-xs text-slate-600 dark:text-slate-400">
                Vous pouvez ajuster ou prolonger le nombre exact de jours d'essai gratuit pour cet utilisateur. Cela repousse automatiquement la date d'expiration.
              </p>

              <div>
                <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-1">
                  Nombre de jours d'essai actif :
                </label>
                <input
                  type="number"
                  min="0"
                  max="365"
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500 font-bold"
                  value={form.trialDays}
                  onChange={(e) => setForm({ ...form, trialDays: Number(e.target.value) })}
                />
              </div>

              {/* Quick Increase Buttons */}
              <div>
                <span className="text-[11px] font-semibold text-slate-500 block mb-1.5">
                  Prolongation rapide :
                </span>
                <div className="flex flex-wrap gap-2">
                  {[3, 7, 14, 30].map((days) => (
                    <button
                      key={days}
                      type="button"
                      onClick={() => handleAddTrialDays(days)}
                      className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-cyan-500/10 border border-cyan-500/20 text-cyan-600 dark:text-cyan-400 hover:bg-cyan-500/20 transition flex items-center gap-1"
                    >
                      <PlusCircle className="h-3 w-3" /> +{days} jours
                    </button>
                  ))}
                  <button
                    type="button"
                    onClick={() => setForm({ ...form, trialDays: 0 })}
                    className="px-2.5 py-1 text-xs font-semibold rounded-lg bg-red-500/10 border border-red-500/20 text-red-500 hover:bg-red-500/20 transition"
                  >
                    Mettre fin à l'essai (0j)
                  </button>
                </div>
              </div>
            </div>

            {/* Plan and Status */}
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Plan Assigné (Activation Admin)</label>
                <select
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500"
                  value={form.plan}
                  onChange={(e) => setForm({ ...form, plan: e.target.value, status: e.target.value === 'free' ? form.status : 'active' })}
                >
                  <option value="free">Free (Gratuit)</option>
                  {availablePlans.length > 0 ? (
                    availablePlans.map((pl) => (
                      <option key={pl.id} value={pl.id}>
                        {pl.name} ({Number(pl.price || 0).toLocaleString('fr-FR')} {pl.currency || 'XOF'})
                      </option>
                    ))
                  ) : (
                    <>
                      <option value="1mois">1 Mois</option>
                      <option value="2mois">2 Mois</option>
                      <option value="1an">1 An VIP</option>
                    </>
                  )}
                  <option value="partner_lifetime">Partenaire VIP (Accès à vie)</option>
                </select>
              </div>

              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Statut Abonnement</label>
                <select
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500"
                  value={form.status}
                  onChange={(e) => setForm({ ...form, status: e.target.value })}
                >
                  <option value="active">Actif</option>
                  <option value="expired">Expiré</option>
                  <option value="cancelled">Annulé</option>
                </select>
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold uppercase text-slate-500 mb-1">Rôle Système</label>
                <select
                  className="w-full px-3 py-2 text-sm bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 rounded-xl focus:ring-2 focus:ring-brand-500"
                  value={form.role}
                  onChange={(e) => setForm({ ...form, role: e.target.value })}
                >
                  <option value="user">Utilisateur standard</option>
                  <option value="admin">Administrateur</option>
                </select>
              </div>

              <div className="flex items-center pt-5">
                <label className="flex items-center gap-2 text-xs font-semibold text-slate-700 dark:text-slate-300 cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.isVerified}
                    onChange={(e) => setForm({ ...form, isVerified: e.target.checked })}
                    className="rounded text-brand-600 focus:ring-brand-500 h-4 w-4"
                  />
                  <span>Email vérifié par OTP</span>
                </label>
              </div>
            </div>

            {/* Referral Partner Toggle & Commission */}
            <div className="rounded-xl border border-cyan-500/30 bg-cyan-500/5 p-4 space-y-3">
              <div className="flex items-center justify-between">
                <div>
                  <h4 className="text-xs font-bold uppercase tracking-wider text-cyan-400">Programme Partenaire & Parrainage</h4>
                  <p className="text-[11px] text-slate-400">Active l'accès parrainage et le bouton dans le dashboard de l'utilisateur.</p>
                </div>
                <label className="relative inline-flex items-center cursor-pointer">
                  <input
                    type="checkbox"
                    checked={form.referralEnabled}
                    onChange={(e) => setForm({ ...form, referralEnabled: e.target.checked })}
                    className="sr-only peer"
                  />
                  <div className="w-11 h-6 bg-slate-700 peer-focus:outline-none rounded-full peer peer-checked:after:translate-x-full peer-checked:after:border-white after:content-[''] after:absolute after:top-[2px] after:left-[2px] after:bg-white after:border-gray-300 after:border after:rounded-full after:h-5 after:w-5 after:transition-all peer-checked:bg-cyan-500"></div>
                </label>
              </div>

              {form.referralEnabled && (
                <div className="pt-2 border-t border-cyan-500/20 grid grid-cols-2 gap-3">
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-400 mb-1">Taux de Commission (%)</label>
                    <input
                      type="number"
                      min="1"
                      max="100"
                      value={form.commissionRate}
                      onChange={(e) => setForm({ ...form, commissionRate: e.target.value })}
                      className="w-full px-3 py-1.5 text-sm bg-white dark:bg-slate-900 border border-slate-700 rounded-lg text-slate-100"
                    />
                  </div>
                  <div>
                    <label className="block text-xs font-semibold uppercase text-slate-400 mb-1">Code Parrainage</label>
                    <input
                      type="text"
                      readOnly
                      value={editing.referralCode || 'Généré automatiquement'}
                      className="w-full px-3 py-1.5 text-xs font-mono bg-slate-900/60 border border-slate-700 rounded-lg text-cyan-300"
                    />
                  </div>
                </div>
              )}
            </div>

            {/* Anti-Abuse Audit info */}
            <div className="rounded-xl bg-slate-50 dark:bg-slate-800/40 p-3 border border-slate-100 dark:border-slate-800 text-[11px] text-slate-500 space-y-1">
              <span className="font-semibold uppercase tracking-wider block text-slate-400">Empreinte & Sécurité Anti-Abus :</span>
              <p>IP Inscription : <strong className="font-mono text-slate-700 dark:text-slate-200">{editing.registrationIp || 'Non tracée'}</strong></p>
              <p>Empreinte Appareil : <strong className="font-mono text-slate-700 dark:text-slate-200 truncate inline-block max-w-[300px] align-bottom">{editing.deviceFingerprint || 'Standard'}</strong></p>
            </div>

            {/* Modal actions */}
            <div className="flex justify-end gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
              <Button variant="ghost" onClick={() => setEditing(null)}>
                Annuler
              </Button>
              <Button onClick={save} loading={saving}>
                Enregistrer les Modifications
              </Button>
            </div>
          </div>
        )}
      </Modal>

      {/* Delete confirm */}
      <Modal
        open={Boolean(toDelete)}
        onClose={() => setToDelete(null)}
        title="Supprimer cet utilisateur ?"
        footer={
          <>
            <Button variant="ghost" onClick={() => setToDelete(null)}>Annuler</Button>
            <Button variant="danger" onClick={confirmDelete}>Supprimer définitivement</Button>
          </>
        }
      >
        <p className="text-sm text-slate-600 dark:text-slate-400">
          Êtes-vous sûr de vouloir supprimer le compte <strong>{toDelete?.email}</strong> ? Cette action est irréversible.
        </p>
      </Modal>
      {/* Broadcast Email Modal (Announcements & Feature Updates) */}
      <BroadcastEmailModal
        open={broadcastOpen}
        onClose={() => setBroadcastOpen(false)}
        adminEmail={currentAdmin?.email || ''}
      />

      {/* Direct Individual User Email Modal */}
      <DirectUserEmailModal
        user={emailTargetUser}
        open={Boolean(emailTargetUser)}
        onClose={() => setEmailTargetUser(null)}
      />
    </div>
  );
}
