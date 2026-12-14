// SPDX-License-Identifier: MIT
/**
 * 硬件数据包（ZIP）：硬件识别底图 + 硬件 JSON + 坐标 CSV + BOM CSV + 说明 + 可选 BLE 数据。
 *
 * ZIP 内文件名固定（不随标题变化）：
 * - pattern-hardware.png   硬件识别底图（默认 24 px/格、静区 2 格、四角定位标记、空白透明）
 * - pattern.json           硬件 JSON（buildHardwareJson）
 * - coords.csv             逐豆坐标
 * - bom.csv                备料 BOM
 * - manifest.txt           人读说明（协议来源、版本、许可提醒、校验、文件清单）
 * - ble.bin                可选：BLE 帧数据（传入 bleOpts 时）
 * - ble-manifest.json      可选：BLE manifest
 */
import JSZip from 'jszip';
import type { ExportContext } from '../../types';
import {
  assertExportContext,
  formatDateTime,
  formatInt,
  resolveGeneratedAt,
} from './common';
import { buildBomCsv, buildCoordsCsv, buildHardwareJson } from './data';
import {
  BLE_LICENSE_NOTE,
  BLE_MAX_PACKET_BYTES,
  BLE_MAX_POINTS_PER_PACKET,
  BLE_PROTOCOL_NAME,
  BLE_PROTOCOL_SOURCE,
  BLE_PROTOCOL_VERSION,
  BLE_WARNING,
  buildBlePackage,
  type BleOptions,
  type BlePackage,
} from './ble';
import {
  DEFAULT_HARDWARE_PNG_OPTIONS,
  EMPTY_CELL_OPTIONS,
  planPngOutput,
  type PngOptions,
  type PngPlan,
} from './png-plan';
import { renderPatternPng } from './png';

export interface RenderedPng {
  bytes: Uint8Array;
  width: number;
  height: number;
}

export interface HardwareZipDeps {
  /**
   * 可注入的 PNG 渲染器（测试用：node 环境无 Canvas 时可传入假实现）。
   * 默认调用 `renderPatternPng`。
   */
  renderPng?: (ctx: ExportContext, opts: PngOptions) => Promise<RenderedPng>;
}

export interface HardwareZipInfo {
  /** 传给 renderPng 的最终硬件 PNG 选项（kind 已强制为 hardware） */
  pngOptions: PngOptions;
  pngPlan: PngPlan;
  files: string[];
  bleIncluded: boolean;
  ble: BlePackage | null;
}

export const HARDWARE_ZIP_FILES = {
  png: 'pattern-hardware.png',
  json: 'pattern.json',
  coords: 'coords.csv',
  bom: 'bom.csv',
  manifest: 'manifest.txt',
  bleBin: 'ble.bin',
  bleManifest: 'ble-manifest.json',
} as const;

function emptyLabel(value: PngOptions['emptyCells']): string {
  return EMPTY_CELL_OPTIONS.find((o) => o.value === value)?.label ?? value;
}

