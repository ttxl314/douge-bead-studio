// SPDX-License-Identifier: MIT
/**
 * 导出模块浏览器端验证（真实 Canvas + jsPDF + JSZip + PNG）。
 * 由 tests/export-verify/run.mjs 通过 Vite dev server + Playwright 驱动；
 * 生成的文件写入 tests/export-verify/out/，并返回耗时/尺寸/页数摘要。
 *
 * 这不是单测（不匹配 vitest include），仅作为人工验证/回归脚本保留。
 */
import {
  DEFAULT_PDF_OPTIONS,
  buildPdf,
  estimatePdf,
  type PdfOptions,
} from '../../src/lib/export/pdf';
import {
  DEFAULT_BLOCKS_PNG_OPTIONS,
  DEFAULT_HARDWARE_PNG_OPTIONS,
  DEFAULT_PNG_OPTIONS,
  planPngOutput,
  renderPatternPng,
  type PngOptions,
} from '../../src/lib/export/png';
import {
  DEFAULT_BLOCKS_SVG_OPTIONS,
  DEFAULT_SVG_OPTIONS,
  renderPatternSvg,
} from '../../src/lib/export/svg';
import { buildBlePackage } from '../../src/lib/export/ble';
import { buildHardwareZip } from '../../src/lib/export/hardware';
import { buildBomCsv, buildCoordsCsv, stringifyHardwareJson } from '../../src/lib/export/data';
import {
  BOARD_29,
  ctx104,
  ctx80,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
  makeCtx,
  cyclingPattern,
} from '../export-fixtures';

declare global {
  interface Window {
    __verify: () => Promise<VerifyResult>;
  }
}

interface Uploaded {
  name: string;
  bytes: number;
}

interface VerifyResult {
  ok: boolean;
  error?: string;
  outputs: Array<{
    name: string;
    bytes: number;
    ms: number;
    note?: string;
  }>;
  checks: Record<string, unknown>;
}

const UPLOAD_BASE = 'http://127.0.0.1:5198';

async function upload(name: string, data: Blob | string): Promise<Uploaded> {
  const blob = typeof data === 'string' ? new Blob([data], { type: 'text/plain;charset=utf-8' }) : data;
  const res = await fetch(`${UPLOAD_BASE}/upload?name=${encodeURIComponent(name)}`, {
    method: 'POST',
    body: blob,
    headers: { 'Content-Type': 'application/octet-stream' },
  });
  if (!res.ok) throw new Error(`上传 ${name} 失败：HTTP ${res.status}`);
  return (await res.json()) as Uploaded;
}

