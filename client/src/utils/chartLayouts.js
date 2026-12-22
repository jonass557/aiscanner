/**
 * Multi-Chart Layout Grid Presets ("My Layout"), Sync Settings & Persistent Favorite Pairs.
 */

export const FAVORITE_PAIRS_STORAGE_KEY = 'aiscanner_favorite_pairs_v1';
export const SAVED_LAYOUTS_STORAGE_KEY = 'aiscanner_saved_layouts_v1';
export const ACTIVE_LAYOUT_STORAGE_KEY = 'aiscanner_active_layout_v1';

export const DEFAULT_FAVORITE_PAIRS = [
  'XAUUSD',
  'EURUSD',
  'GBPUSD',
  'BTCUSD',
  'NAS100',
  'US30',
  'USDJPY',
  'GBPJPY',
  'Volatility 75 Index',
];

export const DEFAULT_SECONDARY_SYMBOLS = [
  'EURUSD',
  'GBPJPY',
  'XAUUSD',
  'GBPUSD',
  'USDJPY',
  'BTCUSD',
  'NAS100',
  'US30',
  'AUDUSD',
  'USDCAD',
  'ETHUSD',
  'Volatility 75 Index',
  'EURJPY',
  'NZDUSD',
  'XAGUSD',
  'SPX500',
];

/**
 * Each preset defines:
 * - id: unique preset id
 * - count: number of chart panes
 * - label: human-readable description
 * - cols / rows: CSS grid track counts
 * - rects: array of [x, y, w, h] in 0..100 coordinates for crisp SVG thumbnail + CSS grid placement
 * - spans: optional per-pane CSS gridPlacement `{ gridColumn, gridRow }`
 */
