// SPDX-License-Identifier: MIT
/**
 * Canvas / 浏览器环境工具（PNG 与 PDF 渲染共用）。
 *
 * 注意：只有真正调用 `renderPatternPng` / `buildPdf` 时才需要 DOM；
 * 计划 / 预估 / 数据 / SVG / BLE 等纯逻辑模块不依赖本文件。
 */

export const FONT_SERIF =
  '"Noto Serif SC", "Songti SC", "STSong", "SimSun", "Source Han Serif SC", serif';
export const FONT_SANS =
  '"Noto Sans SC", "PingFang SC", "Microsoft YaHei", "Segoe UI", "Helvetica Neue", Arial, sans-serif';
export const FONT_MONO =
  '"IBM Plex Mono", "Cascadia Code", Consolas, "SFMono-Regular", monospace';

export interface CanvasHandle {
  canvas: HTMLCanvasElement;
  ctx: CanvasRenderingContext2D;
  width: number;
  height: number;
}

export function canvasAvailable(): boolean {
  return typeof document !== 'undefined' && typeof document.createElement === 'function';
}

/** 创建 2D 画布；尺寸取整，非法尺寸或环境不支持时抛出中文 Error */
export function createCanvas2D(width: number, height: number): CanvasHandle {
  if (!canvasAvailable()) {
    throw new Error('当前环境不支持 Canvas 渲染（需要在浏览器中运行）。');
  }
  const w = Math.max(1, Math.round(width));
  const h = Math.max(1, Math.round(height));
  if (!Number.isFinite(w) || !Number.isFinite(h) || w > 32767 || h > 32767) {
    throw new Error(`画布尺寸过大（${w}×${h}），浏览器无法创建。`);
  }
  const canvas = document.createElement('canvas');
  canvas.width = w;
  canvas.height = h;
  const ctx = canvas.getContext('2d', { alpha: true });
  if (!ctx) {
    throw new Error('浏览器无法创建 2D 画布上下文，请更换浏览器或关闭内存占用过高的页面后重试。');
  }
  return { canvas, ctx, width: w, height: h };
}

/** 等待系统字体就绪（不阻塞太久；系统字体通常已可用） */
export async function awaitFontsReady(): Promise<void> {
  try {
    const fonts = typeof document !== 'undefined' ? document.fonts : undefined;
    if (fonts?.ready) await fonts.ready;
  } catch {
    /* 忽略：系统字体栈不依赖 WebFont 加载 */
  }
}

/** canvas → Blob（PNG/JPEG）；toBlob 不可用时回退 dataURL */
export async function canvasToBlob(
  canvas: HTMLCanvasElement,
  type = 'image/png',
  quality?: number,
): Promise<Blob> {
  if (typeof canvas.toBlob === 'function') {
    const blob = await new Promise<Blob | null>((resolve) => {
      try {
        canvas.toBlob((b) => resolve(b), type, quality);
      } catch {
        resolve(null);
      }
    });
    if (blob) return blob;
  }
  const dataUrl = canvas.toDataURL(type, quality);
  const res = await fetch(dataUrl);
  return res.blob();
}

export function canvasToDataUrl(canvas: HTMLCanvasElement, type: string, quality?: number): string {
  return canvas.toDataURL(type, quality);
}

/** 加载图片（data URL / blob URL / http URL）；失败返回 null，不抛错 */
export function loadImage(src: string): Promise<HTMLImageElement | null> {
  return new Promise((resolve) => {
    if (typeof Image === 'undefined' || !src) {
      resolve(null);
      return;
    }
    const img = new Image();
    let settled = false;
    const done = (value: HTMLImageElement | null) => {
      if (settled) return;
      settled = true;
      resolve(value);
    };
    img.onload = () => done(img);
    img.onerror = () => done(null);
    try {
      img.src = src;
    } catch {
      done(null);
    }
  });
}

/** 设置 canvas 字体（px 字号；family 传 FONT_SERIF / FONT_SANS） */
export function setFont(
  ctx: CanvasRenderingContext2D,
  px: number,
  weight: number | string = 400,
  family: string = FONT_SANS,
): void {
  ctx.font = `${weight} ${Math.max(1, px)}px ${family}`;
}

