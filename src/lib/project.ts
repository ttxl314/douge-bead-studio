// SPDX-License-Identifier: MIT
/**
 * 工程文件（.douge.json）读写、下载与文件名工具。
 */
import type {
  BoardConfig,
  CustomBoard,
  GenerateSettings,
  ImageSettings,
  Palette,
  Pattern,
  ProjectFile,
  SourceImageData,
} from '../types';
import {
  DEFAULT_BOARD_CONFIG,
  DEFAULT_GENERATE_SETTINGS,
  DEFAULT_IMAGE_SETTINGS,
} from './defaults';

export function slugify(title: string, fallback = 'douge-pattern'): string {
  const cleaned = (title || '')
    .normalize('NFKC')
    .replace(/[\\/:*?"<>|]/g, ' ')
    .replace(/[\u0000-\u001f]/g, '')
    .replace(/\s+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[.\-]+|[.\-]+$/g, '')
    .slice(0, 48);
  return cleaned || fallback;
}

export function timestampForFile(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}${p(date.getMonth() + 1)}${p(date.getDate())}-${p(date.getHours())}${p(date.getMinutes())}`;
}

export function formatLocalDate(date = new Date()): string {
  const p = (n: number) => String(n).padStart(2, '0');
  return `${date.getFullYear()}-${p(date.getMonth() + 1)}-${p(date.getDate())} ${p(date.getHours())}:${p(date.getMinutes())}`;
}

export function downloadBlob(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  // 给下载留出时间再释放
  window.setTimeout(() => URL.revokeObjectURL(url), 30_000);
}

export function downloadText(text: string, filename: string, mime = 'text/plain;charset=utf-8'): void {
  downloadBlob(new Blob([text], { type: mime }), filename);
}

export function serializeProject(project: ProjectFile): string {
  return JSON.stringify(project, null, 2);
}

/* ------------------------------------------------------------------ 校验与兼容 */

function num(v: unknown, fallback: number, min: number, max: number): number {
  const n = Number(v);
  if (!Number.isFinite(n)) return fallback;
  return Math.min(max, Math.max(min, n));
}

function str(v: unknown, fallback: string, maxLen = 120): string {
  if (typeof v !== 'string') return fallback;
  return v.slice(0, maxLen);
}

function bool(v: unknown, fallback: boolean): boolean {
  return typeof v === 'boolean' ? v : fallback;
}

function sanitizeSource(v: unknown): SourceImageData | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const dataUrl = typeof o.dataUrl === 'string' ? o.dataUrl : '';
  if (!dataUrl.startsWith('data:image/')) return null;
  return {
    name: str(o.name, '工程图片', 200),
    width: num(o.width, 1, 1, 20000),
    height: num(o.height, 1, 1, 20000),
    dataUrl,
  };
}

function sanitizeBoard(v: unknown): BoardConfig {
  if (!v || typeof v !== 'object') return { ...DEFAULT_BOARD_CONFIG, custom: { ...DEFAULT_BOARD_CONFIG.custom } };
  const o = v as Record<string, unknown>;
  const c = (o.custom && typeof o.custom === 'object' ? o.custom : {}) as Record<string, unknown>;
  const custom: CustomBoard = {
    cols: num(c.cols, 29, 2, 160),
    rows: num(c.rows, 29, 2, 160),
    pitchMm: num(c.pitchMm, 5, 0.8, 20),
  };
  const mode = o.mode === 'multi' || o.mode === 'free' || o.mode === 'fit' ? o.mode : 'fit';
  const fitMode =
    o.fitMode === 'cover' || o.fitMode === 'stretch' || o.fitMode === 'contain'
      ? o.fitMode
      : 'contain';
  return {
    presetId: str(o.presetId, DEFAULT_BOARD_CONFIG.presetId, 40),
    custom,
    mode,
    multiCols: num(o.multiCols, 2, 1, 8),
    multiRows: num(o.multiRows, 2, 1, 8),
    margin: num(o.margin, 0, 0, 6),
    fitMode,
    freeWidth: num(o.freeWidth, 29, 1, 160),
    freeHeight: num(o.freeHeight, 29, 1, 160),
    lockAspect: bool(o.lockAspect, false),
  };
}

function sanitizeImageSettings(v: unknown): ImageSettings {
  if (!v || typeof v !== 'object') return { ...DEFAULT_IMAGE_SETTINGS };
  const o = v as Record<string, unknown>;
  const rotation = o.rotation === 90 || o.rotation === 180 || o.rotation === 270 ? o.rotation : 0;
  const bgMode =
    o.bgMode === 'auto' || o.bgMode === 'white' || o.bgMode === 'black' || o.bgMode === 'custom'
      ? o.bgMode
      : 'off';
  const sampling =
    o.sampling === 'dominant' || o.sampling === 'nearest' || o.sampling === 'average'
      ? o.sampling
      : 'average';
  return {
    brightness: num(o.brightness, 0, -100, 100),
    contrast: num(o.contrast, 0, -100, 100),
    saturation: num(o.saturation, 0, -100, 100),
    rotation,
    flipH: bool(o.flipH, false),
    flipV: bool(o.flipV, false),
    bgMode,
    bgColor: str(o.bgColor, '#FFFFFF', 9),
    bgTolerance: num(o.bgTolerance, 24, 0, 100),
    sampling,
  };
}

function sanitizeGenerateSettings(v: unknown): GenerateSettings {
  if (!v || typeof v !== 'object') return { ...DEFAULT_GENERATE_SETTINGS };
  const o = v as Record<string, unknown>;
  const dithering =
    o.dithering === 'floyd' || o.dithering === 'bayer' ? o.dithering : 'none';
  const enabledCodes = Array.isArray(o.enabledCodes)
    ? o.enabledCodes.filter((c): c is string => typeof c === 'string').slice(0, 1000)
    : null;
  return {
    paletteId: str(o.paletteId, DEFAULT_GENERATE_SETTINGS.paletteId, 40),
    maxColors: num(o.maxColors, 24, 0, 64),
    dithering,
    ditherStrength: num(o.ditherStrength, 60, 0, 100),
    rareMergePct: num(o.rareMergePct, 0, 0, 5),
    despeckle: bool(o.despeckle, false),
    enabledCodes,
  };
}

function sanitizePattern(v: unknown): Pattern | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  const width = num(o.width, 0, 0, 400);
  const height = num(o.height, 0, 0, 400);
  if (!width || !height || !Array.isArray(o.cells)) return null;
  if (o.cells.length !== width * height) return null;
  const cells = o.cells.map((c) => (typeof c === 'string' && c.length <= 16 ? c : null));
  return {
    width,
    height,
    paletteId: str(o.paletteId, '', 40) || 'custom',
    cells,
  };
}

function sanitizePalette(v: unknown): Palette | null {
  if (!v || typeof v !== 'object') return null;
  const o = v as Record<string, unknown>;
  if (!Array.isArray(o.colors)) return null;
  const colors = o.colors
    .filter((c): c is Record<string, unknown> => !!c && typeof c === 'object')
    .map((c, i) => {
      const code = str(c.code, `C${i + 1}`, 24);
      const hex = /^#[0-9a-fA-F]{6}$/.test(str(c.hex, '', 9)) ? str(c.hex, '#CCCCCC', 9).toUpperCase() : '#CCCCCC';
      const rgb = Array.isArray(c.rgb) && c.rgb.length >= 3 ? c.rgb.slice(0, 3).map((x) => num(x, 128, 0, 255)) : [204, 204, 204];
      return {
        code,
        name: str(c.name, code, 80),
        hex,
        rgb: rgb as [number, number, number],
        group: str(c.group, '自定义', 24),
        ...(c.special ? { special: true } : {}),
        ...(c.transparent ? { transparent: true } : {}),
        ...(c.unidentified ? { unidentified: true } : {}),
      };
    });
  if (colors.length === 0) return null;
  return {
    id: 'custom',
    brand: str(o.brand, '自定义色卡', 60),
    name: str(o.name, `自定义色卡（${colors.length} 色）`, 80),
    shortName: str(o.shortName, '自定义色卡', 40),
    count: colors.length,
    matchableCount: colors.filter((c) => !c.special && !c.transparent && !c.unidentified).length,
    beadSize: str(o.beadSize, '自定义', 30),
    beadSizeNote: str(o.beadSizeNote, '由用户导入', 80),
    description: str(o.description, '工程内嵌的自定义色卡', 300),
    sourceLabel: str(o.sourceLabel, '用户导入', 120),
    sourceUrl: str(o.sourceUrl, '', 400),
    license: str(o.license, '用户自行提供', 120),
    colors,
  };
}

/** 解析工程文件；失败抛出中文 Error */
export function parseProjectFile(text: string): ProjectFile {
  let data: unknown;
  try {
    data = JSON.parse(text);
  } catch {
    throw new Error('工程文件不是有效的 JSON，无法打开。');
  }
  if (!data || typeof data !== 'object') throw new Error('工程文件内容不完整。');
  const o = data as Record<string, unknown>;
  if (o.app !== 'douge') throw new Error('这不是豆格工程文件（缺少 app: "douge"）。');
  if (Number(o.version) !== 1) throw new Error(`不支持的工程版本：${String(o.version)}。`);
  const board = sanitizeBoard(o.board);
  const image = sanitizeImageSettings(o.image);
  const generate = sanitizeGenerateSettings(o.generate);
  const customPalette = sanitizePalette(o.customPalette);
  const pattern = sanitizePattern(o.pattern);
  const source = sanitizeSource(o.source);
  const ownedRaw = o.owned && typeof o.owned === 'object' ? (o.owned as Record<string, unknown>) : {};
  const owned: Record<string, number> = {};
  for (const [k, v] of Object.entries(ownedRaw)) {
    const n = num(v, 0, 0, 1_000_000);
    if (n > 0 && k.length <= 24) owned[k] = Math.round(n);
  }
  if (!source && !pattern) throw new Error('工程里既没有原图也没有图纸，无法恢复。');
  return {
    app: 'douge',
    version: 1,
    savedAt: str(o.savedAt, new Date().toISOString(), 40),
    title: str(o.title, '我的拼豆图纸', 80),
    source,
    board,
    image,
    generate,
    paletteId: str(o.paletteId, generate.paletteId, 40),
    customPalette,
    pattern,
    owned,
  };
}
