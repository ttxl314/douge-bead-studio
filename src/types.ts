// SPDX-License-Identifier: MIT
/**
 * 豆格 · 拼豆图纸转换器 — 共享类型
 *
 * 约定：
 * - pattern.cells 为行优先的一维数组，元素是调色板色号（code）；null 表示空白格（不摆豆）。
 * - 所有长度单位为毫米（mm）或格（cell），字段名带 Mm / Width 等后缀区分。
 * - 本文件由 Lead 维护；数据、导出模块只读引用。
 */

export type RGB = [number, number, number];
export type Lab = [number, number, number];

/* ------------------------------------------------------------------ 色卡 */

export interface PaletteColor {
  /** 品牌色号，如 "A5" / "P01" / "C12" */
  code: string;
  /** 颜色名称；国内品牌通常与 code 相同 */
  name: string;
  /** 屏幕参考 HEX，大写 #RRGGBB */
  hex: string;
  rgb: RGB;
  /** 色系分组（A/B/C 或 C/CG/CP 等） */
  group: string;
  /** 特殊材质（珠光/夜光/温变/亮片等），默认不参与自动配色 */
  special?: boolean;
  /** 透明色，默认不参与自动配色 */
  transparent?: boolean;
  /** 来源中无法确认的真实色号（不参与配色） */
  unidentified?: boolean;
  /** 来源中标记的原始色号（如 "-"） */
  originalCode?: string;
  /** Perler 等品牌的零售 SKU */
  sku?: string;
}

export interface Palette {
  id: string;
  brand: string;
  /** 完整名称，如 "MARD 221 色（国内主流）" */
  name: string;
  shortName: string;
  count: number;
  /** 可参与自动配色的颜色数（排除 special / transparent / unidentified） */
  matchableCount: number;
  /** 常见豆径说明，如 "2.6mm" / "5mm" / "2.6mm / 5mm" */
  beadSize: string;
  beadSizeNote: string;
  tier?: string;
  description: string;
  sourceLabel: string;
  sourceUrl: string;
  license: string;
  colors: PaletteColor[];
}

/* ------------------------------------------------------------------ 拼豆板 */

export type BoardCategory = '5mm' | '2.6mm' | '10mm';

export interface BoardPreset {
  id: string;
  /** 例："5mm 标准方板 29×29" */
  name: string;
  /** 例："5mm 标准板" */
  shortName: string;
  category: BoardCategory;
  /** 钉距 / 豆距（mm） */
  pitchMm: number;
  /** 豆子直径（mm） */
  beadDiameterMm: number;
  cols: number;
  rows: number;
  /** 是否作为常用板型突出展示 */
  popular?: boolean;
  description: string;
  sourceUrl?: string;
}

export interface CustomBoard {
  cols: number;
  rows: number;
  pitchMm: number;
}

/** 单板适配 / 多板拼接 / 自由尺寸 */
export type LayoutMode = 'fit' | 'multi' | 'free';

/** 图片在目标区域里的构图方式 */
export type FitMode = 'contain' | 'cover' | 'stretch';

export interface BoardConfig {
  /** BoardPreset.id，或 "custom" */
  presetId: string;
  custom: CustomBoard;
  mode: LayoutMode;
  /** 多板模式：横向拼接几块板 */
  multiCols: number;
  multiRows: number;
  /** 单板适配时四周留出的空格数（0-3），方便熨烫 */
  margin: number;
  fitMode: FitMode;
  /** 自由尺寸：目标格数 */
  freeWidth: number;
  freeHeight: number;
  /** 自由尺寸下是否锁定图片比例 */
  lockAspect: boolean;
}

/* ------------------------------------------------------------------ 图片与生成 */

export type SamplingMode = 'average' | 'dominant' | 'nearest';
export type DitherMode = 'none' | 'floyd' | 'bayer';
export type BgMode = 'off' | 'auto' | 'white' | 'black' | 'custom';

export interface ImageSettings {
  /** -100 ~ 100 */
  brightness: number;
  contrast: number;
  saturation: number;
  /** 顺时针旋转角度 */
  rotation: 0 | 90 | 180 | 270;
  flipH: boolean;
  flipV: boolean;
  bgMode: BgMode;
  /** bgMode = custom 时的目标背景色，HEX */
  bgColor: string;
  /** 背景容差 0-100（越大去除范围越宽） */
  bgTolerance: number;
  sampling: SamplingMode;
}

