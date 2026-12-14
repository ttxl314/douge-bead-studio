// SPDX-License-Identifier: MIT
import {
  Grid2x2,
  Lock,
  Minus,
  Plus,
  Ruler,
  Unlock,
} from 'lucide-react';
import type { BoardConfig, BoardPreset, LayoutMode } from '../types';
import { BOARDS } from '../data/boards';
import {
  getBoardTiles,
  getMultiCounts,
  getUsableSize,
  MAX_DIM,
  MAX_MULTI,
  MAX_MULTI_DIM,
  type GenerationTarget,
} from '../lib/layout';
import type { BoardPlacement } from '../types';
import { SideSection } from './SideSection';

interface BoardPanelProps {
  config: BoardConfig;
  board: BoardPreset;
  target: GenerationTarget | null;
  placement: BoardPlacement | null;
  onChange: (next: BoardConfig) => void;
}

const CATEGORY_LABEL: Record<string, string> = {
  '5mm': '5mm 中豆（Midi）',
  '2.6mm': '2.6mm 迷你豆（Mini）',
  '10mm': '10mm 大童豆（Maxi）',
};

const MODE_LABEL: Record<LayoutMode, string> = {
  fit: '单板适配',
  multi: '多板拼接',
  free: '自由尺寸',
};

function clampInt(v: number, lo: number, hi: number): number {
  if (!Number.isFinite(v)) return lo;
  return Math.max(lo, Math.min(hi, Math.round(v)));
}

function NumberStep({
  value,
  min,
  max,
  onChange,
  label,
}: {
  value: number;
  min: number;
  max: number;
  onChange: (v: number) => void;
  label: string;
}) {
  return (
    <div className="number-step" role="group" aria-label={label}>
      <button
        type="button"
        onClick={() => onChange(Math.max(min, value - 1))}
        disabled={value <= min}
        aria-label={`${label}减一`}
      >
        <Minus size={14} />
      </button>
      <span className="number-step-value">{value}</span>
      <button
        type="button"
        onClick={() => onChange(Math.min(max, value + 1))}
        disabled={value >= max}
        aria-label={`${label}加一`}
      >
        <Plus size={14} />
      </button>
    </div>
  );
}

