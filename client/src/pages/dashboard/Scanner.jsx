import { useState, useRef, useEffect, useCallback } from 'react';
import toast from 'react-hot-toast';
import { UploadCloud, Image as ImageIcon, X, ScanLine, Clipboard } from 'lucide-react';
import Button from '../../components/ui/Button.jsx';
import AnalysisResult from '../../components/analysis/AnalysisResult.jsx';
import EmailVerification from '../../components/auth/EmailVerification.jsx';
import UpgradeGate from '../../components/common/UpgradeGate.jsx';
import { scanApi, analysisApi, marketApi, strategyApi, downloadBlob } from '../../services/endpoints.js';
import { getErrorMessage } from '../../services/api.js';
import { useAuth } from '../../context/AuthContext.jsx';

const ALLOWED = ['image/png', 'image/jpeg', 'image/jpg', 'image/webp'];
const MAX_SIZE = 10 * 1024 * 1024;

const BUILTIN_STRATEGIES = [
  {
    key: 'smc',
    name: 'Smart Money Concepts (SMC)',
    rules: 'Smart Money Concepts (SMC) : Identifier Order Blocks (OB) institutionnels non mitigés, Fair Value Gaps (FVG) et balayage de liquidité Buy-Side / Sell-Side (BSL/SSL). R:R minimum 1:3.',
  },
  {
    key: 'support_resistance',
    name: 'Support & Résistance (Price Action)',
    rules: 'Support & Résistance : Polarité horizontale majeure, détection des doubles sommets (EQH) et doubles creux (EQL), entrée sur cassure et retest validé.',
  },
  {
    key: 'ict',
    name: 'ICT Precision (Killzones & Sweeps)',
    rules: 'ICT (Inner Circle Trader) : Prise de liquidité en session Killzone, Judas Swing, Optimal Trade Entry (OTE 62%-79%) et ciblage des déséquilibres.',
  },
  {
    key: 'trend_following',
    name: 'Trend Momentum & Pullback EMA',
    rules: 'Suivi de Tendance : Alignement des EMA dynamiques (21/50/200), retracement propre dans la zone de valeur et confirmation de reprise du flux.',
  },
];

const compressImageIfNeeded = (file) =>
  new Promise((resolve) => {
    if (!file || file.size <= 900 * 1024) {
      resolve(file);
      return;
    }
    const img = new Image();
    const url = URL.createObjectURL(file);
    img.onload = () => {
      try {
        const maxDim = 1600;
        const scale = Math.min(1, maxDim / Math.max(img.width, img.height));
        const canvas = document.createElement('canvas');
        canvas.width = Math.max(1, Math.round(img.width * scale));
        canvas.height = Math.max(1, Math.round(img.height * scale));
        const ctx = canvas.getContext('2d');
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        canvas.toBlob(
          (blob) => {
            URL.revokeObjectURL(url);
            if (!blob || blob.size >= file.size) {
              resolve(file);
            } else {
              const outName = (file.name || 'chart.jpg').replace(/\.[^.]+$/, '.jpg');
              resolve(new File([blob], outName, { type: 'image/jpeg' }));
            }
          },
          'image/jpeg',
          0.88
        );
      } catch {
        URL.revokeObjectURL(url);
        resolve(file);
      }
    };
    img.onerror = () => {
      URL.revokeObjectURL(url);
      resolve(file);
    };
    img.src = url;
  });

