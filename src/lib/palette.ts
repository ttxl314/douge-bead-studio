// SPDX-License-Identifier: MIT
/**
 * 色卡选择、自定义色卡导入与最近色匹配。
 */
import type { BoardPreset, Lab, Palette, PaletteColor, RGB } from '../types';
import { ciede2000, hexToRgb, labDistanceSq, rgbToLab } from './color';

export interface ActiveColor {
  color: PaletteColor;
  lab: Lab;
  rgb: RGB;
}

/** 色卡默认参与自动配色的色号：排除透明、特殊材质、未识别色 */
export function getDefaultEnabledCodes(palette: Palette): string[] {
  return palette.colors
    .filter((c) => !c.special && !c.transparent && !c.unidentified)
    .map((c) => c.code);
}

export function getActiveColors(palette: Palette, enabledCodes: string[] | null): ActiveColor[] {
  const all = palette.colors;
  let picked: PaletteColor[];
  if (enabledCodes === null) {
    picked = all.filter((c) => !c.special && !c.transparent && !c.unidentified);
  } else {
    const set = new Set(enabledCodes);
    picked = all.filter((c) => set.has(c.code) && !c.unidentified);
  }
  return picked.map((color) => ({
    color,
    rgb: color.rgb,
    lab: rgbToLab(color.rgb),
  }));
}

export function activeFromColors(colors: PaletteColor[]): ActiveColor[] {
  return colors.map((color) => ({ color, rgb: color.rgb, lab: rgbToLab(color.rgb) }));
}

/**
 * 在可用色中找感知最近色（CIEDE2000）。
 * 大色卡先用 Lab 欧氏距离粗筛 topK，再对候选算 CIEDE2000，保证速度与观感。
 */
export function nearestActiveColor(
  target: Lab,
  active: ActiveColor[],
  topK = 10,
): ActiveColor {
  const n = active.length;
  if (n === 0) throw new Error('没有可用的色号，请在色卡设置中至少启用一个颜色。');
  if (n <= 16) {
    let best = active[0];
    let bestD = ciede2000(target, best.lab);
    for (let i = 1; i < n; i++) {
      const d = ciede2000(target, active[i].lab);
      if (d < bestD - 1e-9) {
        bestD = d;
        best = active[i];
      }
    }
    return best;
  }

  // 粗筛：维护一个按 Lab 距离升序的小候选数组
  const candI: number[] = [];
  const candD: number[] = [];
  const k = Math.min(topK, n);
  for (let i = 0; i < n; i++) {
    const d = labDistanceSq(target, active[i].lab);
    if (candI.length < k) {
      let pos = candD.length;
      while (pos > 0 && candD[pos - 1] > d) pos--;
      candD.splice(pos, 0, d);
      candI.splice(pos, 0, i);
    } else if (d < candD[k - 1]) {
      let pos = k - 1;
      while (pos > 0 && candD[pos - 1] > d) {
        candD[pos] = candD[pos - 1];
        candI[pos] = candI[pos - 1];
        pos--;
      }
      candD[pos] = d;
      candI[pos] = i;
    }
  }
  let best = active[candI[0]];
  let bestD = ciede2000(target, best.lab);
  for (let j = 1; j < candI.length; j++) {
    const a = active[candI[j]];
    const d = ciede2000(target, a.lab);
    if (d < bestD - 1e-9) {
      bestD = d;
      best = a;
    }
  }
  return best;
}

/** 按豆径给出一条推荐板型，用于色卡旁的“配套板”提示 */
export function recommendedBoardForPalette(
  palette: Palette,
  boards: BoardPreset[],
): BoardPreset | null {
  const note = `${palette.beadSize} ${palette.beadSizeNote}`;
  if (note.includes('5mm') && !note.includes('2.6mm')) {
    return boards.find((b) => b.id === '5mm-29') ?? null;
  }
  if (note.includes('2.6mm') && !note.includes('5mm')) {
    return boards.find((b) => b.id === '2.6-52') ?? null;
  }
  return null;
}

/* ------------------------------------------------------------------ 自定义色卡 */

function splitCsvLine(line: string): string[] {
  const out: string[] = [];
  let cur = '';
  let inQuote = false;
  for (let i = 0; i < line.length; i++) {
    const ch = line[i];
    if (inQuote) {
      if (ch === '"') {
        if (line[i + 1] === '"') {
          cur += '"';
          i++;
        } else {
          inQuote = false;
        }
      } else {
        cur += ch;
      }
    } else if (ch === '"') {
      inQuote = true;
    } else if (ch === ',' || ch === '\t' || ch === ';') {
      out.push(cur.trim());
      cur = '';
    } else {
      cur += ch;
    }
  }
  out.push(cur.trim());
  return out;
}

