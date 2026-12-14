// SPDX-License-Identifier: MIT
/**
 * 导出文件名：由标题生成安全 slug（保留中文，去掉文件系统非法字符）。
 *
 * 命名约定：
 * - `<slug>-pattern.png`   标注图纸 PNG
 * - `<slug>-blocks.png`    纯色块 PNG
 * - `<slug>-hardware.png`  硬件识别底图 PNG
 * - `<slug>-pattern.svg`   标注矢量 SVG
 * - `<slug>-blocks.svg`    纯色块 SVG
 * - `<slug>-print.pdf`     打印包 PDF
 * - `<slug>-hardware.zip`  硬件数据包 ZIP
 * - `<slug>-bom.csv` / `<slug>-coords.csv` / `<slug>-hardware.json`
 * - `<slug>-ble.bin` / `<slug>-ble-manifest.json`
 */
import type { ExportContext } from '../../types';

const MAX_SLUG_LENGTH = 48;

/** 文件系统非法字符（Windows 最严格）与控制字符 */
// eslint-disable-next-line no-control-regex
const ILLEGAL_CHARS = /[\\/:*?"<>|\u0000-\u001f\u007f]/g;

/**
 * 标题 → 文件名 slug：保留中文与字母数字，非法字符替换为 "-"，合并空白，限制长度。
 * 例："我的猫咪 2026/新年 贺图！" → "我的猫咪-2026-新年-贺图！"
 */
export function exportSlug(title: string): string {
  let slug = String(title ?? '')
    .replace(ILLEGAL_CHARS, ' ')
    .replace(/[·•・]/g, ' ')
    .replace(/[\s\u3000]+/g, '-')
    .replace(/-+/g, '-')
    .replace(/^[-.]+|[-.]+$/g, '')
    .trim();
  if (slug.length > MAX_SLUG_LENGTH) {
    slug = slug.slice(0, MAX_SLUG_LENGTH).replace(/[-.]+$/g, '');
  }
  return slug || 'douge';
}

export interface ExportFileNames {
  slug: string;
  patternPng: string;
  blocksPng: string;
  hardwarePng: string;
  patternSvg: string;
  blocksSvg: string;
  printPdf: string;
  hardwareZip: string;
  bomCsv: string;
  coordsCsv: string;
  hardwareJson: string;
  bleBin: string;
  bleManifest: string;
}

export function exportFileNames(ctx: Pick<ExportContext, 'title'>): ExportFileNames {
  const slug = exportSlug(ctx.title);
  return {
    slug,
    patternPng: `${slug}-pattern.png`,
    blocksPng: `${slug}-blocks.png`,
    hardwarePng: `${slug}-hardware.png`,
    patternSvg: `${slug}-pattern.svg`,
    blocksSvg: `${slug}-blocks.svg`,
    printPdf: `${slug}-print.pdf`,
    hardwareZip: `${slug}-hardware.zip`,
    bomCsv: `${slug}-bom.csv`,
    coordsCsv: `${slug}-coords.csv`,
    hardwareJson: `${slug}-hardware.json`,
    bleBin: `${slug}-ble.bin`,
    bleManifest: `${slug}-ble-manifest.json`,
  };
}
