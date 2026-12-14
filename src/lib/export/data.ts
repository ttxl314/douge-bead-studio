// SPDX-License-Identifier: MIT
/**
 * 机器可读数据导出：BOM CSV、坐标 CSV、硬件 JSON。
 *
 * 坐标约定（CSV 与硬件 JSON 一致）：
 * - 行 / 列：pattern 内 1 起（左上角为 行 1 / 列 1）；
 * - 板号：A1、B1…（列字母 + 行号，与 layout.ts 的 boardLabel 一致）；
 * - 板内行 / 板内列：该板内 1 起；
 * - X_mm / Y_mm：豆子中心相对 pattern 左上角的物理坐标（mm）；
 * - 空白格（不摆豆的位置）不输出；
 * - 色号未知时回退为 #CCCCCC / 名称=色号（与 pattern.ts 的 fallback 一致）。
 */
import type { ExportContext, RGB } from '../../types';
import { getPatternStats, patternHash } from '../pattern';
import {
  assertExportContext,
  buildBomData,
  colorByCode,
  csvLine,
  fixed,
  fnv1aHex,
  formatShare,
  mapWorkspaceToBoard,
  resolveColor,
  resolveGeneratedAt,
  roundTo,
  type BomRow,
} from './common';
import type { ExportFileNames } from './names';

export { exportFileNames, exportSlug } from './names';
export type { ExportFileNames } from './names';

/* ------------------------------------------------------------------ BOM CSV */

/**
 * 备料 BOM CSV（带 UTF-8 BOM，CRLF 换行）。
 * 列：色号,名称,HEX,颗数,占比[,已有,还差]；仅当 ctx.owned 有记录时追加 已有/还差。
 * 占比为百分数字符串（如 12.5%）。按用量降序。
 */
