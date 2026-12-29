import { useEffect, useState, useCallback } from 'react';
import {
  BarChart3,
  Users,
  Eye,
  Smartphone,
  Monitor,
  Tablet,
  TrendingUp,
  RefreshCw,
  Compass,
  FileText,
  Activity,
  Layers,
  Radio,
  Calendar,
  Search,
  Mail,
  Phone,
  Clock,
  MailCheck,
  MailWarning,
} from 'lucide-react';
import {
  ResponsiveContainer,
  XAxis,
  YAxis,
  Tooltip,
  CartesianGrid,
  AreaChart,
  Area,
} from 'recharts';
import Spinner from '../../components/ui/Spinner.jsx';
import Badge from '../../components/ui/Badge.jsx';
import Button from '../../components/ui/Button.jsx';
import DirectUserEmailModal from '../../components/admin/DirectUserEmailModal.jsx';
import { analyticsApi } from '../../services/endpoints.js';
import { formatNumber } from '../../utils/format.js';

const formatTimeHm = (iso) => {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  return d.toLocaleTimeString('fr-FR', { hour: '2-digit', minute: '2-digit' });
};

const formatRelativeAgo = (iso) => {
  if (!iso) return '';
  const diffSec = Math.max(0, Math.floor((Date.now() - new Date(iso).getTime()) / 1000));
  if (diffSec < 30) return 'à l’instant';
  if (diffSec < 60) return `il y a ${diffSec}s`;
  const mins = Math.floor(diffSec / 60);
  return `il y a ${mins} min`;
};

