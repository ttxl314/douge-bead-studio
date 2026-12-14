// SPDX-License-Identifier: MIT
import { useEffect, useMemo, useRef, useState } from 'react';
import type {
  BoardPreset,
  HoverCellInfo,
  Palette,
  Pattern,
  PreviewMode,
  Tool,
} from '../types';
import { readableTextColor } from '../lib/color';
import { colorMap } from '../lib/pattern';

interface PatternCanvasProps {
  pattern: Pattern;
  palette: Palette;
  board: BoardPreset;
  previewMode: PreviewMode;
  zoom: number;
  showGrid: boolean;
  highlightCode: string | null;
  activeColor: string | null;
  tool: Tool;
  onBeginEdit: () => void;
  onPaint: (row: number, col: number, code: string | null) => void;
  onFill: (row: number, col: number, code: string) => void;
  onEndEdit: () => void;
  onPickColor: (code: string) => void;
  onRequestColor: () => void;
  onHover: (info: HoverCellInfo | null) => void;
}

const EMPTY_CELL = '#FBF8F2';
const BEAD_BG = '#E8E1D3';
const TAU = Math.PI * 2;
const CODE_MIN_CELL = 18;

function clamp(v: number, lo: number, hi: number): number {
  return v < lo ? lo : v > hi ? hi : v;
}

function drawCode(
  ctx: CanvasRenderingContext2D,
  code: string,
  cx: number,
  cy: number,
  cellPx: number,
  hex: string,
): void {
  const base = Math.max(8, Math.min(14, Math.floor(cellPx * 0.38)));
  let font = base;
  const est = code.length * base * 0.63;
  if (est > cellPx - 5) font = Math.floor((cellPx - 5) / (code.length * 0.63));
  if (font < 6) return;
  ctx.font = `700 ${font}px "IBM Plex Mono", "Cascadia Code", Consolas, "Microsoft YaHei", monospace`;
  ctx.fillStyle = readableTextColor(hex);
  ctx.textAlign = 'center';
  ctx.textBaseline = 'middle';
  ctx.fillText(code, cx, cy + (font <= 8 ? 0.5 : 0));
}