/** 生成一张落日山丘原图（封面原图缩略图验证） */
function makeSourceImage(): string {
  const c = document.createElement('canvas');
  c.width = 900;
  c.height = 680;
  const x = c.getContext('2d')!;
  const sky = x.createLinearGradient(0, 0, 0, 440);
  sky.addColorStop(0, '#3f9fd6');
  sky.addColorStop(0.45, '#79c9ea');
  sky.addColorStop(0.72, '#f7b267');
  sky.addColorStop(1, '#f28c45');
  x.fillStyle = sky;
  x.fillRect(0, 0, 900, 680);
  /* 太阳 */
  const sun = x.createRadialGradient(450, 330, 20, 450, 330, 150);
  sun.addColorStop(0, '#fff7d6');
  sun.addColorStop(0.55, '#fbe08a');
  sun.addColorStop(1, 'rgba(246,162,60,0)');
  x.fillStyle = sun;
  x.beginPath();
  x.arc(450, 330, 150, 0, Math.PI * 2);
  x.fill();
  x.fillStyle = '#FFF6C9';
  x.beginPath();
  x.arc(450, 330, 82, 0, Math.PI * 2);
  x.fill();
  /* 云 */
  x.fillStyle = 'rgba(255,255,255,0.55)';
  for (const [cx, cy, s] of [
    [190, 150, 1.1],
    [700, 120, 0.9],
    [620, 230, 0.6],
  ] as Array<[number, number, number]>) {
    x.beginPath();
    x.ellipse(cx, cy, 70 * s, 22 * s, 0, 0, Math.PI * 2);
    x.ellipse(cx + 50 * s, cy - 12 * s, 52 * s, 20 * s, 0, 0, Math.PI * 2);
    x.ellipse(cx - 48 * s, cy + 4 * s, 44 * s, 16 * s, 0, 0, Math.PI * 2);
    x.fill();
  }
  /* 远山 */
  x.fillStyle = '#4d3f8f';
  x.beginPath();
  x.moveTo(0, 470);
  x.lineTo(160, 360);
  x.lineTo(300, 450);
  x.lineTo(460, 340);
  x.lineTo(640, 465);
  x.lineTo(800, 380);
  x.lineTo(900, 450);
  x.lineTo(900, 680);
  x.lineTo(0, 680);
  x.closePath();
  x.fill();
  /* 近山 */
  x.fillStyle = '#5f52a8';
  x.beginPath();
  x.moveTo(0, 520);
  x.lineTo(150, 440);
  x.lineTo(330, 520);
  x.lineTo(520, 430);
  x.lineTo(760, 510);
  x.lineTo(900, 470);
  x.lineTo(900, 680);
  x.lineTo(0, 680);
  x.closePath();
  x.fill();
  /* 草地 */
  const grass = x.createLinearGradient(0, 500, 0, 680);
  grass.addColorStop(0, '#5faa4c');
  grass.addColorStop(1, '#2f7a4f');
  x.fillStyle = grass;
  x.beginPath();
  x.moveTo(0, 570);
  x.bezierCurveTo(220, 520, 400, 590, 560, 560);
  x.bezierCurveTo(720, 530, 820, 560, 900, 540);
  x.lineTo(900, 680);
  x.lineTo(0, 680);
  x.closePath();
  x.fill();
  /* 小花 */
  for (const [fx, fy, col] of [
    [150, 610, '#F2C6B4'],
    [260, 630, '#E30328'],
    [420, 600, '#FBF1D6'],
    [600, 635, '#F2C6B4'],
    [760, 610, '#E30328'],
  ] as Array<[number, number, string]>) {
    x.fillStyle = col;
    x.beginPath();
    x.arc(fx, fy, 9, 0, Math.PI * 2);
    x.fill();
  }
  /* 飞鸟 */
  x.strokeStyle = '#231f1a';
  x.lineWidth = 5;
  x.lineCap = 'round';
  for (const [bx, by, s] of [
    [240, 120, 1],
    [690, 95, 0.85],
    [780, 160, 0.7],
  ] as Array<[number, number, number]>) {
    x.beginPath();
    x.moveTo(bx - 24 * s, by);
    x.quadraticCurveTo(bx - 10 * s, by - 12 * s, bx, by);
    x.quadraticCurveTo(bx + 10 * s, by - 12 * s, bx + 24 * s, by);
    x.stroke();
  }
  return c.toDataURL('image/png');
}