export const LAYOUT_GRID_ROWS = [
  {
    count: 1,
    presets: [
      {
        id: '1x1',
        count: 1,
        label: 'Single chart',
        cols: 1,
        rows: 1,
        rects: [[0, 0, 100, 100]],
      },
    ],
  },
  {
    count: 2,
    presets: [
      {
        id: '2-cols',
        count: 2,
        label: '2 charts (side by side)',
        cols: 2,
        rows: 1,
        rects: [
          [0, 0, 50, 100],
          [50, 0, 50, 100],
        ],
      },
      {
        id: '2-rows',
        count: 2,
        label: '2 charts (stacked)',
        cols: 1,
        rows: 2,
        rects: [
          [0, 0, 100, 50],
          [0, 50, 100, 50],
        ],
      },
    ],
  },
  {
    count: 3,
    presets: [
      {
        id: '3-cols',
        count: 3,
        label: '3 columns',
        cols: 3,
        rows: 1,
        rects: [
          [0, 0, 33.3, 100],
          [33.3, 0, 33.4, 100],
          [66.7, 0, 33.3, 100],
        ],
      },
      {
        id: '3-rows',
        count: 3,
        label: '3 rows',
        cols: 1,
        rows: 3,
        rects: [
          [0, 0, 100, 33.3],
          [0, 33.3, 100, 33.4],
          [0, 66.7, 100, 33.3],
        ],
      },
      {
        id: '3-left1-right2',
        count: 3,
        label: '1 left + 2 right',
        cols: 2,
        rows: 2,
        rects: [
          [0, 0, 50, 100],
          [50, 0, 50, 50],
          [50, 50, 50, 50],
        ],
        spans: [{ gridRow: '1 / span 2', gridColumn: '1' }, { gridRow: '1', gridColumn: '2' }, { gridRow: '2', gridColumn: '2' }],
      },
      {
        id: '3-left2-right1',
        count: 3,
        label: '2 left + 1 right',
        cols: 2,
        rows: 2,
        rects: [
          [0, 0, 50, 50],
          [0, 50, 50, 50],
          [50, 0, 50, 100],
        ],
        spans: [{ gridRow: '1', gridColumn: '1' }, { gridRow: '2', gridColumn: '1' }, { gridRow: '1 / span 2', gridColumn: '2' }],
      },
      {
        id: '3-top1-bot2',
        count: 3,
        label: '1 top + 2 bottom',
        cols: 2,
        rows: 2,
        rects: [
          [0, 0, 100, 50],
          [0, 50, 50, 50],
          [50, 50, 50, 50],
        ],
        spans: [{ gridColumn: '1 / span 2', gridRow: '1' }, { gridColumn: '1', gridRow: '2' }, { gridColumn: '2', gridRow: '2' }],
      },
      {
        id: '3-top2-bot1',
        count: 3,
        label: '2 top + 1 bottom',
        cols: 2,
        rows: 2,
        rects: [
          [0, 0, 50, 50],
          [50, 0, 50, 50],
          [0, 50, 100, 50],
        ],
        spans: [{ gridColumn: '1', gridRow: '1' }, { gridColumn: '2', gridRow: '1' }, { gridColumn: '1 / span 2', gridRow: '2' }],
      },
    ],
  },
  {
    count: 4,
    presets: [
      {
        id: '4-grid',
        count: 4,
        label: '4 charts (2×2)',
        cols: 2,
        rows: 2,
        rects: [
          [0, 0, 50, 50],
          [50, 0, 50, 50],
          [0, 50, 50, 50],
          [50, 50, 50, 50],
        ],
      },
      {
        id: '4-rows',
        count: 4,
        label: '4 rows',
        cols: 1,
        rows: 4,
        rects: [
          [0, 0, 100, 25],
          [0, 25, 100, 25],
          [0, 50, 100, 25],
          [0, 75, 100, 25],
        ],
      },
      {
        id: '4-cols',
        count: 4,
        label: '4 columns',
        cols: 4,
        rows: 1,
        rects: [
          [0, 0, 25, 100],
          [25, 0, 25, 100],
          [50, 0, 25, 100],
          [75, 0, 25, 100],
        ],
      },
      {
        id: '4-left1-right3',
        count: 4,
        label: '1 left + 3 right',
        cols: 2,
        rows: 3,
        rects: [
          [0, 0, 50, 100],
          [50, 0, 50, 33.3],
          [50, 33.3, 50, 33.4],
          [50, 66.7, 50, 33.3],
        ],
        spans: [
          { gridColumn: '1', gridRow: '1 / span 3' },
          { gridColumn: '2', gridRow: '1' },
          { gridColumn: '2', gridRow: '2' },
          { gridColumn: '2', gridRow: '3' },
        ],
      },
      {
        id: '4-top1-bot3',
        count: 4,
        label: '1 top + 3 bottom',
        cols: 3,
        rows: 2,
        rects: [
          [0, 0, 100, 50],
          [0, 50, 33.3, 50],
          [33.3, 50, 33.4, 50],
          [66.7, 50, 33.3, 50],
        ],
        spans: [
          { gridColumn: '1 / span 3', gridRow: '1' },
          { gridColumn: '1', gridRow: '2' },
          { gridColumn: '2', gridRow: '2' },
          { gridColumn: '3', gridRow: '2' },
        ],
      },
    ],
  },
  {
    count: 5,
    presets: [
      {
        id: '5-top2-bot3',
        count: 5,
        label: '5 charts (2+3)',
        cols: 6,
        rows: 2,
        rects: [
          [0, 0, 50, 50],
          [50, 0, 50, 50],
          [0, 50, 33.3, 50],
          [33.3, 50, 33.4, 50],
          [66.7, 50, 33.3, 50],
        ],
        spans: [
          { gridColumn: '1 / span 3', gridRow: '1' },
          { gridColumn: '4 / span 3', gridRow: '1' },
          { gridColumn: '1 / span 2', gridRow: '2' },
          { gridColumn: '3 / span 2', gridRow: '2' },
          { gridColumn: '5 / span 2', gridRow: '2' },
        ],
      },
      {
        id: '5-cols',
        count: 5,
        label: '5 columns',
        cols: 5,
        rows: 1,
        rects: [
          [0, 0, 20, 100],
          [20, 0, 20, 100],
          [40, 0, 20, 100],
          [60, 0, 20, 100],
          [80, 0, 20, 100],
        ],
      },
      {
        id: '5-rows',
        count: 5,
        label: '5 rows',
        cols: 1,
        rows: 5,
        rects: [
          [0, 0, 100, 20],
          [0, 20, 100, 20],
          [0, 40, 100, 20],
          [0, 60, 100, 20],
          [0, 80, 100, 20],
        ],
      },
    ],
  },
  {
    count: 6,
    presets: [
      {
        id: '6-2x3',
        count: 6,
        label: '6 charts (3×2)',
        cols: 3,
        rows: 2,
        rects: [
          [0, 0, 33.3, 50],
          [33.3, 0, 33.4, 50],
          [66.7, 0, 33.3, 50],
          [0, 50, 33.3, 50],
          [33.3, 50, 33.4, 50],
          [66.7, 50, 33.3, 50],
        ],
      },
      {
        id: '6-3x2',
        count: 6,
        label: '6 charts (2×3)',
        cols: 2,
        rows: 3,
        rects: [
          [0, 0, 50, 33.3],
          [50, 0, 50, 33.3],
          [0, 33.3, 50, 33.4],
          [50, 33.3, 50, 33.4],
          [0, 66.7, 50, 33.3],
          [50, 66.7, 50, 33.3],
        ],
      },
    ],
  },
  {
    count: 8,
    presets: [
      {
        id: '8-4x2',
        count: 8,
        label: '8 charts (4×2)',
        cols: 4,
        rows: 2,
        rects: Array.from({ length: 8 }, (_, i) => [(i % 4) * 25, Math.floor(i / 4) * 50, 25, 50]),
      },
      {
        id: '8-2x4',
        count: 8,
        label: '8 charts (2×4)',
        cols: 2,
        rows: 4,
        rects: Array.from({ length: 8 }, (_, i) => [(i % 2) * 50, Math.floor(i / 2) * 25, 50, 25]),
      },
    ],
  },
  {
    count: 9,
    presets: [
      {
        id: '9-3x3',
        count: 9,
        label: '9 charts (3×3)',
        cols: 3,
        rows: 3,
        rects: Array.from({ length: 9 }, (_, i) => [(i % 3) * 33.3, Math.floor(i / 3) * 33.3, 33.3, 33.3]),
      },
    ],
  },
  {
    count: 12,
    presets: [
      {
        id: '12-4x3',
        count: 12,
        label: '12 charts (4×3)',
        cols: 4,
        rows: 3,
        rects: Array.from({ length: 12 }, (_, i) => [(i % 4) * 25, Math.floor(i / 4) * 33.3, 25, 33.3]),
      },
    ],
  },
  {
    count: 16,
    presets: [
      {
        id: '16-4x4',
        count: 16,
        label: '16 charts (4×4)',
        cols: 4,
        rows: 4,
        rects: Array.from({ length: 16 }, (_, i) => [(i % 4) * 25, Math.floor(i / 4) * 25, 25, 25]),
      },
    ],
  },
];

