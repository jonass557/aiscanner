import { describe, it, expect } from 'vitest';
import {
  ALL_LAYOUT_PRESETS,
  LAYOUT_GRID_ROWS,
  getLayoutPresetById,
  formatRelativeTime,
} from '../chartLayouts.js';

describe('chartLayouts — My Layout multi-chart presets & helpers', () => {
  it('provides valid grid presets from 1 chart up to 16 charts with exact pane rects', () => {
    expect(LAYOUT_GRID_ROWS.length).toBeGreaterThanOrEqual(9);
    expect(ALL_LAYOUT_PRESETS.length).toBeGreaterThanOrEqual(20);

    for (const preset of ALL_LAYOUT_PRESETS) {
      expect(preset.rects.length).toBe(preset.count);
      expect(preset.cols).toBeGreaterThanOrEqual(1);
      expect(preset.rows).toBeGreaterThanOrEqual(1);
    }

    const twoSideBySide = getLayoutPresetById('2-cols');
    expect(twoSideBySide.count).toBe(2);
    expect(twoSideBySide.cols).toBe(2);
    expect(twoSideBySide.rows).toBe(1);

    const sixteen = getLayoutPresetById('16-4x4');
    expect(sixteen.count).toBe(16);
    expect(sixteen.cols).toBe(4);
    expect(sixteen.rows).toBe(4);
  });

  it('formats relative layout save timestamps cleanly in EN and FR', () => {
    const now = Date.now();
    expect(formatRelativeTime(now - 5000, true)).toBe('Just now');
    expect(formatRelativeTime(now - 7 * 60 * 1000, true)).toBe('7m ago');
    expect(formatRelativeTime(now - 7 * 60 * 1000, false)).toBe('il y a 7 min');
  });
});