async function run(): Promise<VerifyResult> {
  const outputs: VerifyResult['outputs'] = [];
  const checks: Record<string, unknown> = {};
  const sourceUrl = makeSourceImage();
  await upload('source-sunset.png', sourceUrl.split(',')[1] ? new Blob([Uint8Array.from(atob(sourceUrl.split(',')[1]), (ch) => ch.charCodeAt(0))], { type: 'image/png' }) : new Blob([]));

  /* 一个信息更丰富的 cover 用例：长标题 + 备料记录 + 原图 + 分色施工 + fit 页 */
  const ownedCtx = ctxFit29({
    title: '落日山丘 · 2026 新年拼豆贺图',
    owned: { A1: 18, C5: 30, F5: 6, B5: 20, A4: 8, E4: 2 },
    sourceDataUrl: sourceUrl,
    sourceName: 'sunset-source.png',
  });
  const landscapeBoard = { ...BOARD_29, id: 'perler-49x69', name: '5mm 49×69 板', shortName: '5mm 49×69', cols: 49, rows: 69 };
  const landscapeCtx = makeCtx({
    title: '竖长板 49×69（横版打印验证）',
    pattern: cyclingPattern(49, 69, ['A1', 'C5', 'F5', 'B3', 'E4', 'H7']),
    board: landscapeBoard,
    mode: 'fit',
    sourceDataUrl: sourceUrl,
  });
  const a3Ctx = ctx80({
    title: '80×80 自由尺寸（A3 区域分页）',
    sourceDataUrl: sourceUrl,
  });
  const freeCtx = ctxFree40({ title: '自由 40×40 溢出 29 板', sourceDataUrl: sourceUrl });
  const multiCtx = ctxMulti2({ title: '四板拼接 · 2×2', sourceDataUrl: sourceUrl });

  async function pdfCase(
    file: string,
    ctx: Parameters<typeof buildPdf>[0],
    opts: PdfOptions,
    note: string,
  ): Promise<void> {
    const est = estimatePdf(ctx, opts);
    const t0 = performance.now();
    const labels: string[] = [];
    const blob = await buildPdf(ctx, opts, (done, total, label) => {
      if (done === 0 || done === total) labels.push(`${done}/${total}:${label}`);
    });
    const ms = Math.round(performance.now() - t0);
    const up = await upload(file, blob);
    outputs.push({ name: file, bytes: up.bytes, ms, note: `${note} · ${est.pages} 页 · ${est.paper.toUpperCase()} ${est.orientation} · 警告 ${est.warnings.length}` });
    checks[`pdf:${file}`] = {
      estimate: est,
      bytes: up.bytes,
      ms,
      progress: labels,
    };
  }

  const base: PdfOptions = { ...DEFAULT_PDF_OPTIONS };

  /* 1) 默认 A4 1:1 按板分页（含原图、长标题、备料记录）→ 3 页 */
  await pdfCase('01-fit29-default.pdf', ownedCtx, base, 'fit29 默认（封面含原图/BOM 备料）');

  /* 2) 分色施工图 + 适应页面 */ 
  await pdfCase(
    '02-fit29-colorsteps-fit.pdf',
    ownedCtx,
    { ...base, scaleMode: 'fit', boardPaging: false, includeColorSteps: true, colorStepGroupSize: 5 },
    'fit29 fit 整图 + 分色施工（5 色/组）',
  );

  /* 3) 2×2 多板一页一块板 → 6 页 */
  await pdfCase('03-multi2-boardpaging.pdf', multiCtx, base, 'multi2 按板分页');

  /* 4) 104 板 2.6mm 默认 A4 → 回退区域分页 4 页 + 封面 + BOM = 6 页 */
  await pdfCase('04-104-fallback-a4.pdf', ctx104({ title: '2.6mm 104 板 · 1:1 回退分页', sourceDataUrl: sourceUrl, sourceName: 'sunset-source.png', owned: { A1: 300, C5: 900, F5: 200 } }), base, '104 板 A4 回退区域分页');

  /* 5) 竖长板 49×69 → 自动横版 3 页 + 封面 + BOM = 5 页 */
  await pdfCase('05-49x69-landscape.pdf', landscapeCtx, base, '竖长板自动横版');

  /* 6) 80×80 A3 按区域分页 4 页 → 6 页 */
  await pdfCase('06-80-a3-area.pdf', a3Ctx, { ...base, paper: 'a3', boardPaging: false }, '80×80 A3 区域分页');

  /* 7) free 40×40 溢出 29 板 → 4 页 + 封面 + BOM = 6 页 */
  await pdfCase('07-free40-boardpaging.pdf', freeCtx, base, 'free40 按板分页');

  /* ---------- PNG ---------- */
  async function pngCase(file: string, ctx: Parameters<typeof renderPatternPng>[0], opts: PngOptions, note: string): Promise<void> {
    const plan = planPngOutput(ctx, opts);
    const t0 = performance.now();
    const blob = await renderPatternPng(ctx, opts);
    const ms = Math.round(performance.now() - t0);
    const up = await upload(file, blob);
    outputs.push({ name: file, bytes: up.bytes, ms, note: `${note} · ${plan.width}×${plan.height}px · ${plan.cellPx}px/格${plan.scaled ? '（自动缩放）' : ''}` });
    checks[`png:${file}`] = { width: plan.width, height: plan.height, cellPx: plan.cellPx, scaled: plan.scaled, warnings: plan.warnings, bytes: up.bytes, ms };
  }

  await pngCase('annotated-fit29.png', ownedCtx, { ...DEFAULT_PNG_OPTIONS, cellPx: 48 }, '标注图 fit29（含图例/BOM/备料）');
  await pngCase('blocks-fit29.png', ownedCtx, { ...DEFAULT_BLOCKS_PNG_OPTIONS, cellPx: 48, showGrid: true, showBoardLines: true }, '纯色块 fit29');
  await pngCase('annotated-104.png', ctx104({ title: '104 板标注图', owned: { A1: 300 }, sourceDataUrl: sourceUrl }), { ...DEFAULT_PNG_OPTIONS, cellPx: 48 }, '标注图 104×104');
  await pngCase('annotated-49x69.png', landscapeCtx, { ...DEFAULT_PNG_OPTIONS, cellPx: 48 }, '标注图 49×69（内部板线）');
  await pngCase('hardware-fit29.png', ownedCtx, { ...DEFAULT_HARDWARE_PNG_OPTIONS, cellPx: 24 }, '硬件底图 fit29（24px，静区 2）');
  await pngCase('hardware-multi2.png', multiCtx, { ...DEFAULT_HARDWARE_PNG_OPTIONS, cellPx: 24 }, '硬件底图 multi2（58+4 格）');
  await pngCase('hardware-104.png', ctx104({ title: '104 硬件图', sourceDataUrl: sourceUrl }), { ...DEFAULT_HARDWARE_PNG_OPTIONS, cellPx: 32 }, '硬件底图 104（32px）');
  await pngCase('hardware-free40-matte.png', freeCtx, { ...DEFAULT_HARDWARE_PNG_OPTIONS, cellPx: 24, emptyCells: 'matte' }, '硬件底图 free40（哑光底）');

  /* ---------- SVG / 数据 / BLE / ZIP ---------- */
  const svgAnn = renderPatternSvg(ownedCtx, { ...DEFAULT_SVG_OPTIONS });
  await upload('pattern-annotated.svg', svgAnn);
  outputs.push({ name: 'pattern-annotated.svg', bytes: new Blob([svgAnn]).size, ms: 0, note: 'annotated SVG' });
  const svgBlocks = renderPatternSvg(multiCtx, { ...DEFAULT_BLOCKS_SVG_OPTIONS });
  await upload('blocks-multi2.svg', svgBlocks);
  outputs.push({ name: 'blocks-multi2.svg', bytes: new Blob([svgBlocks]).size, ms: 0, note: 'blocks SVG（多板板线）' });

  const bomCsv = buildBomCsv(ownedCtx);
  await upload('owned-bom.csv', bomCsv);
  outputs.push({ name: 'owned-bom.csv', bytes: new Blob([bomCsv]).size, ms: 0, note: 'BOM CSV（含已有/还差）' });
  const coordsCsv = buildCoordsCsv(ownedCtx);
  await upload('owned-coords.csv', coordsCsv);
  outputs.push({ name: 'owned-coords.csv', bytes: new Blob([coordsCsv]).size, ms: 0, note: '坐标 CSV' });
  const hwJson = stringifyHardwareJson(ownedCtx);
  await upload('owned-hardware.json', hwJson);
  outputs.push({ name: 'owned-hardware.json', bytes: new Blob([hwJson]).size, ms: 0, note: '硬件 JSON' });

  const ble = buildBlePackage(ownedCtx, { deviceWidth: 104, deviceHeight: 104, center: true });
  await upload('owned-ble.bin', new Blob([ble.bin as unknown as BlobPart], { type: 'application/octet-stream' }));
  outputs.push({ name: 'owned-ble.bin', bytes: ble.bin.length, ms: 0, note: `BLE ${ble.frames.length} 包` });
  await upload('owned-ble-manifest.json', `${JSON.stringify(ble.manifest, null, 2)}\n`);
  outputs.push({ name: 'owned-ble-manifest.json', bytes: 0, ms: 0, note: 'BLE manifest' });
  checks.ble = {
    frames: ble.frames.length,
    bytes: ble.bin.length,
    points: ble.manifest.points,
    maxPacket: Math.max(...ble.frames.map((f) => f.bytes.length)),
    offset: ble.manifest.offset,
  };

  const tZip = performance.now();
  const zipBlob = await buildHardwareZip(ownedCtx, { ...DEFAULT_HARDWARE_PNG_OPTIONS }, {
    deviceWidth: 104,
    deviceHeight: 104,
    center: true,
  });
  const zipMs = Math.round(performance.now() - tZip);
  const zipUp = await upload('owned-hardware.zip', zipBlob);
  outputs.push({ name: 'owned-hardware.zip', bytes: zipUp.bytes, ms: zipMs, note: '硬件 ZIP（含真实硬件 PNG + BLE）' });
  checks.zip = { bytes: zipUp.bytes, ms: zipMs };

  return { ok: true, outputs, checks };
}

window.__verify = async (): Promise<VerifyResult> => {
  try {
    const result = await run();
    const status = document.getElementById('status');
    if (status) status.textContent = `done: ${result.outputs.length} outputs`;
    return result;
  } catch (err) {
    const message = err instanceof Error ? `${err.message}\n${err.stack ?? ''}` : String(err);
    const status = document.getElementById('status');
    if (status) status.textContent = `error: ${message}`;
    return { ok: false, error: message, outputs: [], checks: {} };
  }
};