/** The AI Scanner: upload (drag/drop/paste/select), preview, scan, show result. */
export default function Scanner() {
  const { user, refreshUser, requireEmailVerification, isFreePlan, capabilities } = useAuth();
  const needsVerification = requireEmailVerification && !user?.isVerified;
  const freeScansUsed = capabilities?.scansUsed ?? Number(user?.subscription?.scansUsed || 0);
  const freeScansMax = capabilities?.maxScans ?? 10;
  const freeScansRemaining = isFreePlan ? Math.max(0, freeScansMax - freeScansUsed) : Infinity;
  const freeScanLimitReached = Boolean(isFreePlan && freeScansRemaining <= 0);
  const [file, setFile] = useState(null);
  const [preview, setPreview] = useState(null);
  const [dragging, setDragging] = useState(false);
  const [scanning, setScanning] = useState(false);
  const [exporting, setExporting] = useState(false);
  const [result, setResult] = useState(null);
  const [market, setMarket] = useState(null);
  const [customStrategy, setCustomStrategy] = useState('');
  const [saveStrategy, setSaveStrategy] = useState(false);
  const [showStrategyBox, setShowStrategyBox] = useState(false);
  const [systemStrategies, setSystemStrategies] = useState([]);
  const [selectedPreset, setSelectedPreset] = useState('');
  const inputRef = useRef(null);

  // Load available admin / system strategies
  useEffect(() => {
    strategyApi
      .list()
      .then(({ data }) => {
        if (data?.data?.strategies) {
          setSystemStrategies(data.data.strategies);
        }
      })
      .catch(() => {});
  }, []);

  // Prepopulate customStrategy from user preferences if available
  useEffect(() => {
    if (user?.preferences?.customStrategy || user?.preferences?.tradingStrategy) {
      const saved =
        user.preferences.customStrategy ||
        (typeof user.preferences.tradingStrategy === 'string'
          ? user.preferences.tradingStrategy
          : user.preferences.tradingStrategy?.rules?.join('\n') || '');
      if (saved) {
        setCustomStrategy(saved);
        setShowStrategyBox(true);
      }
    }
  }, [user]);

  const setChosenFile = useCallback((f) => {
    if (!f) return;
    const isValidMime = ALLOWED.includes(f.type) || /\.(png|jpe?g|webp)$/i.test(f.name || '');
    if (!isValidMime) {
      toast.error('Unsupported format. Use PNG, JPG, JPEG, or WEBP.');
      return;
    }
    if (f.size > MAX_SIZE) {
      toast.error('File too large. Max 10 MB.');
      return;
    }
    setFile(f);
    setResult(null);
    const reader = new FileReader();
    reader.onload = () => {
      if (typeof reader.result === 'string' && reader.result.startsWith('data:')) {
        setPreview(reader.result);
      } else {
        setPreview(URL.createObjectURL(f));
      }
    };
    reader.onerror = () => {
      setPreview(URL.createObjectURL(f));
    };
    reader.readAsDataURL(f);
  }, []);

  // Paste-from-clipboard support.
  useEffect(() => {
    const onPaste = (e) => {
      const item = [...(e.clipboardData?.items || [])].find((i) => i.type.startsWith('image/'));
      if (item) setChosenFile(item.getAsFile());
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, [setChosenFile]);

  const onDrop = (e) => {
    e.preventDefault();
    setDragging(false);
    setChosenFile(e.dataTransfer.files?.[0]);
  };

  const clear = () => {
    setFile(null);
    setPreview(null);
    setResult(null);
    setMarket(null);
  };

  const scan = async () => {
    if (!file) return;
    if (needsVerification) {
      toast.error("Veuillez vérifier votre email avant de scanner.");
      return;
    }
    setScanning(true);
    try {
      const uploadFile = await compressImageIfNeeded(file);
      const form = new FormData();
      form.append('image', uploadFile);
      if (customStrategy.trim()) {
        form.append('strategy', customStrategy.trim());
      }
      if (saveStrategy) {
        form.append('saveStrategy', 'true');
      }
      const { data } = await scanApi.scanAsync(form);
      const started = data?.data?.analysis;
      let analysisData;
      let marketData = null;

      if (started && started.status && started.status !== 'pending' && started.symbol) {
        // Server answered synchronously (older backend): result is already here.
        analysisData = started;
        marketData = data.data.market || null;
      } else {
        // Background job: poll the analysis until it is completed or failed.
        const finished = await waitForAnalysis(started?._id);
        analysisData = finished;
        if (finished?.symbol && finished.symbol !== 'Unknown') {
          try {
            const snap = await marketApi.snapshot(finished.symbol, finished.timeframe, 150);
            marketData = snap.data?.data?.market || null;
          } catch {
            marketData = null;
          }
        }
      }

      analysisData = {
        ...analysisData,
        customStrategy: customStrategy.trim() || analysisData.customStrategy,
      };
      setResult(analysisData);
      setMarket(marketData);
      await refreshUser();
      toast.success('Analyse IA terminée avec succès !');
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setScanning(false);
    }
  };

  /** Polls GET /analyses/:id (short requests) until the background scan ends. */
  const waitForAnalysis = async (id) => {
    if (!id) throw new Error('Réponse du serveur invalide : identifiant d’analyse manquant.');
    const deadline = Date.now() + 5 * 60 * 1000;
    let delay = 2000;
    while (Date.now() < deadline) {
      await new Promise((r) => setTimeout(r, delay));
      delay = Math.min(delay + 500, 4000);
      let res;
      try {
        res = await analysisApi.get(id);
      } catch (e) {
        // Transient network hiccup while the server is busy: keep polling.
        if (!e.response) continue;
        throw e;
      }
      const a = res.data?.data?.analysis;
      if (a?.status === 'completed') return a;
      if (a?.status === 'failed') {
        throw new Error(
          'L’analyse du graphique a échoué. Veuillez réessayer : aucun scan n’a été décompté.'
        );
      }
    }
    throw new Error(
      'L’analyse prend plus de temps que prévu. Consultez votre historique dans quelques instants.'
    );
  };

  const exportPdf = async () => {
    if (!result?._id) return;
    setExporting(true);
    try {
      const { data } = await analysisApi.exportPdf(result._id);
      downloadBlob(data, `analysis-${result.symbol}.pdf`);
    } catch (err) {
      toast.error(getErrorMessage(err));
    } finally {
      setExporting(false);
    }
  };

  return (
    <div className="mx-auto max-w-5xl space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h1 className="text-2xl font-bold">AI Scanner</h1>
          <p className="mt-1 text-sm text-gray-500">
            Upload a chart screenshot and get a complete institutional-grade analysis.
          </p>
        </div>
        {isFreePlan && (
          <div className="inline-flex items-center gap-2 rounded-xl border border-cyan-500/35 bg-cyan-500/10 px-3.5 py-2 text-xs font-bold text-cyan-300">
            <span>Plan Gratuit :</span>
            <span className="font-mono text-white">
              {Math.min(freeScansUsed, freeScansMax)} / {freeScansMax} scans utilisés
            </span>
            <span className="text-emerald-300">({freeScansRemaining} restants)</span>
          </div>
        )}
      </div>

      {freeScanLimitReached && !result && (
        <UpgradeGate
          featurePath="/dashboard/scanner"
          title="Limite de 10 scans gratuits atteinte"
          reason="Vous avez utilisé vos 10 scans AI Scanner inclus dans le Plan Gratuit. Passez à un plan payant (essai gratuit disponible) pour continuer à scanner sans aucune limite."
        />
      )}

      {!freeScanLimitReached && needsVerification && (
        <EmailVerification
          onVerified={refreshUser}
          description={
            <>
              Vérifiez votre email pour débloquer le scan. Un code à 6 chiffres a été envoyé à votre
              adresse — collez-le ci-dessous puis cliquez sur « Vérifier l'email ».
            </>
          }
        />
      )}

      {!freeScanLimitReached && !needsVerification && !result && (
        <div className="card p-6">
          {!preview ? (
            <div
              onDragOver={(e) => {
                e.preventDefault();
                setDragging(true);
              }}
              onDragLeave={() => setDragging(false)}
              onDrop={onDrop}
              onClick={() => inputRef.current?.click()}
              className={`flex cursor-pointer flex-col items-center justify-center rounded-2xl border-2 border-dashed p-12 text-center transition ${
                dragging
                  ? 'border-brand-500 bg-brand-50 dark:bg-brand-950/30'
                  : 'border-gray-300 hover:border-brand-400 dark:border-gray-700'
              }`}
            >
              <div className="flex h-16 w-16 items-center justify-center rounded-2xl bg-gradient-to-br from-brand-500 to-accent-500 text-white">
                <UploadCloud className="h-8 w-8" />
              </div>
              <p className="mt-4 font-semibold">Drag & drop your chart here</p>
              <p className="mt-1 text-sm text-gray-500">or click to browse · paste from clipboard</p>
              <div className="mt-4 flex flex-wrap justify-center gap-2 text-xs text-gray-400">
                <span className="flex items-center gap-1"><ImageIcon className="h-3.5 w-3.5" /> PNG · JPG · JPEG · WEBP</span>
                <span className="flex items-center gap-1"><Clipboard className="h-3.5 w-3.5" /> Ctrl+V to paste</span>
              </div>
              <input
                ref={inputRef}
                type="file"
                accept={ALLOWED.join(',')}
                className="hidden"
                onChange={(e) => setChosenFile(e.target.files?.[0])}
              />
            </div>
          ) : (
            <div>
              <div className="relative overflow-hidden rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-100 dark:bg-gray-900">
                <img
                  src={preview}
                  alt="Chart preview"
                  className="min-h-[180px] max-h-[420px] w-full object-contain bg-gray-100 dark:bg-gray-900"
                />
                <button
                  onClick={clear}
                  className="absolute right-3 top-3 rounded-lg bg-black/60 p-1.5 text-white hover:bg-black/80"
                  aria-label="Remove image"
                >
                  <X className="h-4 w-4" />
                </button>
              </div>
              {/* Custom Strategy Input Panel */}
              <div className="mt-5 rounded-2xl border border-gray-200 dark:border-gray-800 bg-gray-50/70 dark:bg-gray-900/40 p-4">
                <div className="flex items-center justify-between">
                  <div className="flex items-center gap-2">
                    <span className="flex h-6 w-6 items-center justify-center rounded-full bg-brand-500/20 text-brand-600 dark:text-brand-400 text-xs font-bold">
                      ★
                    </span>
                    <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
                      Stratégie de trading personnalisée (Optionnelle)
                    </h4>
                  </div>
                  <button
                    type="button"
                    onClick={() => setShowStrategyBox(!showStrategyBox)}
                    className="text-xs font-medium text-brand-600 dark:text-brand-400 hover:underline"
                  >
                    {showStrategyBox ? 'Masquer' : customStrategy ? 'Modifier la stratégie' : '+ Définir une stratégie'}
                  </button>
                </div>

                {showStrategyBox && (
                  <div className="mt-3 space-y-3">
                    <p className="text-xs text-gray-500 dark:text-gray-400">
                      Sélectionnez un modèle éprouvé ou indiquez vos règles personnalisées (ex: <em>"Achat uniquement sur FVG 15M après balayage de liquidité, confirmation BOS, R:R minimum 1:3"</em>). L'IA adaptera l'analyse et tracera le graphique en temps réel selon ces règles.
                    </p>

                    <div>
                      <label className="block text-[11px] font-bold uppercase tracking-wider text-gray-400 mb-1">
                        Modèles de Stratégie Prédéfinis
                      </label>
                      <select
                        value={selectedPreset}
                        onChange={(e) => {
                          const val = e.target.value;
                          setSelectedPreset(val);
                          const builtin = BUILTIN_STRATEGIES.find((b) => b.key === val);
                          if (builtin) {
                            setCustomStrategy(builtin.rules);
                          } else {
                            const sys = systemStrategies.find((s) => (s.key || s._id) === val);
                            if (sys) {
                              setCustomStrategy(
                                `${sys.name} : ${sys.rules?.join(' ; ') || 'Règles institutionnelles du système'}`
                              );
                            }
                          }
                        }}
                        className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 px-3 py-2 text-xs font-semibold text-gray-900 dark:text-white focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                      >
                        <option value="">-- Choisir un modèle ou saisir manuellement --</option>
                        <optgroup label="Stratégies Clés Système">
                          {BUILTIN_STRATEGIES.map((s) => (
                            <option key={s.key} value={s.key}>
                              {s.name}
                            </option>
                          ))}
                        </optgroup>
                        {systemStrategies.length > 0 && (
                          <optgroup label="Stratégies Configurées Admin">
                            {systemStrategies.map((s) => (
                              <option key={s.key || s._id} value={s.key || s._id}>
                                {s.name}
                              </option>
                            ))}
                          </optgroup>
                        )}
                      </select>
                    </div>

                    <textarea
                      rows={3}
                      value={customStrategy}
                      onChange={(e) => setCustomStrategy(e.target.value)}
                      placeholder="Exemple : Stratégie SMC / ICT - Entrée après balayage de liquidité (Sweep), mitigation d'Order Block M15, cibler le prochain Equal High..."
                      className="w-full rounded-xl border border-gray-300 dark:border-gray-700 bg-white dark:bg-gray-800 p-3 text-sm text-gray-900 dark:text-white placeholder-gray-400 focus:border-brand-500 focus:outline-none focus:ring-1 focus:ring-brand-500"
                    />
                    <label className="flex items-center gap-2 cursor-pointer text-xs text-gray-600 dark:text-gray-300">
                      <input
                        type="checkbox"
                        checked={saveStrategy}
                        onChange={(e) => setSaveStrategy(e.target.checked)}
                        className="rounded border-gray-300 text-brand-600 focus:ring-brand-500"
                      />
                      <span>Enregistrer cette stratégie dans mon profil pour mes prochains scans</span>
                    </label>
                  </div>
                )}
              </div>

              <div className="mt-5 flex flex-col gap-3 sm:flex-row">
                <Button onClick={scan} loading={scanning} className="flex-1 py-3 text-base">
                  <ScanLine className="h-5 w-5" /> {scanning ? 'Analyse en cours…' : 'Lancer le scan IA'}
                </Button>
                <Button variant="secondary" onClick={() => inputRef.current?.click()} disabled={scanning}>
                  Changer d'image
                </Button>
                <input
                  ref={inputRef}
                  type="file"
                  accept={ALLOWED.join(',')}
                  className="hidden"
                  onChange={(e) => setChosenFile(e.target.files?.[0])}
                />
              </div>
              {scanning && (
                <p className="mt-3 text-center text-sm text-gray-500">
                  The AI is reading market structure, liquidity, and confluences… this can take a few seconds.
                </p>
              )}
            </div>
          )}
        </div>
      )}

      {result && (
        <div className="space-y-4">
          <Button variant="secondary" onClick={clear}>
            ← Scan another chart
          </Button>
          <AnalysisResult analysis={result} market={market} onExportPdf={exportPdf} exporting={exporting} />
        </div>
      )}
    </div>
  );
}