export function PatternCanvas({
  pattern,
  palette,
  board,
  previewMode,
  zoom,
  showGrid,
  highlightCode,
  activeColor,
  tool,
  onBeginEdit,
  onPaint,
  onFill,
  onEndEdit,
  onPickColor,
  onRequestColor,
  onHover,
}: PatternCanvasProps) {
  const scrollRef = useRef<HTMLDivElement>(null);
  const baseRef = useRef<HTMLCanvasElement>(null);
  const overlayRef = useRef<HTMLCanvasElement>(null);
  const drawingRef = useRef(false);
  const lastIndexRef = useRef(-1);
  const hoverKeyRef = useRef<string>('');
  const [fitCell, setFitCell] = useState(14);
  const [hover, setHover] = useState<HoverCellInfo | null>(null);

  const colorByCode = useMemo(() => colorMap(palette), [palette]);
  const W = pattern.width;
  const H = pattern.height;
  const cellPx = clamp(Math.round(fitCell * zoom), 2, 80);
  const cssW = W * cellPx;
  const cssH = H * cellPx;
  const dpr = typeof window !== 'undefined' ? Math.min(2, window.devicePixelRatio || 1) : 1;

  // 适配容器：计算 1× 时的格子像素
  useEffect(() => {
    const el = scrollRef.current;
    if (!el) return;
    const recompute = () => {
      // 按 .canvas-inner 的实际内边距计算（桌面/手机 padding 不同），底部留白已为浮动工具条让位。
      const inner = el.firstElementChild instanceof HTMLElement ? el.firstElementChild : null;
      const cs = inner ? getComputedStyle(inner) : null;
      const padX = cs ? parseFloat(cs.paddingLeft) + parseFloat(cs.paddingRight) : 48;
      const padY = cs ? parseFloat(cs.paddingTop) + parseFloat(cs.paddingBottom) : 102;
      const availW = el.clientWidth - padX - 2;
      const availH = el.clientHeight - padY - 8;
      if (availW <= 0 || availH <= 0) return;
      const next = clamp(Math.floor(Math.min(availW / W, availH / H)), 2, 48);
      setFitCell((prev) => (prev === next ? prev : next));
    };
    recompute();
    const ro = new ResizeObserver(recompute);
    ro.observe(el);
    return () => ro.disconnect();
  }, [W, H]);

  // 切换图纸尺寸时清空悬停
  useEffect(() => {
    setHover(null);
    hoverKeyRef.current = '';
    onHover(null);
    drawingRef.current = false;
    lastIndexRef.current = -1;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [W, H, pattern.paletteId]);

  // 绘制底图
  useEffect(() => {
    const canvas = baseRef.current;
    const overlay = overlayRef.current;
    if (!canvas || !overlay) return;
    const pixelW = Math.max(1, Math.round(cssW * dpr));
    const pixelH = Math.max(1, Math.round(cssH * dpr));
    for (const c of [canvas, overlay]) {
      c.width = pixelW;
      c.height = pixelH;
      c.style.width = `${cssW}px`;
      c.style.height = `${cssH}px`;
    }
    const ctx = canvas.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.imageSmoothingEnabled = false;
    ctx.clearRect(0, 0, cssW, cssH);

    const cells = pattern.cells;

    if (previewMode === 'pattern' || previewMode === 'blocks') {
      ctx.fillStyle = previewMode === 'pattern' ? EMPTY_CELL : '#F8F3E9';
      ctx.fillRect(0, 0, cssW, cssH);

      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const idx = r * W + c;
          const code = cells[idx];
          const x = c * cellPx;
          const y = r * cellPx;
          if (code != null) {
            const col = colorByCode.get(code);
            const hex = col?.hex ?? '#CCCCCC';
            const dim = !!highlightCode && code !== highlightCode;
            ctx.globalAlpha = dim ? 0.17 : 1;
            ctx.fillStyle = hex;
            ctx.fillRect(x, y, cellPx, cellPx);
            ctx.globalAlpha = 1;
            if (previewMode === 'pattern' && !dim && cellPx >= CODE_MIN_CELL) {
              drawCode(ctx, code, x + cellPx / 2, y + cellPx / 2, cellPx, hex);
            }
          } else {
            ctx.fillStyle = previewMode === 'pattern' ? EMPTY_CELL : '#F8F3E9';
            ctx.fillRect(x, y, cellPx, cellPx);
            if (cellPx >= 6) {
              ctx.fillStyle = 'rgba(35,31,26,0.12)';
              ctx.beginPath();
              ctx.arc(x + cellPx / 2, y + cellPx / 2, Math.max(0.7, cellPx * 0.05), 0, TAU);
              ctx.fill();
            }
          }
        }
      }

      if (showGrid && cellPx >= 6) {
        ctx.fillStyle = 'rgba(35,31,26,0.10)';
        for (let c = 1; c < W; c++) ctx.fillRect(c * cellPx, 0, 1, cssH);
        for (let r = 1; r < H; r++) ctx.fillRect(0, r * cellPx, cssW, 1);
      }
    } else {
      // 成品模拟：圆豆 + 钉板
      ctx.fillStyle = BEAD_BG;
      ctx.fillRect(0, 0, cssW, cssH);

      // 板面轻微纹理
      if (cellPx >= 8) {
        ctx.fillStyle = 'rgba(255,255,255,0.22)';
        for (let r = 0; r < H; r++) {
          for (let c = 0; c < W; c++) {
            if ((r + c) % 2 === 0) ctx.fillRect(c * cellPx, r * cellPx, cellPx, cellPx);
          }
        }
      }

      for (let r = 0; r < H; r++) {
        for (let c = 0; c < W; c++) {
          const idx = r * W + c;
          const code = cells[idx];
          const cx = c * cellPx + cellPx / 2;
          const cy = r * cellPx + cellPx / 2;
          if (code == null) {
            // 空钉位
            if (cellPx >= 4) {
              ctx.fillStyle = 'rgba(35,31,26,0.13)';
              ctx.beginPath();
              ctx.arc(cx, cy, Math.max(0.8, cellPx * 0.075), 0, TAU);
              ctx.fill();
            }
            continue;
          }
          const col = colorByCode.get(code);
          const hex = col?.hex ?? '#CCCCCC';
          const dim = !!highlightCode && code !== highlightCode;
          const rad = Math.max(1.3, cellPx * 0.43);
          ctx.globalAlpha = dim ? 0.16 : 1;
          if (cellPx >= 7) {
            ctx.fillStyle = 'rgba(35,31,26,0.20)';
            ctx.beginPath();
            ctx.arc(cx + rad * 0.1, cy + rad * 0.18, rad, 0, TAU);
            ctx.fill();
          }
          ctx.fillStyle = hex;
          ctx.beginPath();
          ctx.arc(cx, cy, rad, 0, TAU);
          ctx.fill();
          if (cellPx >= 8) {
            ctx.fillStyle = 'rgba(255,255,255,0.20)';
            ctx.beginPath();
            ctx.arc(cx - rad * 0.24, cy - rad * 0.27, rad * 0.58, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.62)';
            ctx.beginPath();
            ctx.arc(cx - rad * 0.32, cy - rad * 0.36, Math.max(0.6, rad * 0.17), 0, TAU);
            ctx.fill();
            // 豆孔
            ctx.fillStyle = 'rgba(28,23,18,0.28)';
            ctx.beginPath();
            ctx.arc(cx, cy, rad * 0.24, 0, TAU);
            ctx.fill();
            ctx.fillStyle = 'rgba(255,255,255,0.20)';
            ctx.beginPath();
            ctx.arc(cx - rad * 0.06, cy - rad * 0.06, rad * 0.11, 0, TAU);
            ctx.fill();
          }
          ctx.globalAlpha = 1;
        }
      }
    }

    // 板界线
    if (cellPx >= 4) {
      const drawV = (x: number) => {
        ctx.fillStyle = 'rgba(255,253,248,0.82)';
        ctx.fillRect(Math.round(x) - 2, 0, 4, cssH);
        ctx.fillStyle = 'rgba(35,31,26,0.66)';
        ctx.fillRect(Math.round(x) - 1, 0, 2, cssH);
      };
      const drawH = (y: number) => {
        ctx.fillStyle = 'rgba(255,253,248,0.82)';
        ctx.fillRect(0, Math.round(y) - 2, cssW, 4);
        ctx.fillStyle = 'rgba(35,31,26,0.66)';
        ctx.fillRect(0, Math.round(y) - 1, cssW, 2);
      };
      for (let c = board.cols; c < W; c += board.cols) drawV(c * cellPx);
      for (let r = board.rows; r < H; r += board.rows) drawH(r * cellPx);
    }
  }, [pattern, palette, colorByCode, previewMode, cellPx, cssW, cssH, showGrid, highlightCode, board, dpr]);

  // 悬停描边（单独一层，避免鼠标移动时重绘整张图）
  useEffect(() => {
    const overlay = overlayRef.current;
    if (!overlay) return;
    const ctx = overlay.getContext('2d');
    if (!ctx) return;
    ctx.setTransform(dpr, 0, 0, dpr, 0, 0);
    ctx.clearRect(0, 0, cssW, cssH);
    if (!hover) return;
    if (hover.row < 0 || hover.row >= H || hover.col < 0 || hover.col >= W) return;
    const x = hover.col * cellPx;
    const y = hover.row * cellPx;
    ctx.strokeStyle = '#231F1A';
    ctx.lineWidth = Math.max(1.5, Math.min(3, cellPx * 0.12));
    ctx.strokeRect(x + 1, y + 1, Math.max(1, cellPx - 2), Math.max(1, cellPx - 2));
    ctx.strokeStyle = 'rgba(255,253,248,0.95)';
    ctx.lineWidth = 1;
    ctx.strokeRect(x + 0.5, y + 0.5, cellPx - 1, cellPx - 1);
  }, [hover, cellPx, cssW, cssH, dpr, H, W]);

  const cellAt = (clientX: number, clientY: number): { row: number; col: number; code: string | null } | null => {
    const canvas = baseRef.current;
    if (!canvas) return null;
    const rect = canvas.getBoundingClientRect();
    if (rect.width <= 0 || rect.height <= 0) return null;
    const col = Math.floor(((clientX - rect.left) / rect.width) * W);
    const row = Math.floor(((clientY - rect.top) / rect.height) * H);
    if (col < 0 || col >= W || row < 0 || row >= H) return null;
    return { row, col, code: pattern.cells[row * W + col] ?? null };
  };

  const updateHover = (next: HoverCellInfo | null) => {
    const key = next ? `${next.row}:${next.col}:${next.code ?? ''}` : '';
    if (key === hoverKeyRef.current) return;
    hoverKeyRef.current = key;
    setHover(next);
    onHover(next);
  };

  const hoverFromCell = (row: number, col: number, code: string | null): HoverCellInfo => {
    const color = code != null ? (colorByCode.get(code) ?? null) : null;
    return { row, col, code, color };
  };

  const applyPaint = (row: number, col: number) => {
    const idx = row * W + col;
    if (lastIndexRef.current === idx) return;
    lastIndexRef.current = idx;
    if (tool === 'eraser') onPaint(row, col, null);
    else if (tool === 'brush' && activeColor) onPaint(row, col, activeColor);
  };

  const handlePointerDown = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (e.button !== 0) return;
    const cell = cellAt(e.clientX, e.clientY);
    if (!cell) return;
    if (tool === 'eyedropper') {
      if (cell.code != null) onPickColor(cell.code);
      return;
    }
    if (tool === 'fill') {
      if (!activeColor) {
        onRequestColor();
        return;
      }
      onFill(cell.row, cell.col, activeColor);
      return;
    }
    if (tool === 'browse') return;
    if (tool === 'brush' && !activeColor) {
      onRequestColor();
      return;
    }
    e.preventDefault();
    drawingRef.current = true;
    lastIndexRef.current = -1;
    onBeginEdit();
    applyPaint(cell.row, cell.col);
    try {
      e.currentTarget.setPointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
  };

  const handlePointerMove = (e: React.PointerEvent<HTMLCanvasElement>) => {
    const cell = cellAt(e.clientX, e.clientY);
    if (cell) updateHover(hoverFromCell(cell.row, cell.col, cell.code));
    else updateHover(null);
    if (drawingRef.current && cell) applyPaint(cell.row, cell.col);
  };

  const endDrawing = (e: React.PointerEvent<HTMLCanvasElement>) => {
    if (!drawingRef.current) return;
    drawingRef.current = false;
    lastIndexRef.current = -1;
    onEndEdit();
    try {
      if (e.currentTarget.hasPointerCapture(e.pointerId)) e.currentTarget.releasePointerCapture(e.pointerId);
    } catch {
      /* 忽略 */
    }
  };

  const handlePointerLeave = () => {
    if (!drawingRef.current) updateHover(null);
  };

  const handleContextMenu = (e: React.MouseEvent<HTMLCanvasElement>) => {
    e.preventDefault();
    const cell = cellAt(e.clientX, e.clientY);
    if (cell?.code != null) onPickColor(cell.code);
  };

  const cursor = tool === 'browse' ? 'default' : tool === 'eyedropper' ? 'copy' : 'crosshair';
  const beads = useMemo(() => {
    let n = 0;
    for (const c of pattern.cells) if (c != null) n++;
    return n;
  }, [pattern.cells]);

  return (
    <div className="canvas-scroll" ref={scrollRef}>
      <div className="canvas-inner">
        <div className="canvas-paper">
          <canvas
            ref={baseRef}
            className="pattern-canvas"
            style={{ cursor, touchAction: tool === 'browse' ? 'pan-x pan-y' : 'none' }}
            role="img"
            aria-label={`拼豆图纸 ${W}×${H} 格，共 ${beads} 颗豆。可用手指、鼠标或触控笔逐格编辑，右键取色；浏览模式下可拖动平移缩放后的画布。`}
            onPointerDown={handlePointerDown}
            onPointerMove={handlePointerMove}
            onPointerUp={endDrawing}
            onPointerCancel={endDrawing}
            onPointerLeave={handlePointerLeave}
            onContextMenu={handleContextMenu}
          />
          <canvas ref={overlayRef} className="pattern-canvas-overlay" aria-hidden="true" />
        </div>
      </div>
    </div>
  );
}
