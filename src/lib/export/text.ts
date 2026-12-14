// SPDX-License-Identifier: MIT
/**
 * 纯文本尺寸估算（不依赖 Canvas / DOM）。
 *
 * 用于 PNG 排版预算与尺寸预估：在 node 测试、弹窗实时预估与浏览器实际绘制之间
 * 保持同一套确定性布局。估算偏保守（略大于真实字宽），因此按估算换行/截断后，
 * 实际绘制不会溢出。
 */

/** 单字符宽度系数（相对字号，单位 em） */
function charFactor(ch: string): number {
  const code = ch.codePointAt(0) ?? 0;
  if (code >= 0x2e80) return 1.0; // CJK 汉字、假名、全角标点
  if (ch === ' ') return 0.33;
  if (ch >= 'A' && ch <= 'Z') return 0.68;
  if (ch >= '0' && ch <= '9') return 0.6;
  if (ch >= 'a' && ch <= 'z') return 0.56;
  if ('.,:;\'!|`'.includes(ch)) return 0.33;
  if ('-–—'.includes(ch)) return 0.45;
  return 0.62;
}

export interface EstimateTextOptions {
  bold?: boolean;
}

/** 估算文本宽度（px）。偏保守，含 3% 余量。 */
export function estimateTextWidth(
  text: string,
  fontPx: number,
  opts: EstimateTextOptions = {},
): number {
  if (!text) return 0;
  let units = 0;
  for (const ch of text) units += charFactor(ch);
  const bold = opts.bold ? 1.05 : 1;
  return Math.ceil(units * fontPx * bold * 1.03);
}

/** 估算单个字符的宽度（px） */
export function estimateCharWidth(ch: string, fontPx: number, opts: EstimateTextOptions = {}): number {
  const bold = opts.bold ? 1.05 : 1;
  return charFactor(ch) * fontPx * bold * 1.03;
}

/** 按估算宽度截断并加省略号（保证结果宽度 ≤ maxWidth） */
export function truncateByEstimate(
  text: string,
  fontPx: number,
  maxWidth: number,
  opts: EstimateTextOptions = {},
): string {
  if (!text) return '';
  if (estimateTextWidth(text, fontPx, opts) <= maxWidth) return text;
  const ellipsis = '…';
  const ellW = estimateTextWidth(ellipsis, fontPx, opts);
  if (ellW > maxWidth) return '';
  let out = '';
  let w = 0;
  for (const ch of text) {
    const cw = estimateTextWidth(ch, fontPx, opts);
    if (w + cw + ellW > maxWidth) break;
    out += ch;
    w += cw;
  }
  return out ? `${out}${ellipsis}` : ellipsis;
}

/**
 * 按估算宽度换行；最多 maxLines 行，超出时最后一行加省略号。
 * 中文逐字换行，英文尽量在空格/连字符处断行。
 */
export function wrapByEstimate(
  text: string,
  fontPx: number,
  maxWidth: number,
  maxLines = 2,
  opts: EstimateTextOptions = {},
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
        const cw = estimateCharWidth(chars[j], fontPx, opts);
        if (w + cw > maxWidth && j > i) break;
        w += cw;
        if (chars[j] === ' ' || chars[j] === '-' || chars[j] === '–' || chars[j] === '—') {
          lastBreak = j + 1;
        }
        j++;
      }
      let end = j;
      let nextStart = j;
      if (j < chars.length && lastBreak > i) {
        // 只在断点不至于让当前行过短时，才按单词边界断开
        if (lastBreak - i >= Math.max(1, Math.floor((j - i) * 0.6))) {
          end = lastBreak;
          nextStart = lastBreak;
        }
      }
      let line = chars.slice(i, end).join('').trimEnd();
      const remaining = nextStart < chars.length;
      if (lines.length === limit - 1 && remaining) {
        const merged = line + chars.slice(nextStart).join('');
        line = truncateByEstimate(merged, fontPx, maxWidth, opts);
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