const todayIsoLocal = () => {
  const d = new Date();
  return `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
};

export default function AdminAnalytics() {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [selectedDate, setSelectedDate] = useState(todayIsoLocal);
  const [userSearch, setUserSearch] = useState('');
  const [autoRefresh, setAutoRefresh] = useState(true);
  const [emailTargetUser, setEmailTargetUser] = useState(null);

  const loadData = useCallback(
    async (dateStr = selectedDate, silent = false) => {
      if (!silent) setRefreshing(true);
      try {
        const res = await analyticsApi.adminAnalytics({ date: dateStr || undefined });
        setData(res.data.data);
      } catch (err) {
        console.error('Failed to load analytics:', err);
      } finally {
        setLoading(false);
        setRefreshing(false);
      }
    },
    [selectedDate]
  );

  useEffect(() => {
    loadData(selectedDate);
  }, [selectedDate, loadData]);

  // Live auto-refresh every 30s so online users & daily activity stay real-time
  useEffect(() => {
    if (!autoRefresh) return undefined;
    const id = setInterval(() => {
      if (typeof document !== 'undefined' && document.hidden) return;
      loadData(selectedDate, true);
    }, 30000);
    return () => clearInterval(id);
  }, [autoRefresh, selectedDate, loadData]);

  const handleRefresh = () => {
    loadData(selectedDate, false);
  };

  if (loading) {
    return (
      <div className="flex h-96 items-center justify-center">
        <Spinner label="Chargement des statistiques d'audience et utilisateurs en ligne..." />
      </div>
    );
  }

  const summary = data?.summary || {
    totalViews: 0,
    todayViews: 0,
    uniqueVisitorsToday: 0,
    onlineUsersCount: 0,
    activeLoggedUsersToday: 0,
  };
  const onlineUsers = data?.onlineUsers || [];
  const dailyUserActivity = data?.dailyUserActivity || [];
  const topFeatures = data?.topFeatures || [];
  const topPages = data?.topPages || [];
  const devices = data?.devices || [];
  const timeline = data?.timeline || [];

  const q = userSearch.trim().toLowerCase();
  const filteredDailyUsers = q
    ? dailyUserActivity.filter((u) => {
        const fullName = `${u.firstName || ''} ${u.lastName || ''}`.toLowerCase();
        const featText = (u.features || []).map((f) => f.name.toLowerCase()).join(' ');
        return (
          fullName.includes(q) ||
          String(u.email || '').toLowerCase().includes(q) ||
          String(u.phone || '').toLowerCase().includes(q) ||
          featText.includes(q)
        );
      })
    : dailyUserActivity;

  return (
    <div className="space-y-6">
      {/* Header */}
      <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <div className="flex items-center gap-2.5">
            <div className="flex h-10 w-10 items-center justify-center rounded-xl bg-brand-500/10 text-brand-500">
              <BarChart3 className="h-5 w-5" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-slate-900 dark:text-white">
                Analytics, Utilisateurs en Ligne &amp; Suivi Quotidien
              </h1>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Suivez les utilisateurs connectés en temps réel et les fonctionnalités parcourues par chaque utilisateur au cours de la journée.
              </p>
            </div>
          </div>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            onClick={() => setAutoRefresh((v) => !v)}
            className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-2 text-xs font-bold transition ${
              autoRefresh
                ? 'border-emerald-500/40 bg-emerald-500/10 text-emerald-500'
                : 'border-slate-200 dark:border-slate-700 text-slate-500'
            }`}
            title="Actualisation automatique toutes les 30 secondes"
          >
            <span className={`h-2 w-2 rounded-full ${autoRefresh ? 'bg-emerald-500 animate-pulse' : 'bg-slate-400'}`} />
            <span>Live 30s</span>
          </button>

          <Button
            variant="secondary"
            onClick={handleRefresh}
            disabled={refreshing}
            className="flex items-center gap-2 text-xs"
          >
            <RefreshCw className={`h-3.5 w-3.5 ${refreshing ? 'animate-spin' : ''}`} />
            {refreshing ? 'Actualisation...' : 'Actualiser'}
          </Button>
        </div>
      </div>

      {/* KPI Cards */}
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 xl:grid-cols-4">
        <div className="card p-5 border border-emerald-500/35 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-emerald-500">
              Utilisateurs En Ligne
            </span>
            <div className="rounded-lg bg-emerald-500/15 p-2 text-emerald-500">
              <Radio className="h-4 w-4 animate-pulse" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-black text-emerald-500">
            {formatNumber(summary.onlineUsersCount)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Actifs dans les 5 dernières minutes</p>
        </div>

        <div className="card p-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Utilisateurs Actifs ({selectedDate})
            </span>
            <div className="rounded-lg bg-purple-500/10 p-2 text-purple-500">
              <Users className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-black text-purple-500">
            {formatNumber(summary.activeLoggedUsersToday)}
          </p>
          <p className="mt-1 text-xs text-slate-400">
            Comptes suivis ({formatNumber(summary.uniqueVisitorsToday)} visiteurs IP)
          </p>
        </div>

        <div className="card p-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Visites du Jour
            </span>
            <div className="rounded-lg bg-cyan-500/10 p-2 text-cyan-500">
              <TrendingUp className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-black text-cyan-500">
            {formatNumber(summary.todayViews)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Pages &amp; outils consultés le {selectedDate}</p>
        </div>

        <div className="card p-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-slate-500">
              Total Visites Cumulées
            </span>
            <div className="rounded-lg bg-blue-500/10 p-2 text-blue-500">
              <Eye className="h-4 w-4" />
            </div>
          </div>
          <p className="mt-2 text-3xl font-black text-slate-900 dark:text-white">
            {formatNumber(summary.totalViews)}
          </p>
          <p className="mt-1 text-xs text-slate-400">Pages vues enregistrées (90 derniers jours)</p>
        </div>
      </div>

      {/* LIVE ONLINE USERS PANEL */}
      <div className="card p-5 border border-emerald-500/30 bg-white dark:bg-slate-900 shadow-sm">
        <div className="flex flex-wrap items-center justify-between gap-2 border-b border-slate-100 dark:border-slate-800 pb-3">
          <div className="flex items-center gap-2">
            <span className="h-2.5 w-2.5 rounded-full bg-emerald-500 animate-pulse" />
            <h2 className="font-bold text-slate-900 dark:text-white text-sm">
              Utilisateurs en ligne en temps réel ({onlineUsers.length})
            </h2>
          </div>
          <span className="text-[11px] text-slate-400">
            Présence détectée automatiquement toutes les 45 secondes
          </span>
        </div>

        {onlineUsers.length === 0 ? (
          <p className="py-6 text-center text-xs text-slate-400">
            Aucun autre utilisateur connecté dans les 5 dernières minutes.
          </p>
        ) : (
          <div className="mt-4 grid gap-3 sm:grid-cols-2 xl:grid-cols-3">
            {onlineUsers.map((u) => {
              const DevIcon =
                u.lastDeviceType === 'mobile'
                  ? Smartphone
                  : u.lastDeviceType === 'tablet'
                  ? Tablet
                  : Monitor;
              return (
                <div
                  key={u._id}
                  className="rounded-xl border border-emerald-500/25 bg-emerald-500/5 p-3.5 flex flex-col justify-between gap-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="flex items-center gap-2.5 min-w-0">
                      <div className="relative flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gradient-to-br from-emerald-500 to-cyan-500 text-xs font-black text-slate-950">
                        {(u.firstName?.[0] || u.email?.[0] || 'U').toUpperCase()}
                        <span className="absolute -bottom-0.5 -right-0.5 h-3 w-3 rounded-full border-2 border-slate-900 bg-emerald-400" />
                      </div>
                      <div className="min-w-0">
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                          {u.firstName ? `${u.firstName} ${u.lastName || ''}` : u.email}
                        </p>
                        <p className="text-[11px] font-mono text-slate-500 dark:text-slate-400 truncate">
                          {u.email}
                        </p>
                      </div>
                    </div>
                    <span className="rounded bg-brand-500/15 px-1.5 py-0.5 text-[9.5px] font-black uppercase text-brand-500 shrink-0">
                      {u.plan}
                    </span>
                  </div>

                  <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] pt-2 border-t border-emerald-500/15">
                    <div className="flex items-center gap-1.5 text-cyan-500 font-semibold truncate">
                      <DevIcon className="h-3.5 w-3.5 shrink-0" />
                      <span className="truncate">{u.lastActiveFeature}</span>
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <span className="text-[10px] text-slate-400">
                        {formatRelativeAgo(u.lastSeenAt)}
                      </span>
                      <button
                        type="button"
                        onClick={() => setEmailTargetUser(u)}
                        className="rounded-md border border-indigo-500/35 bg-indigo-500/15 px-2 py-0.5 text-[10px] font-bold text-indigo-400 hover:bg-indigo-500/25 transition inline-flex items-center gap-1"
                        title={`Envoyer un email à ${u.email}`}
                      >
                        <Mail className="h-2.5 w-2.5" /> Email
                      </button>
                    </div>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PER-USER DAILY FEATURE ACTIVITY TRACKER */}
      <div className="card p-5 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm space-y-4">
        <div className="flex flex-col gap-3 lg:flex-row lg:items-center lg:justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
          <div>
            <h2 className="font-bold text-slate-900 dark:text-white text-sm flex items-center gap-2">
              <Activity className="h-4 w-4 text-cyan-500" />
              Fonctionnalités parcourues par utilisateur ({filteredDailyUsers.length} utilisateur{filteredDailyUsers.length > 1 ? 's' : ''})
            </h2>
            <p className="text-[11px] text-slate-400 mt-0.5">
              Détail complet de chaque utilisateur connecté et des outils qu’il a utilisés au cours de la journée sélectionnée.
            </p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <div className="relative">
              <Search className="pointer-events-none absolute left-2.5 top-1/2 h-3.5 w-3.5 -translate-y-1/2 text-slate-400" />
              <input
                type="text"
                value={userSearch}
                onChange={(e) => setUserSearch(e.target.value)}
                placeholder="Filtrer par nom, email ou outil..."
                className="pl-8 pr-3 py-1.5 text-xs rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 text-slate-900 dark:text-white focus:outline-none focus:ring-2 focus:ring-brand-500 w-56"
              />
            </div>
            <div className="flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800 px-2.5 py-1.5">
              <Calendar className="h-3.5 w-3.5 text-brand-500" />
              <input
                type="date"
                value={selectedDate}
                max={todayIsoLocal()}
                onChange={(e) => setSelectedDate(e.target.value)}
                className="bg-transparent text-xs font-semibold text-slate-900 dark:text-white focus:outline-none"
              />
            </div>
          </div>
        </div>

        {filteredDailyUsers.length === 0 ? (
          <p className="py-10 text-center text-xs text-slate-400">
            Aucune activité utilisateur enregistrée pour le {selectedDate}.
          </p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-xs">
              <thead className="border-b border-slate-100 dark:border-slate-800 text-left uppercase text-slate-400 text-[10px]">
                <tr>
                  <th className="py-2.5 pr-4 font-semibold">Utilisateur &amp; Infos</th>
                  <th className="py-2.5 pr-4 font-semibold">Plan &amp; Statut</th>
                  <th className="py-2.5 pr-4 font-semibold">Fonctionnalités parcourues</th>
                  <th className="py-2.5 pr-4 font-semibold">Horaires / Activité</th>
                  <th className="py-2.5 text-right font-semibold">Action</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/70">
                {filteredDailyUsers.map((u) => (
                  <tr key={u.userId} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30 align-top">
                    <td className="py-3 pr-4">
                      <div className="flex items-center gap-2">
                        <span className="font-bold text-slate-900 dark:text-white">
                          {u.firstName ? `${u.firstName} ${u.lastName || ''}` : '—'}
                        </span>
                        {u.isOnline && (
                          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-500/15 border border-emerald-500/30 px-1.5 py-0.5 text-[9px] font-bold text-emerald-400">
                            <span className="h-1.5 w-1.5 rounded-full bg-emerald-400 animate-pulse" />
                            En ligne
                          </span>
                        )}
                      </div>
                      <div className="text-[11px] font-mono text-slate-500 dark:text-slate-300 mt-0.5">
                        {u.email}
                      </div>
                      <div className="flex flex-wrap items-center gap-2 mt-1 text-[10px] text-slate-400">
                        {u.phone && (
                          <span className="inline-flex items-center gap-0.5">
                            <Phone className="h-2.5 w-2.5" /> {u.phone}
                          </span>
                        )}
                        {u.isVerified ? (
                          <span className="inline-flex items-center gap-0.5 text-emerald-500 font-semibold">
                            <MailCheck className="h-2.5 w-2.5" /> Vérifié
                          </span>
                        ) : (
                          <span className="inline-flex items-center gap-0.5 text-amber-500 font-semibold">
                            <MailWarning className="h-2.5 w-2.5" /> Non vérifié
                          </span>
                        )}
                      </div>
                    </td>

                    <td className="py-3 pr-4">
                      <span className="inline-block rounded bg-brand-500/15 px-2 py-0.5 text-[10px] font-black uppercase text-brand-500">
                        {u.plan}
                      </span>
                      <div className="mt-1 text-[10px] text-slate-400">
                        {u.isTrialActive ? 'Essai gratuit actif' : u.subscriptionStatus}
                      </div>
                      <div className="mt-1 flex items-center gap-1 text-[10px] text-slate-400">
                        {(u.devices || []).map((d) => (
                          <span key={d} className="rounded bg-slate-100 dark:bg-slate-800 px-1.5 py-0.5 capitalize">
                            {d}
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 pr-4 max-w-md">
                      <div className="flex flex-wrap gap-1.5">
                        {(u.features || []).map((feat) => (
                          <span
                            key={`${u.userId}-${feat.name}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-cyan-500/30 bg-cyan-500/10 px-2 py-1 text-[10.5px] font-semibold text-cyan-700 dark:text-cyan-200"
                            title={`Dernier passage : ${formatTimeHm(feat.lastVisitedAt)} (${feat.path})`}
                          >
                            <span>{feat.name}</span>
                            <span className="rounded bg-cyan-500/25 px-1 text-[9.5px] font-black text-cyan-900 dark:text-cyan-100">
                              ×{feat.count}
                            </span>
                            <span className="text-[9px] text-slate-400 font-mono">
                              {formatTimeHm(feat.lastVisitedAt)}
                            </span>
                          </span>
                        ))}
                      </div>
                    </td>

                    <td className="py-3 pr-4 text-[11px] text-slate-500 dark:text-slate-300 whitespace-nowrap">
                      <div className="font-bold text-slate-900 dark:text-white">
                        {u.totalViews} visite{u.totalViews > 1 ? 's' : ''}
                      </div>
                      <div className="flex items-center gap-1 text-[10px] text-slate-400 mt-0.5">
                        <Clock className="h-3 w-3" />
                        <span>
                          {formatTimeHm(u.firstSeenAt)} → {formatTimeHm(u.lastSeenAt)}
                        </span>
                      </div>
                    </td>

                    <td className="py-3 text-right">
                      <button
                        type="button"
                        onClick={() => setEmailTargetUser(u)}
                        className="inline-flex items-center gap-1 rounded-lg border border-indigo-500/35 bg-indigo-500/15 px-2.5 py-1.5 text-[11px] font-bold text-indigo-400 hover:bg-indigo-500/25 transition"
                        title={`Envoyer un email à ${u.email}`}
                      >
                        <Mail className="h-3 w-3" /> Email
                      </button>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {/* Main Grid: Top Features & Top Pages */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-2">
        {/* Top Features */}
        <div className="card p-6 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <Layers className="h-4 w-4 text-brand-500" />
              <h2 className="font-bold text-slate-900 dark:text-white text-sm">
                Fonctionnalités les Plus Visité(e)s
              </h2>
            </div>
            <Badge tone="purple">Top 10</Badge>
          </div>

          <div className="mt-4 space-y-3">
            {topFeatures.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">Aucune donnée pour le moment.</p>
            ) : (
              topFeatures.map((feat, idx) => (
                <div key={feat.name} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-medium text-slate-800 dark:text-slate-200 flex items-center gap-2">
                      <span className="flex h-5 w-5 items-center justify-center rounded-full bg-slate-100 dark:bg-slate-800 text-[10px] font-bold text-slate-500">
                        {idx + 1}
                      </span>
                      {feat.name}
                    </span>
                    <span className="font-semibold text-slate-900 dark:text-white">
                      {formatNumber(feat.count)} vues ({feat.percentage}%)
                    </span>
                  </div>
                  <div className="h-2 w-full rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full rounded-full bg-gradient-to-r from-brand-500 to-cyan-400 transition-all duration-500"
                      style={{ width: `${Math.max(5, Math.min(100, feat.percentage))}%` }}
                    />
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        {/* Top Pages */}
        <div className="card p-6 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center justify-between border-b border-slate-100 dark:border-slate-800 pb-3">
            <div className="flex items-center gap-2">
              <FileText className="h-4 w-4 text-emerald-500" />
              <h2 className="font-bold text-slate-900 dark:text-white text-sm">
                Pages les Plus Consultées
              </h2>
            </div>
            <Badge tone="green">14 jours</Badge>
          </div>

          <div className="mt-4 overflow-x-auto">
            {topPages.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">Aucune page enregistrée.</p>
            ) : (
              <table className="w-full text-xs">
                <thead className="border-b border-slate-100 dark:border-slate-800 text-left text-[10px] uppercase text-slate-400">
                  <tr>
                    <th className="py-2 font-semibold">Page</th>
                    <th className="py-2 font-semibold">Chemin</th>
                    <th className="py-2 text-right font-semibold">Vues</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800/60">
                  {topPages.map((p) => (
                    <tr key={p.path} className="hover:bg-slate-50/50 dark:hover:bg-slate-800/30">
                      <td className="py-2.5 font-medium text-slate-800 dark:text-slate-200">{p.feature}</td>
                      <td className="py-2.5 font-mono text-[11px] text-slate-400">{p.path}</td>
                      <td className="py-2.5 text-right font-bold text-slate-900 dark:text-white">
                        {formatNumber(p.count)}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>
      </div>

      {/* Bottom Row: Traffic Evolution & Device Breakdown */}
      <div className="grid grid-cols-1 gap-6 lg:grid-cols-3">
        {/* Traffic Chart */}
        <div className="card p-6 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm lg:col-span-2">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <TrendingUp className="h-4 w-4 text-cyan-500" />
            <h2 className="font-bold text-slate-900 dark:text-white text-sm">
              Évolution du Trafic (14 derniers jours)
            </h2>
          </div>

          <div className="h-64 w-full">
            {timeline.length === 0 ? (
              <div className="flex h-full items-center justify-center text-xs text-slate-400">
                Pas encore assez de données pour afficher la courbe.
              </div>
            ) : (
              <ResponsiveContainer width="100%" height="100%">
                <AreaChart data={timeline} margin={{ top: 10, right: 10, left: -20, bottom: 0 }}>
                  <defs>
                    <linearGradient id="viewsGrad" x1="0" y1="0" x2="0" y2="1">
                      <stop offset="5%" stopColor="#06b6d4" stopOpacity={0.4} />
                      <stop offset="95%" stopColor="#06b6d4" stopOpacity={0} />
                    </linearGradient>
                  </defs>
                  <CartesianGrid strokeDasharray="3 3" strokeOpacity={0.15} />
                  <XAxis dataKey="date" tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <YAxis allowDecimals={false} tick={{ fontSize: 10 }} stroke="#94a3b8" />
                  <Tooltip
                    contentStyle={{
                      borderRadius: 10,
                      border: 'none',
                      background: '#0f172a',
                      color: '#fff',
                      fontSize: 12,
                    }}
                  />
                  <Area
                    type="monotone"
                    dataKey="views"
                    name="Pages vues"
                    stroke="#06b6d4"
                    fillOpacity={1}
                    fill="url(#viewsGrad)"
                    strokeWidth={2}
                  />
                </AreaChart>
              </ResponsiveContainer>
            )}
          </div>
        </div>

        {/* Device Breakdown */}
        <div className="card p-6 border border-slate-200/80 dark:border-slate-800 bg-white dark:bg-slate-900 shadow-sm">
          <div className="flex items-center gap-2 mb-4 pb-2 border-b border-slate-100 dark:border-slate-800">
            <Compass className="h-4 w-4 text-amber-500" />
            <h2 className="font-bold text-slate-900 dark:text-white text-sm">
              Répartition par Appareil
            </h2>
          </div>

          <div className="space-y-4">
            {devices.length === 0 ? (
              <p className="text-center py-8 text-xs text-slate-400">Aucune donnée d'appareil.</p>
            ) : (
              devices.map((dev) => {
                const Icon = dev.type === 'mobile' ? Smartphone : dev.type === 'tablet' ? Tablet : Monitor;
                const label = dev.type === 'mobile' ? 'Smartphones (Mobile)' : dev.type === 'tablet' ? 'Tablettes' : 'Ordinateurs (Desktop)';
                return (
                  <div key={dev.type} className="rounded-xl border border-slate-100 dark:border-slate-800/80 p-3 bg-slate-50/50 dark:bg-slate-800/30">
                    <div className="flex items-center justify-between text-xs mb-1.5">
                      <div className="flex items-center gap-2 font-semibold text-slate-800 dark:text-slate-200">
                        <Icon className="h-4 w-4 text-brand-500" />
                        <span>{label}</span>
                      </div>
                      <span className="font-bold text-slate-900 dark:text-white">{dev.percentage}%</span>
                    </div>
                    <div className="h-1.5 w-full rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
                      <div
                        className="h-full rounded-full bg-brand-500"
                        style={{ width: `${dev.percentage}%` }}
                      />
                    </div>
                    <p className="mt-1 text-[11px] text-slate-400">{formatNumber(dev.count)} sessions</p>
                  </div>
                );
              })
            )}
          </div>
        </div>
      </div>

      {/* Direct Individual User Email Modal */}
      <DirectUserEmailModal
        user={emailTargetUser}
        open={Boolean(emailTargetUser)}
        onClose={() => setEmailTargetUser(null)}
      />
    </div>
  );
}