export function buildBomCsv(ctx: ExportContext): string {
  assertExportContext(ctx);
  const data = buildBomData(ctx);
  const hasOwned = data.summary.hasOwned;
  const header = ['色号', '名称', 'HEX', '颗数', '占比'];
  if (hasOwned) header.push('已有', '还差');
  const lines = [csvLine(header)];
  for (const row of data.rows) {
    const fields: Array<string | number | null> = [
      row.code,
      row.name,
      row.hex,
      row.count,
      formatShare(row.share),
    ];
    if (hasOwned) fields.push(row.owned ?? 0, row.remaining ?? 0);
    lines.push(csvLine(fields));
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/* ------------------------------------------------------------------ 坐标 CSV */

/**
 * 逐豆坐标 CSV（带 UTF-8 BOM，CRLF 换行；行优先、空单元格不输出）。
 * 列：序号,行,列,板号,板内行,板内列,X_mm,Y_mm,色号,名称,HEX,R,G,B
 * 序号从 1 开始；X_mm/Y_mm 为豆子中心（pattern 左上角为原点）。
 */
export function buildCoordsCsv(ctx: ExportContext): string {
  assertExportContext(ctx);
  const pattern = ctx.pattern;
  const placement = ctx.placement;
  const pitch = placement.board.pitchMm;
  const map = colorByCode(ctx);
  const header = ['序号', '行', '列', '板号', '板内行', '板内列', 'X_mm', 'Y_mm', '色号', '名称', 'HEX', 'R', 'G', 'B'];
  const lines = [csvLine(header)];
  let seq = 0;
  for (let r = 0; r < pattern.height; r++) {
    for (let c = 0; c < pattern.width; c++) {
      const code = pattern.cells[r * pattern.width + c];
      if (code == null) continue;
      seq++;
      const color = resolveColor(map, code);
      const wsX = c + placement.offsetX;
      const wsY = r + placement.offsetY;
      const bm = mapWorkspaceToBoard(placement, wsX, wsY);
      lines.push(
        csvLine([
          seq,
          r + 1,
          c + 1,
          bm.board,
          bm.boardRow1,
          bm.boardCol1,
          fixed((c + 0.5) * pitch, 2),
          fixed((r + 0.5) * pitch, 2),
          code,
          color.name || code,
          color.hex,
          color.rgb[0],
          color.rgb[1],
          color.rgb[2],
        ]),
      );
    }
  }
  return `\uFEFF${lines.join('\r\n')}\r\n`;
}

/* ------------------------------------------------------------------ 硬件 JSON */

export interface HardwareCoord {
  /** 0 起序号（按行优先顺序）；对应 CSV 的“序号”+1 */
  index: number;
  /** pattern 行 / 列（1 起） */
  row: number;
  col: number;
  /** 所在拼豆板标签，如 "A1" */
  board: string;
  /** 板内行 / 列（1 起） */
  boardRow: number;
  boardCol: number;
  /** 工作区行 / 列（1 起） */
  workspaceRow: number;
  workspaceCol: number;
  /** 工作区格坐标（0 起） */
  workspaceX: number;
  workspaceY: number;
  /** 豆子中心：pattern 坐标（mm） */
  xMm: number;
  yMm: number;
  /** 豆子中心：工作区坐标（mm） */
  workspaceXMm: number;
  workspaceYMm: number;
  /** 豆子中心：板内坐标（mm） */
  boardXMm: number;
  boardYMm: number;
  code: string;
  name: string;
  hex: string;
  rgb: RGB;
}

export interface HardwareColorEntry {
  code: string;
  name: string;
  hex: string;
  rgb: RGB;
  count: number;
  /** 0-1 */
  share: number;
  owned: number | null;
  remaining: number | null;
}

export interface HardwareJson {
  schema: 'douge-hardware';
  version: 1;
  generator: {
    app: 'douge';
    name: string;
    version: string;
    generator: '豆格 · 拼豆图纸转换器';
  };
  title: string;
  generatedAt: string;
  source: {
    name: string | null;
    hasImage: boolean;
    imageEmbedded: false;
  };
  pattern: {
    width: number;
    height: number;
    paletteId: string;
    hash: string;
  };
  placement: {
    mode: string;
    offsetX: number;
    offsetY: number;
    patternWidth: number;
    patternHeight: number;
    workspaceWidth: number;
    workspaceHeight: number;
    boardsAcross: number;
    boardsDown: number;
    boardCount: number;
    margin: number;
    patternWidthMm: number;
    patternHeightMm: number;
    workspaceWidthMm: number;
    workspaceHeightMm: number;
    boardWidthMm: number;
    boardHeightMm: number;
  };
  board: {
    id: string;
    name: string;
    shortName: string;
    category: string;
    pitchMm: number;
    beadDiameterMm: number;
    cols: number;
    rows: number;
    widthMm: number;
    heightMm: number;
    sourceUrl: string | null;
  };
  workspace: {
    width: number;
    height: number;
    widthMm: number;
    heightMm: number;
    offsetX: number;
    offsetY: number;
    boardsAcross: number;
    boardsDown: number;
    boardCount: number;
    boardCols: number;
    boardRows: number;
    patternColFrom: number;
    patternColTo: number;
    patternRowFrom: number;
    patternRowTo: number;
  };
  palette: {
    id: string;
    brand: string;
    name: string;
    shortName: string;
    count: number;
    beadSize: string;
    beadSizeNote: string;
  };
  colors: HardwareColorEntry[];
  bom: {
    totalBeads: number;
    emptyCells: number;
    colorCount: number;
    hasOwned: boolean;
    ownedTotal: number | null;
    remainingTotal: number | null;
    missingColorCount: number;
  };
  coordinateSystem: {
    origin: 'top-left';
    xAxis: 'right';
    yAxis: 'down';
    rowCol: '1-based';
    workspaceXY: '0-based';
    boardRowCol: '1-based within board';
    mm: 'bead center; pattern/workspace/board origins at top-left';
    notes: string[];
  };
  coords: HardwareCoord[];
  checksum: {
    algorithm: 'FNV-1a-32';
    pattern: string;
    coords: string;
  };
}

/** 坐标校验和：对 `row,col,code` 行（\n 连接）做 FNV-1a-32（UTF-8） */
export function coordsChecksum(coords: Array<Pick<HardwareCoord, 'row' | 'col' | 'code'>>): string {
  return fnv1aHex(coords.map((c) => `${c.row},${c.col},${c.code}`).join('\n'));
}

/** 构造硬件 JSON（可序列化对象；字段顺序稳定，便于 diff 与校验） */
export function buildHardwareJson(ctx: ExportContext): HardwareJson {
  assertExportContext(ctx);
  const pattern = ctx.pattern;
  const placement = ctx.placement;
  const board = placement.board;
  const pitch = board.pitchMm;
  const stats = getPatternStats(pattern, ctx.palette);
  const bom = buildBomData(ctx);
  const map = colorByCode(ctx);

  const coords: HardwareCoord[] = [];
  let index = 0;
  for (let r = 0; r < pattern.height; r++) {
    for (let c = 0; c < pattern.width; c++) {
      const code = pattern.cells[r * pattern.width + c];
      if (code == null) continue;
      const color = resolveColor(map, code);
      const wsX = c + placement.offsetX;
      const wsY = r + placement.offsetY;
      const bm = mapWorkspaceToBoard(placement, wsX, wsY);
      coords.push({
        index: index++,
        row: r + 1,
        col: c + 1,
        board: bm.board,
        boardRow: bm.boardRow1,
        boardCol: bm.boardCol1,
        workspaceRow: bm.workspaceRow,
        workspaceCol: bm.workspaceCol,
        workspaceX: wsX,
        workspaceY: wsY,
        xMm: roundTo((c + 0.5) * pitch, 2),
        yMm: roundTo((r + 0.5) * pitch, 2),
        workspaceXMm: roundTo((wsX + 0.5) * pitch, 2),
        workspaceYMm: roundTo((wsY + 0.5) * pitch, 2),
        boardXMm: roundTo((bm.boardCol1 - 0.5) * pitch, 2),
        boardYMm: roundTo((bm.boardRow1 - 0.5) * pitch, 2),
        code,
        name: color.name || code,
        hex: color.hex,
        rgb: color.rgb,
      });
    }
  }

  const colors: HardwareColorEntry[] = bom.rows.map((row: BomRow) => ({
    code: row.code,
    name: row.name,
    hex: row.hex,
    rgb: row.rgb,
    count: row.count,
    share: roundTo(row.share, 4),
    owned: row.owned,
    remaining: row.remaining,
  }));

  const patternDigest = patternHash(pattern);
  const coordsDigest = coordsChecksum(coords);

  return {
    schema: 'douge-hardware',
    version: 1,
    generator: {
      app: 'douge',
      name: '豆格 · 拼豆图纸转换器',
      version: '1.0.0',
      generator: '豆格 · 拼豆图纸转换器',
    },
    title: ctx.title || '未命名图纸',
    generatedAt: resolveGeneratedAt(ctx.generatedAt),
    source: {
      name: ctx.sourceName ?? null,
      hasImage: Boolean(ctx.sourceDataUrl),
      imageEmbedded: false,
    },
    pattern: {
      width: pattern.width,
      height: pattern.height,
      paletteId: pattern.paletteId,
      hash: patternDigest,
    },
    placement: {
      mode: placement.mode,
      offsetX: placement.offsetX,
      offsetY: placement.offsetY,
      patternWidth: placement.patternWidth,
      patternHeight: placement.patternHeight,
      workspaceWidth: placement.workspaceWidth,
      workspaceHeight: placement.workspaceHeight,
      boardsAcross: placement.boardsAcross,
      boardsDown: placement.boardsDown,
      boardCount: placement.boardCount,
      margin: placement.margin,
      patternWidthMm: roundTo(placement.patternWidthMm, 3),
      patternHeightMm: roundTo(placement.patternHeightMm, 3),
      workspaceWidthMm: roundTo(placement.workspaceWidthMm, 3),
      workspaceHeightMm: roundTo(placement.workspaceHeightMm, 3),
      boardWidthMm: roundTo(placement.boardWidthMm, 3),
      boardHeightMm: roundTo(placement.boardHeightMm, 3),
    },
    board: {
      id: board.id,
      name: board.name,
      shortName: board.shortName,
      category: board.category,
      pitchMm: board.pitchMm,
      beadDiameterMm: board.beadDiameterMm,
      cols: board.cols,
      rows: board.rows,
      widthMm: roundTo(board.cols * pitch, 3),
      heightMm: roundTo(board.rows * pitch, 3),
      sourceUrl: board.sourceUrl ?? null,
    },
    workspace: {
      width: placement.workspaceWidth,
      height: placement.workspaceHeight,
      widthMm: roundTo(placement.workspaceWidthMm, 3),
      heightMm: roundTo(placement.workspaceHeightMm, 3),
      offsetX: placement.offsetX,
      offsetY: placement.offsetY,
      boardsAcross: placement.boardsAcross,
      boardsDown: placement.boardsDown,
      boardCount: placement.boardCount,
      boardCols: board.cols,
      boardRows: board.rows,
      patternColFrom: placement.offsetX + 1,
      patternColTo: placement.offsetX + pattern.width,
      patternRowFrom: placement.offsetY + 1,
      patternRowTo: placement.offsetY + pattern.height,
    },
    palette: {
      id: ctx.palette.id,
      brand: ctx.palette.brand,
      name: ctx.palette.name,
      shortName: ctx.palette.shortName,
      count: ctx.palette.count,
      beadSize: ctx.palette.beadSize,
      beadSizeNote: ctx.palette.beadSizeNote,
    },
    colors,
    bom: {
      totalBeads: stats.totalBeads,
      emptyCells: stats.emptyCells,
      colorCount: stats.colorCount,
      hasOwned: bom.summary.hasOwned,
      ownedTotal: bom.summary.ownedTotal,
      remainingTotal: bom.summary.remainingTotal,
      missingColorCount: bom.summary.missingColorCount,
    },
    coordinateSystem: {
      origin: 'top-left',
      xAxis: 'right',
      yAxis: 'down',
      rowCol: '1-based',
      workspaceXY: '0-based',
      boardRowCol: '1-based within board',
      mm: 'bead center; pattern/workspace/board origins at top-left',
      notes: [
        'xMm/yMm：豆子中心在 pattern 坐标系中的位置（pattern 左上角为 0,0）。',
        'workspaceXMm/workspaceYMm：豆子中心在工作区（含板内偏移/板外空白）中的位置。',
        'boardXMm/boardYMm：豆子中心在当前拼豆板内的位置（板左上角为 0,0）。',
        'board 字段为板标签（列字母 + 行号，如 A1）；板列 A、B… 从左到右，板行 1、2… 从上到下。',
        'CSV 的 X_mm/Y_mm 与 xMm/yMm 一致；CSV 的“序号”= index + 1。',
      ],
    },
    coords,
    checksum: {
      algorithm: 'FNV-1a-32',
      pattern: patternDigest,
      coords: coordsDigest,
    },
  };
}

/** 便于下载 / 写入 ZIP 的格式化 JSON 文本（2 空格缩进） */
export function stringifyHardwareJson(ctx: ExportContext): string {
  return `${JSON.stringify(buildHardwareJson(ctx), null, 2)}\n`;
}