export const ALL_LAYOUT_PRESETS = LAYOUT_GRID_ROWS.flatMap((r) => r.presets);

export const getLayoutPresetById = (id) =>
  ALL_LAYOUT_PRESETS.find((p) => p.id === id) || ALL_LAYOUT_PRESETS[0];

export const loadFavoritePairs = () => {
  try {
    const raw = localStorage.getItem(FAVORITE_PAIRS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed)) return parsed;
    }
  } catch {}
  return DEFAULT_FAVORITE_PAIRS;
};

export const saveFavoritePairs = (pairs) => {
  try {
    localStorage.setItem(FAVORITE_PAIRS_STORAGE_KEY, JSON.stringify(pairs));
  } catch {}
};

export const loadSavedLayouts = () => {
  try {
    const raw = localStorage.getItem(SAVED_LAYOUTS_STORAGE_KEY);
    if (raw) {
      const parsed = JSON.parse(raw);
      if (Array.isArray(parsed) && parsed.length > 0) return parsed;
    }
  } catch {}
  return [];
};

export const saveSavedLayouts = (layouts) => {
  try {
    localStorage.setItem(SAVED_LAYOUTS_STORAGE_KEY, JSON.stringify(layouts));
  } catch {}
};

export const formatRelativeTime = (ts, isEn = false) => {
  if (!ts) return isEn ? 'Just now' : 'À l’instant';
  const diffSec = Math.max(0, Math.floor((Date.now() - Number(ts)) / 1000));
  if (diffSec < 60) return isEn ? 'Just now' : 'À l’instant';
  const mins = Math.floor(diffSec / 60);
  if (mins < 60) return isEn ? `${mins}m ago` : `il y a ${mins} min`;
  const hrs = Math.floor(mins / 60);
  if (hrs < 24) return isEn ? `${hrs}h ago` : `il y a ${hrs}h`;
  const days = Math.floor(hrs / 24);
  return isEn ? `${days}d ago` : `il y a ${days}j`;
};