/** 构造 manifest.txt 文本（人读；含协议来源、版本、许可提醒与校验） */
export function buildHardwareManifestText(
  ctx: ExportContext,
  pngPlan: PngPlan,
  pngWidth: number,
  pngHeight: number,
  ble: BlePackage | null,
): string {
  const pl = ctx.placement;
  const board = pl.board;
  const hw = pngPlan.hardware;
  const json = buildHardwareJson(ctx);
  const lines: string[] = [];
  const sep = '='.repeat(56);
  const rule = '-'.repeat(56);

  lines.push('豆格 · 拼豆图纸转换器 — 硬件数据包');
  lines.push(sep);
  lines.push(`标题：${ctx.title || '未命名图纸'}`);
  lines.push(`生成时间：${formatDateTime(ctx.generatedAt)}（${json.generatedAt}）`);
  lines.push(`拼豆板：${board.name}（钉距 ${board.pitchMm} mm，${board.cols}×${board.rows} 格） × ${pl.boardCount} 块`);
  lines.push(
    `工作区：${pl.workspaceWidth}×${pl.workspaceHeight} 格（${json.workspace.widthMm}×${json.workspace.heightMm} mm）；图案 ${pl.patternWidth}×${pl.patternHeight} 格（${json.placement.patternWidthMm}×${json.placement.patternHeightMm} mm）；落位偏移 (${pl.offsetX}, ${pl.offsetY})`,
  );
  lines.push(`色卡：${ctx.palette.name}；用色 ${json.bom.colorCount} 色 / 共 ${formatInt(json.bom.totalBeads)} 颗`);
  lines.push(`图案校验（pattern hash）：${json.pattern.hash}`);
  lines.push('');

  lines.push('[文件清单]');
  const hwDesc = hw
    ? `${hw.cellsW}×${hw.cellsH} 格，每格 ${hw.cellPx} px，静区 ${hw.quiet} 格，${hw.fiducialsDrawn ? '四角黑白定位标记' : '未绘制定位标记'}，空白格=${emptyLabel(hw.emptyCells)}；输出 ${pngWidth}×${pngHeight} px`
    : `输出 ${pngWidth}×${pngHeight} px`;
  lines.push(`pattern-hardware.png   硬件识别底图：${hwDesc}`);
  lines.push('pattern.json           硬件 JSON（配色、BOM、逐豆坐标、校验和、坐标约定）');
  lines.push('coords.csv             逐豆坐标（行优先；1 起行列 + 板号/板内坐标 + 毫米中心坐标）');
  lines.push('bom.csv                备料 BOM（UTF-8 BOM；含已有/还差时按 ctx.owned）');
  lines.push('manifest.txt           本说明');
  if (ble) {
    lines.push(
      `ble.bin                BLE 帧数据（清屏→按色绘制→提交显示）；${ble.frames.length} 包 / ${ble.bin.length} 字节；协议文档 V${BLE_PROTOCOL_VERSION}`,
    );
    lines.push('ble-manifest.json      BLE manifest（设备、偏移、点数、颜色、校验、许可提醒）');
  } else {
    lines.push('（未包含 ble.bin：本次导出未传入 BLE 选项，或工作区超出所选设备分辨率）');
  }
  lines.push('');

  lines.push('[硬件底图规范]');
  lines.push('- 画布尺寸 = (工作区 + 2 × 静区) 格 × 每格像素；图案按 placement 偏移落位；');
  lines.push('- 纯色块、无文字、无网格、无抗锯齿；所有格坐标与尺寸均为整数像素；');
  lines.push('- 颜色使用色卡 HEX（屏幕参考值，非分光测色）；未知色号回退为 #CCCCCC；');
  lines.push('- 四角定位标记为“白底 + 黑方块”，位于静区四角区域中央，便于视觉/相机定位；');
  lines.push(`- 空白格模式：${hw ? emptyLabel(hw.emptyCells) : '透明'}；静区保持同一底色（透明/白/哑光暖灰）；`);
  lines.push('- 若需其他每格像素 / 静区 / 定位标记设置，请使用「硬件与设备」页重新导出；');
  lines.push('- 逐豆坐标、板号映射与校验和见 pattern.json、coords.csv；坐标约定见 pattern.json.coordinateSystem。');
  lines.push('');

  lines.push('[校验]');
  lines.push(`pattern FNV-1a-32 : ${json.checksum.pattern}（patternHash：宽高、调色板 id、全部格子）`);
  lines.push(`coords  FNV-1a-32 : ${json.checksum.coords}（对 row,col,code 行以 \\n 连接后按 UTF-8 计算）`);
  if (ble) {
    lines.push(`ble     FNV-1a-32 : ${ble.manifest.checksum.value}（对 ble.bin 字节计算）`);
  } else {
    lines.push('ble     FNV-1a-32 : （无 BLE 数据）');
  }
  lines.push('');

  lines.push('[BLE 协议与许可提醒]');
  lines.push(`- 协议：${BLE_PROTOCOL_NAME}（文档版本 V${BLE_PROTOCOL_VERSION}），来源：${BLE_PROTOCOL_SOURCE}`);
  lines.push(`- ${BLE_WARNING}`);
  lines.push(`- ${BLE_LICENSE_NOTE}`);
  lines.push(
    `- 帧格式：清屏 [0x01] → 绘制 [0x02, R,G,B, X1,Y1, X2,Y2, ...] → 提交显示 [0x03]；单包 ≤ ${BLE_MAX_PACKET_BYTES} 字节（每包最多 ${BLE_MAX_POINTS_PER_PACKET} 点），同包同色，坐标 0–255。`,
  );
  if (ble) {
    lines.push(
      `- 设备：${ble.manifest.device.width}×${ble.manifest.device.height}；工作区 ${ble.manifest.workspace.width}×${ble.manifest.workspace.height}；居中偏移 (${ble.manifest.offset.x}, ${ble.manifest.offset.y})；${ble.manifest.points} 点 / ${ble.manifest.colorCount} 色 / ${ble.manifest.frames} 包 / ${ble.manifest.bytes} 字节。`,
    );
  }
  lines.push('');

  lines.push('[注意]');
  lines.push('- 本包由当前图案与拼豆板落位一次性生成；如修改图案、板型或色卡，请重新导出；');
  lines.push('- BLE 帧数据未经真机验证，发送前请核对设备分辨率与坐标原点（左上角）；');
  lines.push('- 硬件底图如用于相机识别，请自行验证光照、静区与定位标记的实际效果。');
  lines.push(rule);
  lines.push('豆格 · 拼豆图纸转换器 · 让图片变成可拼、可印、可交给硬件的拼豆图纸');
  lines.push('');
  return lines.join('\n');
}