function makeColor(
  codeRaw: string,
  nameRaw: string | undefined,
  hexRaw: string | undefined,
  index: number,
): PaletteColor | null {
  let hex = (hexRaw ?? '').trim();
  let code = (codeRaw ?? '').trim();
  let name = (nameRaw ?? '').trim();
  if (!hex || !/^#?[0-9a-fA-F]{3}([0-9a-fA-F]{3})?$/.test(hex)) return null;
  if (hex.length === 3) hex = `#${hex[1]}${hex[1]}${hex[2]}${hex[2]}${hex[3]}${hex[3]}`;
  if (!hex.startsWith('#')) hex = `#${hex}`;
  hex = hex.toUpperCase();
  if (!code) code = `C${index + 1}`;
  if (!name) name = code;
  const rgb = hexToRgb(hex);
  const groupMatch = code.match(/^[A-Za-z]+/);
  return {
    code,
    name,
    hex,
    rgb,
    group: groupMatch ? groupMatch[0].toUpperCase() : '自定义',
  };
}

function finalizeCustomPalette(
  colors: PaletteColor[],
  filename: string,
  brand = '自定义色卡',
): Palette {
  const seen = new Set<string>();
  const out: PaletteColor[] = [];
  for (const c of colors) {
    let code = c.code;
    let n = 2;
    while (seen.has(code)) code = `${c.code}_${n++}`;
    seen.add(code);
    out.push({ ...c, code });
  }
  if (out.length === 0) {
    throw new Error('没有读到有效颜色。请使用 CSV（色号,名称,HEX）或 JSON（[{code,name,hex}]）格式。');
  }
  if (out.length > 1000) {
    throw new Error('自定义色卡最多支持 1000 个颜色。');
  }
  return {
    id: 'custom',
    brand,
    name: `${brand}（${out.length} 色）`,
    shortName: brand,
    count: out.length,
    matchableCount: out.length,
    beadSize: '自定义',
    beadSizeNote: '由用户导入',
    description: `从 ${filename || '文件'} 导入的自定义色卡。HEX 为屏幕参考值。`,
    sourceLabel: filename ? `用户导入：${filename}` : '用户导入',
    sourceUrl: '',
    license: '用户自行提供，请确认有权使用',
    colors: out,
  };
}

/** 解析用户导入的 CSV / JSON 色卡；失败时抛出带中文说明的 Error */
export function parseCustomPalette(text: string, filename = ''): Palette {
  const raw = text.replace(/^\uFEFF/, '').trim();
  if (!raw) throw new Error('文件是空的。');
  const lower = filename.toLowerCase();

  const looksJson = raw.startsWith('{') || raw.startsWith('[');
  if (looksJson || lower.endsWith('.json')) {
    let data: unknown;
    try {
      data = JSON.parse(raw);
    } catch {
      throw new Error('JSON 解析失败，请检查文件格式。');
    }
    const arr = Array.isArray(data)
      ? data
      : data && typeof data === 'object' && Array.isArray((data as { colors?: unknown }).colors)
        ? (data as { colors: unknown[] }).colors
        : null;
    if (!arr) throw new Error('JSON 中需要是颜色数组，或包含 colors 数组的对象。');
    const colors: PaletteColor[] = [];
    arr.forEach((item, i) => {
      if (!item || typeof item !== 'object') return;
      const o = item as Record<string, unknown>;
      const hexRaw = String(o.hex ?? o.color ?? o.value ?? '');
      const rgbRaw = Array.isArray(o.rgb) && o.rgb.length >= 3 ? o.rgb : null;
      const hex = hexRaw || (rgbRaw ? rgbToHexFromArr(rgbRaw) : '');
      const c = makeColor(
        String(o.code ?? o.id ?? ''),
        String(o.name ?? ''),
        hex,
        i,
      );
      if (c) colors.push({ ...c, ...(rgbRaw ? { rgb: rgbRaw.slice(0, 3).map(Number) as RGB } : {}) });
    });
    return finalizeCustomPalette(colors, filename);
  }

  // CSV / TSV
  const lines = raw
    .split(/\r?\n/)
    .map((l) => l.trim())
    .filter((l) => l.length > 0 && !l.startsWith('#'));
  if (lines.length === 0) throw new Error('文件是空的。');
  const first = splitCsvLine(lines[0]);
  const hasHeader = first.some((c) => /code|name|hex|色号|名称|颜色|hex/i.test(c));
  const colors: PaletteColor[] = [];
  let start = 0;
  if (hasHeader) {
    start = 1;
    const lowerHead = first.map((c) => c.toLowerCase());
    const codeIdx = lowerHead.findIndex((c) => /code|色号|编号/.test(c));
    const nameIdx = lowerHead.findIndex((c) => /name|名称|名字/.test(c));
    const hexIdx = lowerHead.findIndex((c) => /hex|颜色|色值|rgb/.test(c));
    for (let i = start; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      const hex = hexIdx >= 0 ? cells[hexIdx] : cells.find((c) => /^#?[0-9a-f]{3,6}$/i.test(c));
      const code = codeIdx >= 0 ? cells[codeIdx] : cells[0];
      const name = nameIdx >= 0 ? cells[nameIdx] : '';
      const c = makeColor(code, name, hex, i - start);
      if (c) colors.push(c);
    }
  } else {
    for (let i = 0; i < lines.length; i++) {
      const cells = splitCsvLine(lines[i]);
      if (cells.length < 2) continue;
      // 兼容：色号,HEX；色号,名称,HEX；色号,HEX,名称
      let code = cells[0];
      let hex = cells.find((c) => /^#?[0-9a-f]{3,6}$/i.test(c));
      const rest = cells.slice(1).filter((c) => c !== hex);
      let name = rest[0] ?? '';
      if (cells.length === 2) {
        name = code;
      } else if (hex === cells[1]) {
        // 色号,HEX,名称
        name = cells[2] ?? code;
      } else {
        // 色号,名称,HEX
        name = cells[1] ?? code;
      }
      const c = makeColor(code, name, hex, i);
      if (c) colors.push(c);
    }
  }
  return finalizeCustomPalette(colors, filename);
}

function rgbToHexFromArr(rgb: unknown[]): string {
  const to = (v: unknown) =>
    Math.max(0, Math.min(255, Math.round(Number(v) || 0)))
      .toString(16)
      .padStart(2, '0')
      .toUpperCase();
  return `#${to(rgb[0])}${to(rgb[1])}${to(rgb[2])}`;
}

/** 用于示例/模板下载的自定义色卡 CSV 文本 */
export const CUSTOM_PALETTE_TEMPLATE = `code,name,hex
A1,奶油黄,#FAF5CD
A2,柠檬黄,#FCFED6
F5,朱红,#E30328
H7,墨黑,#010101
`;
