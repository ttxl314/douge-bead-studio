// SPDX-License-Identifier: MIT
/**
 * 图片加载：把任意浏览器可解码的图片（PNG/JPG/WebP/GIF/BMP/SVG/AVIF 等）
 * 规范化为工作用 Image + 可存入工程的 data URL。
 * HEIC/TIFF 等浏览器不支持的格式会给出中文提示。
 */
import type { SourceImageData } from '../types';

export interface LoadedSource {
  info: SourceImageData;
  image: HTMLImageElement;
  /** 每次加载唯一，用于触发生成 */
  uid: number;
}

const MAX_STORED_SIDE = 1600;
let uidCounter = 1;

function nextUid(): number {
  return uidCounter++;
}

function loadImageElement(src: string): Promise<HTMLImageElement> {
  return new Promise((resolve, reject) => {
    const img = new Image();
    img.decoding = 'async';
    img.onload = () => resolve(img);
    img.onerror = () =>
      reject(
        new Error(
          '图片解码失败：请确认文件是常见的 PNG / JPG / WebP / GIF / BMP / SVG / AVIF；HEIC、TIFF 等格式请先转换为 JPG 或 PNG。',
        ),
      );
    img.src = src;
  });
}

function dataUrlMime(dataUrl: string): string {
  const m = /^data:([^;,]+)/.exec(dataUrl);
  return m ? m[1].toLowerCase() : '';
}

function makeCanvas(w: number, h: number): HTMLCanvasElement {
  const c = document.createElement('canvas');
  c.width = Math.max(1, Math.round(w));
  c.height = Math.max(1, Math.round(h));
  return c;
}

/**
 * 把图片压到最长边 1600px，并生成适合工程保存的 data URL：
 * 有透明度 → PNG；否则 → JPEG q0.9。
 */
async function normalizeImage(img: HTMLImageElement): Promise<{ dataUrl: string; image: HTMLImageElement; width: number; height: number }> {
  let sw = img.naturalWidth || img.width || 0;
  let sh = img.naturalHeight || img.height || 0;
  if (!sw || !sh) {
    // 某些 SVG 未声明宽高：按 1000×1000 画布兜底
    sw = 1000;
    sh = 1000;
  }
  const scale = Math.min(1, MAX_STORED_SIDE / Math.max(sw, sh));
  const cw = Math.max(1, Math.round(sw * scale));
  const ch = Math.max(1, Math.round(sh * scale));
  const canvas = makeCanvas(cw, ch);
  const ctx = canvas.getContext('2d');
  if (!ctx) throw new Error('无法创建画布，请使用较新的 Chrome / Edge / Firefox。');
  ctx.imageSmoothingEnabled = true;
  ctx.imageSmoothingQuality = 'high';
  ctx.drawImage(img, 0, 0, cw, ch);
  // 判断是否存在透明像素
  let hasAlpha = false;
  const probe = makeCanvas(Math.min(64, cw), Math.min(64, ch));
  const pctx = probe.getContext('2d', { willReadFrequently: true });
  if (pctx) {
    pctx.drawImage(canvas, 0, 0, probe.width, probe.height);
    const d = pctx.getImageData(0, 0, probe.width, probe.height).data;
    for (let i = 3; i < d.length; i += 4) {
      if (d[i] < 250) {
        hasAlpha = true;
        break;
      }
    }
  }
  let dataUrl: string;
  try {
    dataUrl = hasAlpha ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.9);
  } catch {
    dataUrl = canvas.toDataURL('image/png');
  }
  const image = await loadImageElement(dataUrl);
  return { dataUrl, image, width: cw, height: ch };
}

/** 从用户文件加载并规范化（拖拽、选择、粘贴都走这里） */
export async function loadSourceFromFile(file: File): Promise<LoadedSource> {
  const looksImage =
    (file.type && file.type.startsWith('image/')) ||
    /\.(png|jpe?g|webp|gif|bmp|svg|avif|ico|heic|heif|tiff?)$/i.test(file.name || '');
  if (!looksImage) {
    throw new Error('这不是一张图片。请选择 PNG / JPG / WebP / GIF / BMP / SVG / AVIF 等图片文件。');
  }
  const isHeic = /heic|heif/i.test(file.type || '') || /\.(heic|heif)$/i.test(file.name || '');
  if (isHeic) {
    throw new Error('当前浏览器不支持直接读取 HEIC/HEIF：请在手机或系统相册里先转为 JPG / PNG，再导入。');
  }
  const url = URL.createObjectURL(file);
  try {
    let img: HTMLImageElement;
    try {
      img = await loadImageElement(url);
    } catch {
      throw new Error(
        '图片解码失败：请确认格式是 PNG / JPG / WebP / GIF / BMP / SVG / AVIF；HEIC、TIFF 等请先转换后再导入。',
      );
    }
    const norm = await normalizeImage(img);
    return {
      info: {
        name: file.name || '未命名图片',
        width: norm.width,
        height: norm.height,
        dataUrl: norm.dataUrl,
      },
      image: norm.image,
      uid: nextUid(),
    };
  } finally {
    URL.revokeObjectURL(url);
  }
}

/** 从 URL / data URL 加载（内置示例、工程恢复） */
export async function loadSourceFromUrl(url: string, name: string): Promise<LoadedSource> {
  const img = await loadImageElement(url);
  let sw = img.naturalWidth || img.width || 0;
  let sh = img.naturalHeight || img.height || 0;
  if (!sw || !sh) {
    sw = 1000;
    sh = 1000;
  }
  return {
    info: {
      name,
      width: sw,
      height: sh,
      dataUrl: url.startsWith('data:') ? url : await toDataUrl(img),
    },
    image: img,
    uid: nextUid(),
  };
}

async function toDataUrl(img: HTMLImageElement): Promise<string> {
  const w = img.naturalWidth || 1000;
  const h = img.naturalHeight || 1000;
  const scale = Math.min(1, MAX_STORED_SIDE / Math.max(w, h));
  const c = makeCanvas(w * scale, h * scale);
  const ctx = c.getContext('2d');
  if (!ctx) throw new Error('无法生成图片缩略数据。');
  ctx.drawImage(img, 0, 0, c.width, c.height);
  return c.toDataURL(dataUrlMime(img.src) === 'image/png' ? 'image/png' : 'image/jpeg', 0.9);
}

/** 从剪贴板事件里找第一张图片 */
export function imageFileFromClipboard(e: ClipboardEvent): File | null {
  const items = e.clipboardData?.items;
  if (!items) return null;
  for (const item of items) {
    if (item.kind === 'file' && item.type.startsWith('image/')) {
      const f = item.getAsFile();
      if (f) return f;
    }
  }
  return null;
}

export function humanFileSize(bytes: number): string {
  if (bytes < 1024) return `${bytes} B`;
  if (bytes < 1024 * 1024) return `${(bytes / 1024).toFixed(0)} KB`;
  return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
}