/**
 * 打包硬件数据 ZIP。
 *
 * @param pngOpts 硬件底图选项；`kind` 会被强制为 `'hardware'`；未提供的字段回退到默认
 *                （24 px/格、静区 2、定位标记开、空白透明）。ZIP 默认即 24px/静区 2/定位标记。
 * @param bleOpts 可选；传入则把 `ble.bin` / `ble-manifest.json` 打包进去。工作区超出设备时
 *                会抛出中文 Error（弹窗应提前用 checkBleFit 判断并禁用）。
 * @param deps    可选注入（测试用）；不传则使用 Canvas 渲染 PNG。
 */
export async function buildHardwareZip(
  ctx: ExportContext,
  pngOpts: PngOptions,
  bleOpts?: BleOptions,
  deps: HardwareZipDeps = {},
): Promise<Blob> {
  assertExportContext(ctx);

  /* 先算 BLE（便宜且可能抛错），避免白渲染 PNG */
  const ble = bleOpts ? buildBlePackage(ctx, bleOpts) : null;

  const hwPng: PngOptions = {
    ...DEFAULT_HARDWARE_PNG_OPTIONS,
    ...(pngOpts ?? {}),
    kind: 'hardware',
    showCodes: false,
    showCoordinates: false,
    showGrid: false,
    showBoardLines: false,
    showLegend: false,
    showBom: false,
  };
  const plan = planPngOutput(ctx, hwPng);
  const renderPng = deps.renderPng ?? defaultRenderPng;
  const png = await renderPng(ctx, hwPng);

  const jsonText = `${JSON.stringify(buildHardwareJson(ctx), null, 2)}\n`;
  const coordsCsv = buildCoordsCsv(ctx);
  const bomCsv = buildBomCsv(ctx);
  const manifestText = buildHardwareManifestText(ctx, plan, png.width, png.height, ble);

  const zip = new JSZip();
  zip.file(HARDWARE_ZIP_FILES.png, png.bytes, { binary: true });
  zip.file(HARDWARE_ZIP_FILES.json, jsonText);
  zip.file(HARDWARE_ZIP_FILES.coords, coordsCsv);
  zip.file(HARDWARE_ZIP_FILES.bom, bomCsv);
  zip.file(HARDWARE_ZIP_FILES.manifest, manifestText);
  if (ble) {
    zip.file(HARDWARE_ZIP_FILES.bleBin, ble.bin, { binary: true });
    zip.file(HARDWARE_ZIP_FILES.bleManifest, `${JSON.stringify(ble.manifest, null, 2)}\n`);
  }

  const buf = await zip.generateAsync({
    type: 'arraybuffer',
    compression: 'DEFLATE',
    compressionOptions: { level: 6 },
    mimeType: 'application/zip',
  });
  return new Blob([buf], { type: 'application/zip' });
}

async function defaultRenderPng(ctx: ExportContext, opts: PngOptions): Promise<RenderedPng> {
  const blob = await renderPatternPng(ctx, opts);
  const bytes = new Uint8Array(await blob.arrayBuffer());
  const plan = planPngOutput(ctx, opts);
  return { bytes, width: plan.width, height: plan.height };
}

/** 供弹窗列出 ZIP 内容（不实际打包） */
export function hardwareZipFileList(includeBle: boolean): Array<{ name: string; desc: string }> {
  const files: Array<{ name: string; desc: string }> = [
    { name: HARDWARE_ZIP_FILES.png, desc: '硬件识别底图（24 px/格 · 静区 2 · 四角定位标记）' },
    { name: HARDWARE_ZIP_FILES.json, desc: '硬件 JSON（配色 / BOM / 坐标 / 校验和）' },
    { name: HARDWARE_ZIP_FILES.coords, desc: '逐豆坐标 CSV（板号 + 毫米中心坐标）' },
    { name: HARDWARE_ZIP_FILES.bom, desc: '备料 BOM CSV（已有 / 还差）' },
    { name: HARDWARE_ZIP_FILES.manifest, desc: '说明与协议来源 / 许可提醒 / 校验' },
  ];
  if (includeBle) {
    files.push({ name: HARDWARE_ZIP_FILES.bleBin, desc: 'BLE 帧数据（清屏 → 绘制 → 显示）' });
    files.push({ name: HARDWARE_ZIP_FILES.bleManifest, desc: 'BLE manifest（设备 / 偏移 / 校验）' });
  }
  return files;
}

/** 汇总 manifest.txt 中的协议提醒（弹窗/测试可复用） */
export const HARDWARE_PROTOCOL_REMINDER = {
  protocol: BLE_PROTOCOL_NAME,
  version: BLE_PROTOCOL_VERSION,
  source: BLE_PROTOCOL_SOURCE,
  warning: BLE_WARNING,
  licenseNote: BLE_LICENSE_NOTE,
  generatedAt: resolveGeneratedAt,
};
