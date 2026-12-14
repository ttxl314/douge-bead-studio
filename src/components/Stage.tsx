// SPDX-License-Identifier: MIT
import { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ChevronLeft,
  ChevronRight,
  Circle,
  Eraser,
  Grid3X3,
  LayoutGrid,
  LoaderCircle,
  Maximize2,
  MousePointer2,
  PaintBucket,
  Paintbrush,
  Pipette,
  Redo2,
  Undo2,
  X,
  ZoomIn,
  ZoomOut,
} from 'lucide-react';
import type {
  BoardPlacement,
  BoardPreset,
  HoverCellInfo,
  Palette,
  Pattern,
  PatternStats,
  PreviewMode,
  Tool,
} from '../types';
import { formatMm } from '../lib/layout';
import { PatternCanvas } from './PatternCanvas';

interface StageProps {
  pattern: Pattern | null;
  palette: Palette | null;
  board: BoardPreset;
  placement: BoardPlacement | null;
  stats: PatternStats | null;
  previewMode: PreviewMode;
  onPreviewModeChange: (m: PreviewMode) => void;
  showGrid: boolean;
  onShowGridChange: (v: boolean) => void;
  highlightCode: string | null;
  activeColor: string | null;
  tool: Tool;
  onToolChange: (t: Tool) => void;
  onSelectBrush: () => void;
  onPickColor: (code: string) => void;
  onSelectHighlight: (code: string | null) => void;
  onBeginEdit: () => void;
  onPaint: (row: number, col: number, code: string | null) => void;
  onFill: (row: number, col: number, code: string) => void;
  onEndEdit: () => void;
  onUndo: () => void;
  onRedo: () => void;
  canUndo: boolean;
  canRedo: boolean;
  generating: boolean;
  imageLoading: boolean;
  error: string | null;
  warnings: string[];
  onRetry: () => void;
  onRequestColor: () => void;
  edited?: boolean;
}

const TOOLS: Array<{ id: Tool; label: string; hint: string; icon: typeof MousePointer2 }> = [
  { id: 'browse', label: '浏览', hint: '浏览（V）', icon: MousePointer2 },
  { id: 'brush', label: '画笔', hint: '画笔（B）· 按住拖动上色', icon: Paintbrush },
  { id: 'eraser', label: '橡皮', hint: '橡皮（E）· 按住拖动擦除', icon: Eraser },
  { id: 'fill', label: '填充', hint: '填充（F）· 点击连通同色 / 空白区域', icon: PaintBucket },
  { id: 'eyedropper', label: '吸管', hint: '吸管（I）· 点击格子取色', icon: Pipette },
];

