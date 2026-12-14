// SPDX-License-Identifier: MIT
import type { BoardConfig, GenerateSettings, ImageSettings } from '../types';

export const DEFAULT_PALETTE_ID = 'mard-221';
export const DEFAULT_BOARD_ID = '5mm-29';
export const DEFAULT_TITLE = '我的拼豆图纸';

export const DEFAULT_BOARD_CONFIG: BoardConfig = {
  presetId: DEFAULT_BOARD_ID,
  custom: { cols: 29, rows: 29, pitchMm: 5 },
  mode: 'fit',
  multiCols: 2,
  multiRows: 2,
  margin: 0,
  fitMode: 'contain',
  freeWidth: 29,
  freeHeight: 29,
  lockAspect: false,
};

export const DEFAULT_IMAGE_SETTINGS: ImageSettings = {
  brightness: 0,
  contrast: 0,
  saturation: 0,
  rotation: 0,
  flipH: false,
  flipV: false,
  bgMode: 'off',
  bgColor: '#FFFFFF',
  bgTolerance: 24,
  sampling: 'average',
};

export const DEFAULT_GENERATE_SETTINGS: GenerateSettings = {
  paletteId: DEFAULT_PALETTE_ID,
  maxColors: 24,
  dithering: 'none',
  ditherStrength: 60,
  rareMergePct: 0,
  despeckle: false,
  enabledCodes: null,
};

export const MAX_HISTORY = 40;