export function BoardPanel({ config, board, target, placement, onChange }: BoardPanelProps) {
  const categories = ['5mm', '2.6mm', '10mm'];
  const usable = getUsableSize(board, config.margin);
  const multi = getMultiCounts(board, config);
  const maxAcross = Math.max(1, Math.min(MAX_MULTI, Math.floor(MAX_MULTI_DIM / board.cols)));
  const maxDown = Math.max(1, Math.min(MAX_MULTI, Math.floor(MAX_MULTI_DIM / board.rows)));
  const tiles = placement ? getBoardTiles(placement) : [];
  const boardCount = placement?.boardCount ?? 0;

  const setPreset = (id: string) => {
    if (id === 'custom') {
      onChange({
        ...config,
        presetId: 'custom',
        custom: { cols: board.cols, rows: board.rows, pitchMm: board.pitchMm },
      });
    } else {
      onChange({ ...config, presetId: id });
    }
  };

  const setMode = (mode: LayoutMode) => {
    if (mode === config.mode) return;
    if (mode === 'free') {
      const w = target?.width ?? 29;
      const h = target?.height ?? 29;
      onChange({ ...config, mode, freeWidth: w, freeHeight: h, lockAspect: false });
    } else {
      onChange({ ...config, mode });
    }
  };

  const alignFree = () => {
    const w = clampInt(Math.ceil(config.freeWidth / board.cols) * board.cols, 1, MAX_DIM);
    const h = clampInt(Math.ceil(config.freeHeight / board.rows) * board.rows, 1, MAX_DIM);
    onChange({ ...config, freeWidth: w, freeHeight: h, lockAspect: false });
  };

  const singleBoardFree = () => {
    onChange({
      ...config,
      freeWidth: clampInt(board.cols, 1, MAX_DIM),
      freeHeight: clampInt(board.rows, 1, MAX_DIM),
      lockAspect: false,
    });
  };

  const cm = (mm: number) => (mm / 10).toFixed(1);

  return (
    <SideSection
      step="02"
      title="拼豆板与尺寸"
      subtitle="选板型、定尺寸，让图纸正好适配"
      icon={<Grid2x2 size={16} />}
      badge={
        config.mode === 'fit' ? (
          <span className="mini-badge ghost">单板</span>
        ) : boardCount > 1 ? (
          <span className="mini-badge warn">{boardCount} 块板</span>
        ) : null
      }
    >
      <div className="field">
        <div className="label-row">
          <label htmlFor="board-preset">拼豆板型</label>
          <span className="value-tag">
            {board.cols}×{board.rows} · {board.pitchMm}mm
          </span>
        </div>
        <select id="board-preset" value={config.presetId} onChange={(e) => setPreset(e.target.value)}>
          {categories.map((cat) => {
            const list = BOARDS.filter((b) => b.category === cat);
            if (list.length === 0) return null;
            return (
              <optgroup key={cat} label={CATEGORY_LABEL[cat] ?? cat}>
                {list.map((b) => (
                  <option key={b.id} value={b.id}>
                    {b.name}
                    {b.popular ? ' · 常用' : ''}
                  </option>
                ))}
              </optgroup>
            );
          })}
          <optgroup label="其他">
            <option value="custom">自定义板型…</option>
          </optgroup>
        </select>
        <p className="field-hint">
          {board.description}
          {board.cols * board.pitchMm > 0 && (
            <>
              {' '}
              钉位区域约 {cm(board.cols * board.pitchMm)} × {cm(board.rows * board.pitchMm)} cm。
            </>
          )}
        </p>
      </div>

      {config.presetId === 'custom' && (
        <div className="custom-board-grid">
          <label>
            <span>横向钉数</span>
            <input
              type="number"
              min={2}
              max={160}
              value={config.custom.cols}
              onChange={(e) =>
                onChange({
                  ...config,
                  custom: { ...config.custom, cols: clampInt(Number(e.target.value), 2, 160) },
                })
              }
            />
          </label>
          <label>
            <span>纵向钉数</span>
            <input
              type="number"
              min={2}
              max={160}
              value={config.custom.rows}
              onChange={(e) =>
                onChange({
                  ...config,
                  custom: { ...config.custom, rows: clampInt(Number(e.target.value), 2, 160) },
                })
              }
            />
          </label>
          <label>
            <span>钉距 mm</span>
            <input
              type="number"
              min={0.8}
              max={20}
              step={0.1}
              value={config.custom.pitchMm}
              onChange={(e) => {
                const n = Number(e.target.value);
                onChange({
                  ...config,
                  custom: {
                    ...config.custom,
                    pitchMm: Number.isFinite(n) ? Math.max(0.8, Math.min(20, n)) : 5,
                  },
                });
              }}
            />
          </label>
        </div>
      )}

      <div className="field">
        <div className="label-row">
          <span className="field-label">适配方式</span>
          <span className="value-tag">{MODE_LABEL[config.mode]}</span>
        </div>
        <div className="segmented sm three" role="group" aria-label="适配方式">
          {(['fit', 'multi', 'free'] as LayoutMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={config.mode === m ? 'on' : ''}
              onClick={() => setMode(m)}
            >
              {MODE_LABEL[m]}
            </button>
          ))}
        </div>

        {config.mode === 'fit' && (
          <div className="mode-body">
            <div className="label-row">
              <span className="field-label">四周留边</span>
              <span className="value-tag">有效 {usable.width}×{usable.height} 格</span>
            </div>
            <div className="segmented sm four" role="group" aria-label="四周留边格数">
              {[0, 1, 2, 3].map((m) => (
                <button
                  key={m}
                  type="button"
                  className={usable.margin === m ? 'on' : ''}
                  onClick={() => onChange({ ...config, margin: m })}
                >
                  {m} 格
                </button>
              ))}
            </div>
            <p className="field-hint">
              图片按比例缩放后居中放进板内，留边格保持空白。建议留 1–2 格，熨烫时边缘更稳。
            </p>
          </div>
        )}

        {config.mode === 'multi' && (
          <div className="mode-body">
            <div className="multi-row">
              <div className="multi-axis">
                <span>横向</span>
                <NumberStep
                  value={multi.across}
                  min={1}
                  max={maxAcross}
                  onChange={(v) => onChange({ ...config, multiCols: v })}
                  label="横向板数"
                />
                <span className="unit">块</span>
              </div>
              <span className="multi-x">×</span>
              <div className="multi-axis">
                <span>纵向</span>
                <NumberStep
                  value={multi.down}
                  min={1}
                  max={maxDown}
                  onChange={(v) => onChange({ ...config, multiRows: v })}
                  label="纵向板数"
                />
                <span className="unit">块</span>
              </div>
            </div>
            <p className="field-hint">
              工作区 {placement?.workspaceWidth ?? board.cols * multi.across}×
              {placement?.workspaceHeight ?? board.rows * multi.down} 格，共 {boardCount || multi.across * multi.down} 块板。
              图片按上面的“图片构图”放进整组板；打印会按板分页。
              {(maxAcross < MAX_MULTI || maxDown < MAX_MULTI) && (
                <> 当前板型最多 {maxAcross}×{maxDown} 块（单边 ≤ {MAX_MULTI_DIM} 格）。</>
              )}
            </p>
          </div>
        )}

        {config.mode === 'free' && (
          <div className="mode-body">
            <div className="free-grid">
              <label>
                <span>宽（格）</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_DIM}
                  value={config.freeWidth}
                  onChange={(e) =>
                    onChange({ ...config, freeWidth: clampInt(Number(e.target.value), 1, MAX_DIM) })
                  }
                />
              </label>
              <span className="free-x">×</span>
              <label>
                <span>高（格）</span>
                <input
                  type="number"
                  min={1}
                  max={MAX_DIM}
                  value={config.lockAspect ? (target?.height ?? config.freeHeight) : config.freeHeight}
                  disabled={config.lockAspect}
                  onChange={(e) =>
                    onChange({ ...config, freeHeight: clampInt(Number(e.target.value), 1, MAX_DIM) })
                  }
                />
              </label>
            </div>
            <div className="free-actions">
              <button
                type="button"
                className={`chip-btn ${config.lockAspect ? 'on' : ''}`}
                onClick={() => onChange({ ...config, lockAspect: !config.lockAspect })}
                aria-pressed={config.lockAspect}
                title="按当前图片比例自动计算高度"
              >
                {config.lockAspect ? <Lock size={13} /> : <Unlock size={13} />}
                {config.lockAspect ? '已锁定图片比例' : '锁定图片比例'}
              </button>
              <button type="button" className="chip-btn" onClick={alignFree} title="把宽高向上对齐到整块拼豆板">
                <Grid2x2 size={13} /> 对齐整板
              </button>
              <button type="button" className="chip-btn" onClick={singleBoardFree} title="设为一块板的尺寸">
                <Ruler size={13} /> 单板大小
              </button>
            </div>
            <p className="field-hint">
              宽高 1–{MAX_DIM} 格。超出单板时会自动按整板拼接（例如 40×40 放在 29 板上 → 2×2 块板、工作区 58×58）。
            </p>
          </div>
        )}
      </div>

      {target && placement ? (
        <div className="board-summary" aria-label="尺寸摘要">
          <div>
            <span>输出图纸</span>
            <strong>
              {target.width} × {target.height} 格
            </strong>
          </div>
          <div>
            <span>所需拼豆板</span>
            <strong>
              {placement.boardCount} 块
              {placement.boardCount > 1 && (
                <small>
                  {' '}
                  {placement.boardsAcross}×{placement.boardsDown}
                </small>
              )}
            </strong>
          </div>
          <div>
            <span>成品尺寸</span>
            <strong>
              {cm(placement.patternWidthMm)} × {cm(placement.patternHeightMm)} cm
            </strong>
          </div>
        </div>
      ) : (
        <div className="board-summary placeholder">
          <div>
            <span>输出图纸</span>
            <strong>导入图片后计算</strong>
          </div>
        </div>
      )}

      {placement && placement.boardCount > 1 && (
        <div className="inline-tip">
          <Grid2x2 size={14} />
          <span>
            将使用 {placement.boardsAcross}×{placement.boardsDown} = {placement.boardCount} 块板
            {tiles.length > 0 ? `（${tiles.map((t) => t.label).join(' / ')}）` : ''}
            ，打印与硬件输出会按板对齐/分页。
          </span>
        </div>
      )}

      <p className="micro-note">
        成品尺寸按钉距 {board.pitchMm} mm 估算；熨烫后通常还会膨胀约 1–3%。图例/清单中空白格不计豆。
      </p>
    </SideSection>
  );
}