export function Stage({
  pattern,
  palette,
  board,
  placement,
  stats,
  previewMode,
  onPreviewModeChange,
  showGrid,
  onShowGridChange,
  highlightCode,
  activeColor,
  tool,
  onToolChange,
  onSelectBrush,
  onPickColor,
  onSelectHighlight,
  onBeginEdit,
  onPaint,
  onFill,
  onEndEdit,
  onUndo,
  onRedo,
  canUndo,
  canRedo,
  generating,
  imageLoading,
  error,
  warnings,
  onRetry,
  onRequestColor,
  edited,
}: StageProps) {
  const [zoom, setZoom] = useState(1);
  const [hover, setHover] = useState<HoverCellInfo | null>(null);

  useEffect(() => {
    setZoom(1);
  }, [pattern?.width, pattern?.height, pattern?.paletteId]);

  const colorByCode = useMemo(() => {
    const map = new Map<string, { hex: string; name: string; code: string }>();
    if (palette) for (const c of palette.colors) map.set(c.code, { hex: c.hex, name: c.name, code: c.code });
    return map;
  }, [palette]);

  const countByCode = useMemo(() => {
    const map = new Map<string, number>();
    if (stats) for (const u of stats.usedColors) map.set(u.color.code, u.count);
    return map;
  }, [stats]);

  const activeMeta = activeColor ? colorByCode.get(activeColor) : null;
  const usedList = stats?.usedColors ?? [];
  const focusIndex = highlightCode ? usedList.findIndex((u) => u.color.code === highlightCode) : -1;
  const focus = focusIndex >= 0 ? usedList[focusIndex] : null;

  const stepFocus = (dir: number) => {
    if (usedList.length === 0) return;
    const next = (Math.max(0, focusIndex) + dir + usedList.length) % usedList.length;
    onSelectHighlight(usedList[next].color.code);
  };

  const zoomBy = (factor: number) => {
    setZoom((z) => Math.min(6, Math.max(1, Math.round(z * factor * 100) / 100)));
  };

  const hoverInfo = hover ? (
    hover.code ? (
      <>
        <span
          className="status-swatch"
          style={{ background: hover.color?.hex ?? '#ccc' }}
          aria-hidden="true"
        />
        <span>
          第 {hover.row + 1} 行 · 第 {hover.col + 1} 列 ·{' '}
          <strong style={{ fontFamily: 'var(--font-mono)' }}>{hover.code}</strong>
          {hover.color && hover.color.name !== hover.code ? ` ${hover.color.name}` : ''} ·{' '}
          {countByCode.get(hover.code) ?? 0} 颗
        </span>
      </>
    ) : (
      <span>
        第 {hover.row + 1} 行 · 第 {hover.col + 1} 列 · 空白格（不摆豆）
      </span>
    )
  ) : null;

  const toolHint =
    tool === 'brush'
      ? '按住拖动逐格上色；右键可随时取色'
      : tool === 'eraser'
        ? '按住拖动把格子擦成空白'
        : tool === 'fill'
          ? '点击一格，把四邻连通的同色或空白区域填成当前画笔色'
        : tool === 'eyedropper'
          ? '点击任意格子，取它的色号作画笔'
          : '点击右侧色号可聚焦；切换画笔可逐格精修';

  const physical = placement
    ? `${formatMm(placement.patternWidthMm)} × ${formatMm(placement.patternHeightMm)}`
    : '';
  const fitNote =
    placement && placement.mode === 'fit' && placement.margin > 0
      ? `板内留边 ${placement.margin} 格`
      : '';

  return (
    <section className="stage" aria-label="图纸预览与编辑">
      <div className="stage-topbar">
        <div className="segmented stage-modes" role="tablist" aria-label="预览模式">
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'pattern'}
            className={previewMode === 'pattern' ? 'on' : ''}
            onClick={() => onPreviewModeChange('pattern')}
          >
            <LayoutGrid size={14} /> 图纸
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'blocks'}
            className={previewMode === 'blocks' ? 'on' : ''}
            onClick={() => onPreviewModeChange('blocks')}
          >
            <Grid3X3 size={14} /> 色块
          </button>
          <button
            type="button"
            role="tab"
            aria-selected={previewMode === 'beads'}
            className={previewMode === 'beads' ? 'on' : ''}
            onClick={() => onPreviewModeChange('beads')}
          >
            <Circle size={14} /> 成品
          </button>
        </div>
        <div className="stage-top-actions">
          <button
            type="button"
            className={`chip-btn ${showGrid ? 'on' : ''}`}
            onClick={() => onShowGridChange(!showGrid)}
            title="显示/隐藏网格线"
            aria-pressed={showGrid}
          >
            <Grid3X3 size={14} /> 网格
          </button>
          <div className="zoom-group" role="group" aria-label="缩放">
            <button type="button" onClick={() => zoomBy(1 / 1.25)} disabled={zoom <= 1} title="缩小">
              <ZoomOut size={16} />
            </button>
            <button type="button" className="zoom-value" onClick={() => setZoom(1)} title="适应窗口">
              {zoom <= 1 ? (
                <>
                  <Maximize2 size={12} /> <span className="zoom-fit-label">适应</span>
                </>
              ) : (
                `×${zoom.toFixed(zoom % 1 === 0 ? 0 : 1)}`
              )}
            </button>
            <button type="button" onClick={() => zoomBy(1.25)} disabled={zoom >= 6} title="放大">
              <ZoomIn size={16} />
            </button>
          </div>
        </div>
      </div>

      <div className="stage-viewport">
        <div className="stage-deco" aria-hidden="true" />

        {pattern && palette && !error && (
          <PatternCanvas
            pattern={pattern}
            palette={palette}
            board={board}
            previewMode={previewMode}
            zoom={zoom}
            showGrid={showGrid}
            highlightCode={highlightCode}
            activeColor={activeColor}
            tool={tool}
            onBeginEdit={onBeginEdit}
            onPaint={onPaint}
            onFill={onFill}
            onEndEdit={onEndEdit}
            onPickColor={onPickColor}
            onRequestColor={onRequestColor}
            onHover={setHover}
          />
        )}

        {pattern && palette && focus && !error && (
          <div className="focus-bar" role="status">
            <span className="focus-label">聚焦</span>
            <span className="focus-swatch" style={{ background: focus.color.hex }} aria-hidden="true" />
            <span className="focus-code" style={{ fontFamily: 'var(--font-mono)' }}>
              {focus.color.code}
            </span>
            {focus.color.name !== focus.color.code && (
              <span className="focus-name">{focus.color.name}</span>
            )}
            <span className="focus-count">{focus.count} 颗</span>
            <span className="focus-index">
              {focusIndex + 1} / {usedList.length}
            </span>
            <span className="focus-sep" />
            <button type="button" onClick={() => stepFocus(-1)} title="上一个色号（←）" aria-label="上一个色号">
              <ChevronLeft size={15} />
            </button>
            <button type="button" onClick={() => stepFocus(1)} title="下一个色号（→）" aria-label="下一个色号">
              <ChevronRight size={15} />
            </button>
            <button
              type="button"
              className="focus-close"
              onClick={() => onSelectHighlight(null)}
              title="显示全部"
            >
              <X size={14} /> 全部
            </button>
          </div>
        )}

        {warnings.length > 0 && !error && (
          <div className="stage-notice" role="status">
            <AlertTriangle size={14} />
            <span>{warnings[0]}</span>
          </div>
        )}

        {!error && (
          <div className="canvas-tools" role="toolbar" aria-label="编辑工具">
            <div className="tool-group">
              {TOOLS.map((t) => {
                const Icon = t.icon;
                return (
                  <button
                    key={t.id}
                    type="button"
                    className={`tool-btn ${tool === t.id ? 'on' : ''}`}
                    onClick={() => onToolChange(t.id)}
                    title={t.hint}
                    aria-pressed={tool === t.id}
                  >
                    <Icon size={16} />
                    <span>{t.label}</span>
                  </button>
                );
              })}
            </div>
            <span className="tools-sep" />
            <button
              type="button"
              className="brush-chip"
              onClick={onSelectBrush}
              title="选择画笔颜色（当前色号可来自整张色卡）"
            >
              {activeMeta ? (
                <>
                  <span className="brush-swatch" style={{ background: activeMeta.hex }} aria-hidden="true" />
                  <span className="brush-code" style={{ fontFamily: 'var(--font-mono)' }}>
                    {activeMeta.code}
                  </span>
                </>
              ) : (
                <>
                  <span className="brush-swatch empty" aria-hidden="true" />
                  <span>选颜色</span>
                </>
              )}
            </button>
            <span className="tools-sep" />
            <div className="tool-group">
              <button
                type="button"
                className="icon-only"
                onClick={onUndo}
                disabled={!canUndo}
                title="撤销（Ctrl+Z）"
                aria-label="撤销"
              >
                <Undo2 size={17} />
              </button>
              <button
                type="button"
                className="icon-only"
                onClick={onRedo}
                disabled={!canRedo}
                title="重做（Ctrl+Shift+Z）"
                aria-label="重做"
              >
                <Redo2 size={17} />
              </button>
            </div>
          </div>
        )}

        {(generating || imageLoading) && (
          <div className="stage-loading" role="status" aria-live="polite">
            <div className="loading-card">
              <span className="spinner">
                <LoaderCircle size={22} />
              </span>
              <div>
                <strong>{imageLoading ? '正在读取图片…' : '正在采样与配色…'}</strong>
                <span>
                  {imageLoading ? '图片只在本机处理，不会上传' : 'CIEDE2000 配色 · 通常不到 1 秒'}
                </span>
              </div>
            </div>
          </div>
        )}

        {error && (
          <div className="stage-error" role="alert">
            <div className="error-card">
              <span className="error-icon">
                <AlertTriangle size={22} />
              </span>
              <div>
                <strong>这张图纸暂时没生成出来</strong>
                <p>{error}</p>
                <button type="button" className="btn btn-dark btn-sm" onClick={onRetry}>
                  重试生成
                </button>
              </div>
            </div>
          </div>
        )}

        {!pattern && !error && !generating && !imageLoading && (
          <div className="stage-empty">
            <p>还没有图纸。请在左侧导入图片，或点一张示例图开始。</p>
          </div>
        )}
      </div>

      <div className="stage-status" aria-live="polite">
        <div className="status-left">
          {hoverInfo ?? (
            <>
              {pattern && placement ? (
                <>
                  <span className="status-pill">
                    {pattern.width} × {pattern.height} 格
                  </span>
                  <span className="status-dot" />
                  <span>
                    {placement.boardCount} 块 {board.shortName}
                    {fitNote ? ` · ${fitNote}` : ''}
                  </span>
                  <span className="status-dot status-physical-dot" />
                  <span className="status-physical">成品约 {physical}</span>
                </>
              ) : (
                <span>{toolHint}</span>
              )}
            </>
          )}
        </div>
        <div className="status-right">
          {edited && (
            <span
              className="edited-chip"
              title="你已手动改图；修改左侧生成参数会重新生成并覆盖手动改动"
            >
              已手动改图
            </span>
          )}
          {stats && stats.totalBeads > 0 ? (
            <>
              <span>
                <strong>{stats.totalBeads.toLocaleString('zh-CN')}</strong> 颗
              </span>
              <span className="status-dot" />
              <span>
                <strong>{stats.colorCount}</strong> 色
              </span>
              {palette && (
                <>
                  <span className="status-dot" />
                  <span>{palette.shortName}</span>
                </>
              )}
            </>
          ) : (
            <span>{toolHint}</span>
          )}
        </div>
      </div>
    </section>
  );
}
