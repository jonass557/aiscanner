import { useState, useEffect } from 'react';
import {
  X,
  CandlestickChart,
  AlignLeft,
  SlidersHorizontal,
  Pencil,
  TrendingUp,
  AlarmClock,
  Calendar,
  ChevronDown,
  HelpCircle,
  VolumeX,
  Volume2,
} from 'lucide-react';
import { DEFAULT_TV_SETTINGS } from './tradingViewConstants.js';

const SETTINGS_TABS = [
  { id: 'symbol', label: 'Symbol', icon: CandlestickChart },
  { id: 'statusLine', label: 'Status line', icon: AlignLeft },
  { id: 'scalesAndLines', label: 'Scales and lines', icon: SlidersHorizontal },
  { id: 'canvas', label: 'Canvas', icon: Pencil },
  { id: 'trading', label: 'Trading', icon: TrendingUp },
  { id: 'alerts', label: 'Alerts', icon: AlarmClock },
  { id: 'events', label: 'Events', icon: Calendar },
];

export default function TradingViewSettingsModal({
  isOpen,
  onClose,
  settings,
  onApply,
}) {
  const [activeTab, setActiveTab] = useState('symbol');
  const [draft, setDraft] = useState(() => settings || DEFAULT_TV_SETTINGS);
  const [showTemplateMenu, setShowTemplateMenu] = useState(false);

  useEffect(() => {
    if (isOpen) {
      setDraft(JSON.parse(JSON.stringify(settings || DEFAULT_TV_SETTINGS)));
    }
  }, [isOpen, settings]);

  if (!isOpen) return null;

  const updateSection = (section, key, value) => {
    setDraft((prev) => ({
      ...prev,
      [section]: {
        ...(prev[section] || {}),
        [key]: value,
      },
    }));
  };

  const handleSave = () => {
    onApply(draft);
    onClose();
  };

  const handleApplyDefaults = () => {
    setDraft(JSON.parse(JSON.stringify(DEFAULT_TV_SETTINGS)));
    setShowTemplateMenu(false);
  };

  const renderCheckbox = (checked, onChange, label, extra = null) => (
    <label className="flex items-center justify-between gap-3 py-1.5 cursor-pointer select-none">
      <span className="flex items-center gap-2.5 text-[13px] text-slate-200">
        <input
          type="checkbox"
          checked={Boolean(checked)}
          onChange={(e) => onChange(e.target.checked)}
          className="h-4 w-4 rounded border-slate-600 bg-slate-800 text-white accent-white cursor-pointer"
        />
        <span>{label}</span>
      </span>
      {extra}
    </label>
  );

  const renderColorPair = (upColor, onUpChange, downColor, onDownChange) => (
    <div className="flex items-center gap-2">
      <input
        type="color"
        value={upColor}
        onChange={(e) => onUpChange(e.target.value)}
        className="h-7 w-7 cursor-pointer rounded-md border border-slate-700 bg-transparent p-0.5"
        title="Couleur haussière"
      />
      <input
        type="color"
        value={downColor}
        onChange={(e) => onDownChange(e.target.value)}
        className="h-7 w-7 cursor-pointer rounded-md border border-slate-700 bg-transparent p-0.5"
        title="Couleur baissière"
      />
    </div>
  );

  return (
    <div
      className="fixed inset-0 z-[120] flex items-center justify-center bg-black/70 backdrop-blur-sm p-3 sm:p-4"
      onClick={onClose}
    >
      <div
        className="flex flex-col w-full max-w-[660px] h-[540px] max-h-[90vh] rounded-xl border border-[#243254] bg-[#0f1629] text-slate-100 shadow-2xl overflow-hidden"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Header */}
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-[#1e2b4e]">
          <h2 className="text-base font-bold text-white">Settings</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg p-1 text-slate-400 hover:bg-slate-800 hover:text-white transition"
          >
            <X className="h-5 w-5" />
          </button>
        </div>

        {/* Body: Left Nav + Right Content */}
        <div className="flex flex-1 min-h-0 overflow-hidden">
          {/* Left Tabs */}
          <nav className="w-44 sm:w-48 shrink-0 border-r border-[#1e2b4e] bg-[#0b1120] p-2 space-y-0.5 overflow-y-auto">
            {SETTINGS_TABS.map((tab) => {
              const Icon = tab.icon;
              const active = activeTab === tab.id;
              return (
                <button
                  key={tab.id}
                  type="button"
                  onClick={() => setActiveTab(tab.id)}
                  className={`flex w-full items-center gap-2.5 rounded-lg px-3 py-2 text-[13px] font-medium transition ${
                    active
                      ? 'bg-[#1a2542] text-white font-semibold'
                      : 'text-slate-400 hover:bg-[#141d35] hover:text-slate-200'
                  }`}
                >
                  <Icon className="h-4 w-4 shrink-0" />
                  <span className="truncate">{tab.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right Tab Content */}
          <div className="flex-1 overflow-y-auto p-5 space-y-5 text-[13px]">
            {/* 1. SYMBOL */}
            {activeTab === 'symbol' && (
              <div className="space-y-4">
                <div>
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-2">
                    CANDLES
                  </p>
                  {renderCheckbox(
                    draft.symbol.colorBarsOnPrevClose,
                    (v) => updateSection('symbol', 'colorBarsOnPrevClose', v),
                    'Color bars based on previous close'
                  )}
                  <div className="flex items-center justify-between py-1">
                    {renderCheckbox(
                      draft.symbol.bodyEnabled,
                      (v) => updateSection('symbol', 'bodyEnabled', v),
                      'Body'
                    )}
                    {renderColorPair(
                      draft.symbol.bodyUpColor,
                      (v) => updateSection('symbol', 'bodyUpColor', v),
                      draft.symbol.bodyDownColor,
                      (v) => updateSection('symbol', 'bodyDownColor', v)
                    )}
                  </div>
                  <div className="flex items-center justify-between py-1">
                    {renderCheckbox(
                      draft.symbol.bordersEnabled,
                      (v) => updateSection('symbol', 'bordersEnabled', v),
                      'Borders'
                    )}
                    {renderColorPair(
                      draft.symbol.borderUpColor,
                      (v) => updateSection('symbol', 'borderUpColor', v),
                      draft.symbol.borderDownColor,
                      (v) => updateSection('symbol', 'borderDownColor', v)
                    )}
                  </div>
                  <div className="flex items-center justify-between py-1">
                    {renderCheckbox(
                      draft.symbol.wickEnabled,
                      (v) => updateSection('symbol', 'wickEnabled', v),
                      'Wick'
                    )}
                    {renderColorPair(
                      draft.symbol.wickUpColor,
                      (v) => updateSection('symbol', 'wickUpColor', v),
                      draft.symbol.wickDownColor,
                      (v) => updateSection('symbol', 'wickDownColor', v)
                    )}
                  </div>
                </div>

                <div className="border-t border-[#1e2b4e] pt-4 space-y-3">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    DATA MODIFICATION
                  </p>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Precision</span>
                    <select
                      value={draft.symbol.precision}
                      onChange={(e) => updateSection('symbol', 'precision', e.target.value)}
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="Default">Default</option>
                      <option value="1/10">1/10 (0.1)</option>
                      <option value="1/100">1/100 (0.01)</option>
                      <option value="1/1000">1/1000 (0.001)</option>
                      <option value="1/10000">1/10000 (0.0001)</option>
                      <option value="1/100000">1/100000 (0.00001)</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Timezone</span>
                    <select
                      value={draft.symbol.timezone}
                      onChange={(e) => updateSection('symbol', 'timezone', e.target.value)}
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200 focus:outline-none focus:border-indigo-500"
                    >
                      <option value="(UTC-5) New York">(UTC-5) New York</option>
                      <option value="(UTC+0) London">(UTC+0) London</option>
                      <option value="(UTC+1) Paris">(UTC+1) Paris</option>
                      <option value="(UTC+9) Tokyo">(UTC+9) Tokyo</option>
                      <option value="UTC">UTC</option>
                    </select>
                  </div>
                </div>
              </div>
            )}

            {/* 2. STATUS LINE */}
            {activeTab === 'statusLine' && (
              <div className="space-y-2.5">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400 mb-1">
                  INSTRUMENT
                </p>
                {renderCheckbox(
                  draft.statusLine.logo,
                  (v) => updateSection('statusLine', 'logo', v),
                  'Logo'
                )}
                <div className="flex items-center justify-between gap-4">
                  {renderCheckbox(
                    draft.statusLine.title,
                    (v) => updateSection('statusLine', 'title', v),
                    'Title'
                  )}
                  <select
                    value={draft.statusLine.titleMode}
                    onChange={(e) => updateSection('statusLine', 'titleMode', e.target.value)}
                    className="w-44 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                  >
                    <option value="Name">Name</option>
                    <option value="Ticker">Ticker</option>
                    <option value="Description">Description</option>
                  </select>
                </div>
                {renderCheckbox(
                  draft.statusLine.openMarketStatus,
                  (v) => updateSection('statusLine', 'openMarketStatus', v),
                  'Open market status'
                )}
                {renderCheckbox(
                  draft.statusLine.chartValues,
                  (v) => updateSection('statusLine', 'chartValues', v),
                  'Chart values'
                )}
                {renderCheckbox(
                  draft.statusLine.barChangeValues,
                  (v) => updateSection('statusLine', 'barChangeValues', v),
                  'Bar change values'
                )}
                {renderCheckbox(
                  draft.statusLine.volume,
                  (v) => updateSection('statusLine', 'volume', v),
                  'Volume'
                )}
                {renderCheckbox(
                  draft.statusLine.lastDayChangeValues,
                  (v) => updateSection('statusLine', 'lastDayChangeValues', v),
                  'Last day change values'
                )}
                <div>
                  {renderCheckbox(
                    draft.statusLine.buySellButtons,
                    (v) => updateSection('statusLine', 'buySellButtons', v),
                    'Buy/sell buttons'
                  )}
                  <p className="pl-6 text-[11px] text-slate-400">
                    Displays buy and sell buttons directly on the chart
                  </p>
                </div>
                <div className="flex items-center justify-between gap-4 pt-1">
                  {renderCheckbox(
                    draft.statusLine.backgroundEnabled,
                    (v) => updateSection('statusLine', 'backgroundEnabled', v),
                    'Background'
                  )}
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={draft.statusLine.backgroundOpacity}
                    onChange={(e) =>
                      updateSection('statusLine', 'backgroundOpacity', Number(e.target.value))
                    }
                    className="w-44 accent-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* 3. SCALES AND LINES */}
            {activeTab === 'scalesAndLines' && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    PRICE SCALE
                  </p>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Currency and Unit</span>
                    <select
                      value={draft.scalesAndLines.currencyAndUnit}
                      onChange={(e) =>
                        updateSection('scalesAndLines', 'currencyAndUnit', e.target.value)
                      }
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                    >
                      <option value="Always visible">Always visible</option>
                      <option value="Visible on mouse over">Visible on mouse over</option>
                      <option value="Invisible">Invisible</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Scale modes (A and L)</span>
                    <select
                      value={draft.scalesAndLines.scaleModes}
                      onChange={(e) =>
                        updateSection('scalesAndLines', 'scaleModes', e.target.value)
                      }
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                    >
                      <option value="Visible on mouse over">Visible on mouse over</option>
                      <option value="Always visible">Always visible</option>
                      <option value="Always invisible">Always invisible</option>
                    </select>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    {renderCheckbox(
                      draft.scalesAndLines.lockPriceToBarRatio,
                      (v) => updateSection('scalesAndLines', 'lockPriceToBarRatio', v),
                      'Lock price to bar ratio'
                    )}
                    <input
                      type="text"
                      value={draft.scalesAndLines.priceToBarRatio}
                      disabled={!draft.scalesAndLines.lockPriceToBarRatio}
                      onChange={(e) =>
                        updateSection('scalesAndLines', 'priceToBarRatio', e.target.value)
                      }
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-300 disabled:opacity-50"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Scales placement</span>
                    <select
                      value={draft.scalesAndLines.scalesPlacement}
                      onChange={(e) =>
                        updateSection('scalesAndLines', 'scalesPlacement', e.target.value)
                      }
                      className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                    >
                      <option value="Auto">Auto</option>
                      <option value="Left">Left</option>
                      <option value="Right">Right</option>
                    </select>
                  </div>
                </div>

                <div className="border-t border-[#1e2b4e] pt-4 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    PRICE LABELS &amp; LINES
                  </p>
                  {renderCheckbox(
                    draft.scalesAndLines.noOverlappingLabels,
                    (v) => updateSection('scalesAndLines', 'noOverlappingLabels', v),
                    'No overlapping labels'
                  )}
                  <div className="flex items-center gap-2">
                    {renderCheckbox(
                      draft.scalesAndLines.plusButton,
                      (v) => updateSection('scalesAndLines', 'plusButton', v),
                      'Plus button'
                    )}
                    <HelpCircle className="h-3.5 w-3.5 text-slate-500" />
                  </div>
                  {renderCheckbox(
                    draft.scalesAndLines.countdownToBarClose,
                    (v) => updateSection('scalesAndLines', 'countdownToBarClose', v),
                    'Countdown to bar close'
                  )}
                  <div className="flex items-center justify-between gap-3 pt-1">
                    <span className="text-slate-300">Symbol</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={draft.scalesAndLines.symbolLabelMode}
                        onChange={(e) =>
                          updateSection('scalesAndLines', 'symbolLabelMode', e.target.value)
                        }
                        className="w-40 rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                      >
                        <option value="Name, value, line">Name, value, line</option>
                        <option value="Value, line">Value, line</option>
                        <option value="None">None</option>
                      </select>
                      <input
                        type="color"
                        value={draft.scalesAndLines.symbolLineColor}
                        onChange={(e) =>
                          updateSection('scalesAndLines', 'symbolLineColor', e.target.value)
                        }
                        className="h-8 w-10 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                    </div>
                  </div>
                </div>
              </div>
            )}

            {/* 4. CANVAS */}
            {activeTab === 'canvas' && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    CHART BASIC STYLES
                  </p>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Background</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={draft.canvas.backgroundType}
                        onChange={(e) =>
                          updateSection('canvas', 'backgroundType', e.target.value)
                        }
                        className="w-40 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                      >
                        <option value="Solid">Solid</option>
                        <option value="Gradient">Gradient</option>
                      </select>
                      <input
                        type="color"
                        value={draft.canvas.backgroundColor}
                        onChange={(e) =>
                          updateSection('canvas', 'backgroundColor', e.target.value)
                        }
                        className="h-8 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    {renderCheckbox(
                      draft.canvas.verticalGridLines,
                      (v) => updateSection('canvas', 'verticalGridLines', v),
                      'Vertical grid lines'
                    )}
                    <input
                      type="color"
                      value={draft.canvas.verticalGridColor}
                      onChange={(e) =>
                        updateSection('canvas', 'verticalGridColor', e.target.value)
                      }
                      className="h-7 w-14 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    {renderCheckbox(
                      draft.canvas.horizontalGridLines,
                      (v) => updateSection('canvas', 'horizontalGridLines', v),
                      'Horizontal grid lines'
                    )}
                    <input
                      type="color"
                      value={draft.canvas.horizontalGridColor}
                      onChange={(e) =>
                        updateSection('canvas', 'horizontalGridColor', e.target.value)
                      }
                      className="h-7 w-14 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Crosshair</span>
                    <input
                      type="color"
                      value={draft.canvas.crosshairColor}
                      onChange={(e) =>
                        updateSection('canvas', 'crosshairColor', e.target.value)
                      }
                      className="h-7 w-14 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                    />
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Watermark</span>
                    <div className="flex items-center gap-2">
                      <select
                        value={draft.canvas.watermark}
                        onChange={(e) =>
                          updateSection('canvas', 'watermark', e.target.value)
                        }
                        className="w-40 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200"
                      >
                        <option value="Replay mode">Replay mode</option>
                        <option value="Symbol">Symbol</option>
                        <option value="None">None</option>
                      </select>
                      <input
                        type="color"
                        value={draft.canvas.watermarkColor}
                        onChange={(e) =>
                          updateSection('canvas', 'watermarkColor', e.target.value)
                        }
                        className="h-8 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                    </div>
                  </div>
                </div>

                <div className="border-t border-[#1e2b4e] pt-4 space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    SCALES
                  </p>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Text</span>
                    <div className="flex items-center gap-2">
                      <input
                        type="color"
                        value={draft.canvas.scalesTextColor}
                        onChange={(e) =>
                          updateSection('canvas', 'scalesTextColor', e.target.value)
                        }
                        className="h-8 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                      />
                      <select
                        value={draft.canvas.scalesTextSize}
                        onChange={(e) =>
                          updateSection('canvas', 'scalesTextSize', e.target.value)
                        }
                        className="w-24 rounded-lg border border-slate-700 bg-[#0b1120] px-2.5 py-1.5 text-slate-200"
                      >
                        <option value="10">10</option>
                        <option value="11">11</option>
                        <option value="12">12</option>
                        <option value="14">14</option>
                        <option value="16">16</option>
                      </select>
                    </div>
                  </div>
                  <div className="flex items-center justify-between gap-4">
                    <span className="text-slate-300">Lines</span>
                    <input
                      type="color"
                      value={draft.canvas.scalesLinesColor}
                      onChange={(e) =>
                        updateSection('canvas', 'scalesLinesColor', e.target.value)
                      }
                      className="h-8 w-8 cursor-pointer rounded border border-slate-700 bg-transparent p-0.5"
                    />
                  </div>
                </div>
              </div>
            )}

            {/* 5. TRADING */}
            {activeTab === 'trading' && (
              <div className="space-y-4">
                <div className="space-y-2.5">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    GENERAL
                  </p>
                  <div>
                    {renderCheckbox(
                      draft.trading.buySellButtons,
                      (v) => updateSection('trading', 'buySellButtons', v),
                      'Buy/sell buttons'
                    )}
                    <p className="pl-6 text-[11px] text-slate-400">
                      Displays buy and sell buttons directly on the chart
                    </p>
                  </div>
                  <div>
                    {renderCheckbox(
                      draft.trading.oneClickTrading,
                      (v) => updateSection('trading', 'oneClickTrading', v),
                      'One-click trading'
                    )}
                    <p className="pl-6 text-[11px] text-slate-400">
                      Instantly place, edit, cancel orders, or close positions without confirmation
                    </p>
                  </div>
                  <div className="space-y-2 pt-1">
                    <div className="flex items-center justify-between gap-4">
                      {renderCheckbox(
                        draft.trading.executionSound,
                        (v) => updateSection('trading', 'executionSound', v),
                        'Execution sound'
                      )}
                      <div className="flex items-center gap-2 w-48">
                        {draft.trading.executionSound ? (
                          <Volume2 className="h-4 w-4 text-slate-300 shrink-0" />
                        ) : (
                          <VolumeX className="h-4 w-4 text-slate-500 shrink-0" />
                        )}
                        <input
                          type="range"
                          min="0"
                          max="100"
                          value={draft.trading.executionSoundVolume}
                          onChange={(e) =>
                            updateSection(
                              'trading',
                              'executionSoundVolume',
                              Number(e.target.value)
                            )
                          }
                          className="w-full accent-indigo-500"
                        />
                      </div>
                    </div>
                    <div className="flex justify-end">
                      <select
                        value={draft.trading.executionSoundType}
                        disabled={!draft.trading.executionSound}
                        onChange={(e) =>
                          updateSection('trading', 'executionSoundType', e.target.value)
                        }
                        className="w-48 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200 disabled:opacity-50"
                      >
                        <option value="Alarm Clock">Alarm Clock</option>
                        <option value="Bell">Bell</option>
                        <option value="Chime">Chime</option>
                        <option value="Ping">Ping</option>
                      </select>
                    </div>
                  </div>
                  {renderCheckbox(
                    draft.trading.showOnlyRejectionNotifications,
                    (v) => updateSection('trading', 'showOnlyRejectionNotifications', v),
                    'Show only rejection notifications'
                  )}
                </div>

                <div className="border-t border-[#1e2b4e] pt-4 space-y-2">
                  <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                    APPEARANCE
                  </p>
                  {renderCheckbox(
                    draft.trading.positionsAndOrders,
                    (v) => updateSection('trading', 'positionsAndOrders', v),
                    'Positions and orders'
                  )}
                  <div className="pl-6">
                    {renderCheckbox(
                      draft.trading.reversePositionButton,
                      (v) => updateSection('trading', 'reversePositionButton', v),
                      'Reverse position button'
                    )}
                    <p className="pl-6 text-[11px] text-slate-400">
                      Adds the reverse button next to the open position on the chart
                    </p>
                  </div>
                </div>
              </div>
            )}

            {/* 6. ALERTS */}
            {activeTab === 'alerts' && (
              <div className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  ALERTS DISPLAY &amp; SOUND
                </p>
                {renderCheckbox(
                  draft.alerts.alertLines,
                  (v) => updateSection('alerts', 'alertLines', v),
                  'Alert lines on chart'
                )}
                {renderCheckbox(
                  draft.alerts.onlyActiveAlerts,
                  (v) => updateSection('alerts', 'onlyActiveAlerts', v),
                  'Only active alerts'
                )}
                {renderCheckbox(
                  draft.alerts.popupNotifications,
                  (v) => updateSection('alerts', 'popupNotifications', v),
                  'Popup & toast notifications'
                )}
                <div className="flex items-center justify-between gap-4 pt-1">
                  <span className="text-slate-300">Alert volume</span>
                  <input
                    type="range"
                    min="0"
                    max="100"
                    value={draft.alerts.alertVolume}
                    onChange={(e) =>
                      updateSection('alerts', 'alertVolume', Number(e.target.value))
                    }
                    className="w-48 accent-indigo-500"
                  />
                </div>
              </div>
            )}

            {/* 7. EVENTS */}
            {activeTab === 'events' && (
              <div className="space-y-3">
                <p className="text-[10px] font-bold uppercase tracking-wider text-slate-400">
                  EVENTS
                </p>
                <div className="flex items-center justify-between gap-4">
                  {renderCheckbox(
                    draft.events.ideas,
                    (v) => updateSection('events', 'ideas', v),
                    'Ideas'
                  )}
                  <select
                    value={draft.events.ideasFilter}
                    disabled={!draft.events.ideas}
                    onChange={(e) => updateSection('events', 'ideasFilter', e.target.value)}
                    className="w-40 rounded-lg border border-slate-700 bg-[#0b1120] px-3 py-1.5 text-slate-200 disabled:opacity-50"
                  >
                    <option value="All ideas">All ideas</option>
                    <option value="My ideas">My ideas</option>
                    <option value="Following">Following</option>
                  </select>
                </div>

                {renderCheckbox(
                  draft.events.economicEvents,
                  (v) => updateSection('events', 'economicEvents', v),
                  'Economic events'
                )}
                <div className="pl-6 space-y-1.5">
                  {renderCheckbox(
                    draft.events.onlyFutureEvents,
                    (v) => updateSection('events', 'onlyFutureEvents', v),
                    'Only future events'
                  )}
                  {renderCheckbox(
                    draft.events.eventsBreaks,
                    (v) => updateSection('events', 'eventsBreaks', v),
                    'Events breaks'
                  )}
                </div>

                {renderCheckbox(
                  draft.events.latestNews,
                  (v) => updateSection('events', 'latestNews', v),
                  'Latest news'
                )}
                {renderCheckbox(
                  draft.events.newsNotification,
                  (v) => updateSection('events', 'newsNotification', v),
                  'News notification'
                )}
              </div>
            )}
          </div>
        </div>

        {/* Footer */}
        <div className="flex items-center justify-between px-5 py-3.5 border-t border-[#1e2b4e] bg-[#0b1120]">
          <div className="relative">
            <button
              type="button"
              onClick={() => setShowTemplateMenu((s) => !s)}
              className="flex items-center gap-2 rounded-lg border border-slate-700 bg-[#141d35] px-3 py-1.5 text-xs font-semibold text-slate-200 hover:bg-[#1c2847] transition"
            >
              <span>Template</span>
              <ChevronDown className="h-3.5 w-3.5" />
            </button>
            {showTemplateMenu && (
              <div className="absolute bottom-full left-0 mb-1.5 w-44 rounded-lg border border-slate-700 bg-[#141d35] py-1 shadow-xl z-20">
                <button
                  type="button"
                  onClick={handleApplyDefaults}
                  className="w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-indigo-600/30"
                >
                  Apply defaults
                </button>
                <button
                  type="button"
                  onClick={() => {
                    localStorage.setItem('tv_settings_template', JSON.stringify(draft));
                    setShowTemplateMenu(false);
                  }}
                  className="w-full px-3 py-1.5 text-left text-xs text-slate-200 hover:bg-indigo-600/30"
                >
                  Save as default...
                </button>
              </div>
            )}
          </div>

          <div className="flex items-center gap-2.5">
            <button
              type="button"
              onClick={onClose}
              className="rounded-lg border border-slate-700 bg-transparent px-4 py-1.5 text-xs font-semibold text-slate-300 hover:bg-slate-800 hover:text-white transition"
            >
              Cancel
            </button>
            <button
              type="button"
              onClick={handleSave}
              className="rounded-lg bg-white px-5 py-1.5 text-xs font-bold text-slate-900 hover:bg-slate-200 transition"
            >
              Ok
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