/** 圆角矩形路径（不填充/描边） */
export function roundedRectPath(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
): void {
  const radius = Math.max(0, Math.min(r, Math.abs(w) / 2, Math.abs(h) / 2));
  ctx.beginPath();
  ctx.moveTo(x + radius, y);
  ctx.lineTo(x + w - radius, y);
  ctx.arcTo(x + w, y, x + w, y + radius, radius);
  ctx.lineTo(x + w, y + h - radius);
  ctx.arcTo(x + w, y + h, x + w - radius, y + h, radius);
  ctx.lineTo(x + radius, y + h);
  ctx.arcTo(x, y + h, x, y + h - radius, radius);
  ctx.lineTo(x, y + radius);
  ctx.arcTo(x, y, x + radius, y, radius);
  ctx.closePath();
}

export function fillRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  fill: string,
): void {
  ctx.save();
  ctx.fillStyle = fill;
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.fill();
  ctx.restore();
}

export function strokeRoundedRect(
  ctx: CanvasRenderingContext2D,
  x: number,
  y: number,
  w: number,
  h: number,
  r: number,
  stroke: string,
  lineWidth = 1,
): void {
  ctx.save();
  ctx.strokeStyle = stroke;
  ctx.lineWidth = lineWidth;
  roundedRectPath(ctx, x, y, w, h, r);
  ctx.stroke();
  ctx.restore();
}

/** 实际测量文本宽度（需先设置 ctx.font） */
export function measureTextWidth(ctx: CanvasRenderingContext2D, text: string): number {
  return ctx.measureText(text).width;
}

/** 按实际宽度截断并加省略号（需先设置 ctx.font） */
export function truncateToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
): string {
  if (!text) return '';
  if (ctx.measureText(text).width <= maxWidth) return text;
  const ell = '…';
  const ellW = ctx.measureText(ell).width;
  if (ellW > maxWidth) return '';
  let lo = 0;
  let hi = text.length;
  while (lo < hi) {
    const mid = Math.ceil((lo + hi) / 2);
    const w = ctx.measureText(text.slice(0, mid)).width + ellW;
    if (w <= maxWidth) lo = mid;
    else hi = mid - 1;
  }
  return `${text.slice(0, lo)}${ell}`;
}

/**
 * 按实际宽度换行（中文逐字，英文尽量按空格/连字符断行）；最多 maxLines 行，
 * 超出时最后一行加省略号。需先设置 ctx.font。
 */
export function wrapTextToWidth(
  ctx: CanvasRenderingContext2D,
  text: string,
  maxWidth: number,
  maxLines = 2,
): string[] {
  const limit = Math.max(1, maxLines);
  const paragraphs = String(text ?? '').split(/\r?\n/);
  const lines: string[] = [];
  for (const para of paragraphs) {
    if (lines.length >= limit) break;
    if (!para) {
      lines.push('');
      continue;
    }
    const chars = Array.from(para);
    let i = 0;
    while (i < chars.length && lines.length < limit) {
      let j = i;
      let w = 0;
      let lastBreak = -1;
      while (j < chars.length) {
        const cw = ctx.measureText(chars[j]).width;
        if (w + cw > maxWidth && j > i) break;
        w += cw;
        if (chars[j] === ' ' || chars[j] === '-' || chars[j] === '–' || chars[j] === '—') {
          lastBreak = j + 1;
        }
        j++;
      }
      let end = j;
      let nextStart = j;
      if (j < chars.length && lastBreak > i && lastBreak - i >= Math.max(1, Math.floor((j - i) * 0.6))) {
        end = lastBreak;
        nextStart = lastBreak;
      }
      let line = chars.slice(i, end).join('').trimEnd();
      const remaining = nextStart < chars.length;
      if (lines.length === limit - 1 && remaining) {
        line = truncateToWidth(ctx, line + chars.slice(nextStart).join(''), maxWidth);
        lines.push(line);
        i = chars.length;
        break;
      }
      lines.push(line);
      i = nextStart;
      while (i < chars.length && chars[i] === ' ') i++;
    }
  }
  return lines.length ? lines : [''];
}