export interface GenerateSettings {
  paletteId: string;
  /** 用色上限；0 表示不限制 */
  maxColors: number;
  dithering: DitherMode;
  /** 抖动强度 0-100 */
  ditherStrength: number;
  /** 将占比低于该百分比的零散色并入最近色；0 表示关闭。范围 0-5 */
  rareMergePct: number;
  /** 清理孤立的单颗豆（四邻均不同色） */
  despeckle: boolean;
  /**
   * 只允许使用的色号列表；null 表示使用色卡默认的可配色集合
   * （即排除 special / transparent / unidentified 后）。
   */
  enabledCodes: string[] | null;
}

export interface SourceImageData {
  name: string;
  /** 原始图片像素尺寸（旋转前） */
  width: number;
  height: number;
  /** 用于工程保存和封面缩略图的 data URL */
  dataUrl: string;
}

/* ------------------------------------------------------------------ 图纸 */

export interface Pattern {
  width: number;
  height: number;
  paletteId: string;
  cells: (string | null)[];
}

export interface UsedColor {
  color: PaletteColor;
  count: number;
  /** 0-1 */
  share: number;
}

export interface PatternStats {
  totalBeads: number;
  emptyCells: number;
  colorCount: number;
  /** 按用量从多到少排序 */
  usedColors: UsedColor[];
}

/** 拼豆板落位与成品尺寸 */
export interface BoardPlacement {
  board: BoardPreset;
  mode: LayoutMode;
  patternWidth: number;
  patternHeight: number;
  /** 对齐拼豆板后的完整工作区（含板内偏移/板外空白），用于打印与硬件输出 */
  workspaceWidth: number;
  workspaceHeight: number;
  /** 图案在工作区内的偏移（格） */
  offsetX: number;
  offsetY: number;
  boardsAcross: number;
  boardsDown: number;
  boardCount: number;
  /** 图案实际占用的物理尺寸 */
  patternWidthMm: number;
  patternHeightMm: number;
  /** 单块拼豆板的钉位区域物理尺寸 */
  boardWidthMm: number;
  boardHeightMm: number;
  /** 工作区物理尺寸 */
  workspaceWidthMm: number;
  workspaceHeightMm: number;
  /** 单板适配时的有效区域（扣除留边） */
  usableWidth: number;
  usableHeight: number;
  margin: number;
}

/** 工作区内的一个分页切片（供 PDF / 硬件输出使用） */
export interface WorkspaceTile {
  /** 切片在工作区坐标中的起点（格） */
  x: number;
  y: number;
  width: number;
  height: number;
  /** 板序号（从 0 开始） */
  boardCol: number;
  boardRow: number;
  /** 人类可读的页码标签，如 "A1" */
  label: string;
  /** 该切片内实际包含的图案范围 */
  patternX: number;
  patternY: number;
  patternWidth: number;
  patternHeight: number;
}

/* ------------------------------------------------------------------ 工程与导出 */

export interface ProjectFile {
  app: 'douge';
  version: 1;
  savedAt: string;
  title: string;
  source: SourceImageData | null;
  board: BoardConfig;
  image: ImageSettings;
  generate: GenerateSettings;
  paletteId: string;
  customPalette: Palette | null;
  pattern: Pattern | null;
  /** 备料：色号 -> 已有颗数 */
  owned: Record<string, number>;
}

export interface ExportContext {
  title: string;
  pattern: Pattern;
  palette: Palette;
  placement: BoardPlacement;
  owned?: Record<string, number>;
  sourceDataUrl?: string | null;
  sourceName?: string;
  generatedAt?: string;
}

/* ------------------------------------------------------------------ 界面交互 */

export type PreviewMode = 'pattern' | 'blocks' | 'beads';
export type Tool = 'browse' | 'brush' | 'eraser' | 'fill' | 'eyedropper';

export interface HoverCellInfo {
  row: number;
  col: number;
  code: string | null;
  color: PaletteColor | null;
}

export interface SamplePreset {
  id: string;
  name: string;
  caption: string;
  src: string;
  recommended: {
    boardId: string;
    paletteId: string;
    maxColors: number;
    dithering?: DitherMode;
    bgMode?: BgMode;
    bgTolerance?: number;
    sampling?: SamplingMode;
    fitMode?: FitMode;
  };
}
