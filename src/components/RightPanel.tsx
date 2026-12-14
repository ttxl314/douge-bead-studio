// SPDX-License-Identifier: MIT
import { useMemo, useState } from 'react';
import {
  ArrowLeftRight,
  ArrowUpDown,
  CircleHelp,
  Cpu,
  Download,
  ExternalLink,
  Eye,
  FileImage,
  FileJson,
  PackageCheck,
  Palette as PaletteIcon,
  Printer,
  Save,
  ShieldCheck,
} from 'lucide-react';
import type {
  BoardPlacement,
  BoardPreset,
  Palette,
  Pattern,
  PatternStats,
} from '../types';
import { compareCodes, formatShare } from '../lib/pattern';
import { formatMm } from '../lib/layout';

export type ExportTab = 'pdf' | 'png' | 'vector' | 'hardware';

interface RightPanelProps {
  title: string;
  onTitleChange: (v: string) => void;
  pattern: Pattern | null;
  palette: Palette | null;
  stats: PatternStats | null;
  placement: BoardPlacement | null;
  board: BoardPreset;
  owned: Record<string, number>;
  onChangeOwned: (next: Record<string, number>) => void;
  highlightCode: string | null;
  activeColor: string | null;
  onSelectColor: (code: string) => void;
  onReplaceColor: (code: string) => void;
  onOpenBrushPicker: () => void;
  onOpenExport: (tab?: ExportTab) => void;
  onOpenHelp: () => void;
  onOpenSources: () => void;
  onSaveProject: () => void;
  canExport: boolean;
  dirty: boolean;
}

function formatCm(mm: number): string {
  return (mm / 10).toFixed(1);
}

export function RightPanel({
  title,
  onTitleChange,
  pattern,
  palette,
  stats,
  placement,
  board,
  owned,
  onChangeOwned,
  highlightCode,
  activeColor,
  onSelectColor,
  onReplaceColor,
  onOpenBrushPicker,
  onOpenExport,
  onOpenHelp,
  onOpenSources,
  onSaveProject,
  canExport,
  dirty,
}: RightPanelProps) {
  const [sortBy, setSortBy] = useState<'count' | 'code'>('count');
  const [prepMode, setPrepMode] = useState(false);

  const effective = palette ?? null;
  const colorByCode = useMemo(() => {
    const map = new Map<string, { code: string; name: string; hex: string }>();
    if (effective) for (const c of effective.colors) map.set(c.code, c);
    return map;
  }, [effective]);

  const activeMeta = activeColor ? colorByCode.get(activeColor) : null;

  const rows = useMemo(() => {
    if (!stats) return [];
    const list = stats.usedColors.slice();
    if (sortBy === 'code') {
      list.sort((a, b) => compareCodes(a.color.code, b.color.code));
    }
    return list;
  }, [stats, sortBy]);

  const prep = useMemo(() => {
    let shortBeads = 0;
    let shortColors = 0;
    if (stats) {
      for (const u of stats.usedColors) {
        const have = owned[u.color.code] ?? 0;
        const short = Math.max(0, u.count - have);
        if (short > 0) {
          shortBeads += short;
          shortColors++;
        }
      }
    }
    return { shortBeads, shortColors };
  }, [stats, owned]);

  const setOwned = (code: string, raw: string) => {
    const n = Math.max(0, Math.min(99999, Math.round(Number(raw) || 0)));
    const next = { ...owned };
    if (n > 0) next[code] = n;
    else delete next[code];
    onChangeOwned(next);
  };

  const beads = stats?.totalBeads ?? 0;
  const colors = stats?.colorCount ?? 0;
  const boardCount = placement?.boardCount ?? 0;
  const sizeText = placement
    ? `${formatCm(placement.patternWidthMm)} × ${formatCm(placement.patternHeightMm)} cm`
    : '—';
  const fitNote =
    placement && placement.mode === 'fit' && placement.margin > 0
      ? ` · 板内留边 ${placement.margin} 格`
      : '';

  return (
    <aside className="right-panel" aria-label="图纸摘要与色号清单">
      <section className="card summary-card">
        <div className="eyebrow-row">
          <span className="eyebrow">当前图纸</span>
          {dirty && (
            <span className="dirty-flag" title="有修改尚未保存为工程">
              <span className="dirty-dot" />
              未保存
            </span>
          )}
        </div>
        <input
          className="title-input"
          value={title}
          onChange={(e) => onTitleChange(e.target.value.slice(0, 48))}
          placeholder="给这张图纸起个名字"
          aria-label="图纸名称"
          maxLength={48}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
          }}
        />
        <div className="summary-meta">
          <span>
            {board.name}
            {placement && placement.boardCount > 1 ? ` × ${placement.boardsAcross}×${placement.boardsDown}` : ''}
          </span>
          {palette && (
            <>
              <span className="dot-sep">·</span>
              <span>{palette.shortName}</span>
            </>
          )}
        </div>

        <div className="summary-stats">
          <div>
            <strong>{beads.toLocaleString('zh-CN')}</strong>
            <span>颗豆</span>
          </div>
          <div>
            <strong>{colors}</strong>
            <span>种色</span>
          </div>
          <div>
            <strong>{boardCount || '—'}</strong>
            <span>块板</span>
          </div>
        </div>

        <div className="summary-line">
          <span className="summary-size">
            {pattern ? `${pattern.width} × ${pattern.height} 格` : '等待生成'}
            {fitNote}
          </span>
          <span className="summary-size strong">{sizeText}</span>
        </div>
        {placement && placement.boardCount > 1 && (
          <div className="summary-line subtle">
            <span>板面工作区</span>
            <span>
              {formatMm(placement.workspaceWidthMm)} × {formatMm(placement.workspaceHeightMm)}
            </span>
          </div>
        )}
      </section>

      <section className="card bom-card">
        <div className="bom-head">
          <div className="bom-title-row">
            <h2>色号清单</h2>
            <span className="count-badge">{colors} 色</span>
          </div>
          <div className="bom-head-actions">
            <button
              type="button"
              className="chip-btn tiny"
              onClick={() => setSortBy((s) => (s === 'count' ? 'code' : 'count'))}
              title={sortBy === 'count' ? '当前按用量排序，点击切换为按色号' : '当前按色号排序，点击切换为按用量'}
            >
              <ArrowUpDown size={12} /> {sortBy === 'count' ? '用量' : '色号'}
            </button>
            <button
              type="button"
              className={`chip-btn tiny ${prepMode ? 'on' : ''}`}
              onClick={() => setPrepMode((v) => !v)}
              aria-pressed={prepMode}
              title="输入手头已有的颗数，自动算出还差多少"
            >
              <PackageCheck size={12} /> 备料
            </button>
          </div>
        </div>

        <button type="button" className="active-brush-row" onClick={onOpenBrushPicker}>
          <span className="active-brush-label">
            {activeMeta ? (
              <>
                <span className="brush-swatch" style={{ background: activeMeta.hex }} aria-hidden="true" />
                <span>
                  当前画笔 <strong style={{ fontFamily: 'var(--font-mono)' }}>{activeMeta.code}</strong>
                  {activeMeta.name !== activeMeta.code ? ` · ${activeMeta.name}` : ''}
                </span>
              </>
            ) : (
              <>
                <PaletteIcon size={14} />
                <span>选一个画笔颜色</span>
              </>
            )}
          </span>
          <span className="link-look">换色</span>
        </button>

        {prepMode && stats && stats.totalBeads > 0 && (
          <div className={`prep-summary ${prep.shortBeads > 0 ? 'short' : 'ok'}`}>
            {prep.shortBeads > 0 ? (
              <>
                <PackageCheck size={14} /> 还差 <strong>{prep.shortBeads}</strong> 颗 ·{' '}
                <strong>{prep.shortColors}</strong> 色
                <span>（按已有颗数自动计算）</span>
              </>
            ) : (
              <>
                <PackageCheck size={14} /> 按你填写的已有颗数，色号已备齐，可以开工。
              </>
            )}
          </div>
        )}

        {rows.length === 0 ? (
          <div className="bom-empty">
            <span className="bom-empty-icon">
              <PaletteIcon size={20} />
            </span>
            <p>图纸生成后，这里会列出每个色号的颗数与占比。</p>
          </div>
        ) : (
          <div className="bom-list" role="list" aria-label="色号用量清单">
            {rows.map((u) => {
              const code = u.color.code;
              const on = highlightCode === code;
              const have = owned[code] ?? 0;
              const short = Math.max(0, u.count - have);
              return (
                <div
                  key={code}
                  role="button"
                  tabIndex={0}
                  className={`bom-row ${on ? 'on' : ''}`}
                  onClick={() => onSelectColor(code)}
                  onKeyDown={(e) => {
                    if (e.key === 'Enter' || e.key === ' ') {
                      e.preventDefault();
                      onSelectColor(code);
                    }
                  }}
                  title={`点击${on ? '取消聚焦' : '聚焦并设为画笔'} ${code}`}
                  aria-pressed={on}
                >
                  <span
                    className="bom-swatch"
                    style={{ background: u.color.hex }}
                    aria-hidden="true"
                  />
                  <span className="bom-main">
                    <span className="bom-code-line">
                      <strong style={{ fontFamily: 'var(--font-mono)' }}>{code}</strong>
                      {u.color.name !== code && <span className="bom-name">{u.color.name}</span>}
                      <button
                        type="button"
                        className="bom-replace"
                        title={`把全图的 ${code} 全部替换为…`}
                        aria-label={`替换 ${code}`}
                        onClick={(e) => {
                          e.stopPropagation();
                          onReplaceColor(code);
                        }}
                        onKeyDown={(e) => e.stopPropagation()}
                      >
                        <ArrowLeftRight size={11} />
                      </button>
                      {on && <Eye size={12} className="bom-eye" />}
                      {prepMode && <span className="bom-need">需 {u.count}</span>}
                    </span>
                    <span className="bom-bar" aria-hidden="true">
                      <i style={{ width: `${Math.max(2, u.share * 100)}%`, background: u.color.hex }} />
                    </span>
                  </span>
                  {prepMode ? (
                    <span
                      className="prep-box"
                      onClick={(e) => e.stopPropagation()}
                      onKeyDown={(e) => e.stopPropagation()}
                    >
                      <span className="prep-input-wrap">
                        <span>已有</span>
                        <input
                          type="number"
                          min={0}
                          max={99999}
                          value={have || ''}
                          placeholder="0"
                          onChange={(e) => setOwned(code, e.target.value)}
                          aria-label={`${code} 已有颗数`}
                          inputMode="numeric"
                        />
                      </span>
                      <span className={`prep-short ${short > 0 ? 'short' : 'ok'}`}>
                        {short > 0 ? `差 ${short}` : '已齐'}
                      </span>
                    </span>
                  ) : (
                    <span className="bom-count">
                      <strong>{u.count}</strong>
                      <small>{formatShare(u.share)}</small>
                    </span>
                  )}
                </div>
              );
            })}
          </div>
        )}

        <div className="bom-foot">
          <span>
            {prepMode
              ? '填写「已有」颗数即可算缺口；会自动写入导出清单。'
              : '点击色号聚焦并设为画笔；行尾 ⇄ 可全图换色；右键画布也能取色。'}
          </span>
          {palette && rows.length > 0 && (
            <span className="bom-total">
              共 {beads.toLocaleString('zh-CN')} 颗 · {colors} 色
            </span>
          )}
        </div>
      </section>

      <section className="card export-card">
        <div className="export-title">
          <span className="export-icon">
            <Printer size={17} />
          </span>
          <div>
            <h2>导出与开工</h2>
            <p>打印包、纯色底图、矢量、坐标与硬件数据，一次备齐。</p>
          </div>
        </div>
        <button
          type="button"
          className="btn btn-primary btn-block"
          onClick={() => onOpenExport('pdf')}
          disabled={!canExport}
        >
          <Download size={16} /> 打开导出中心
        </button>
        <div className="export-quick">
          <button type="button" onClick={() => onOpenExport('png')} disabled={!canExport}>
            <FileImage size={15} />
            <span>
              <strong>高清 PNG</strong>
              <small>标注 / 色块 / 硬件底图</small>
            </span>
          </button>
          <button type="button" onClick={() => onOpenExport('vector')} disabled={!canExport}>
            <FileJson size={15} />
            <span>
              <strong>矢量与数据</strong>
              <small>SVG · CSV · JSON</small>
            </span>
          </button>
          <button type="button" onClick={() => onOpenExport('hardware')} disabled={!canExport}>
            <Cpu size={15} />
            <span>
              <strong>硬件识别包</strong>
              <small>底图 · 坐标 · BLE</small>
            </span>
          </button>
        </div>
        <div className="export-links">
          <button type="button" className="link-btn" onClick={onSaveProject}>
            <Save size={13} /> 保存工程
          </button>
          <span className="dot-sep">·</span>
          <button type="button" className="link-btn" onClick={onOpenHelp}>
            <CircleHelp size={13} /> 快捷键与帮助
          </button>
        </div>
      </section>

      <footer className="right-foot">
        <div className="privacy-line">
          <ShieldCheck size={14} /> 全部处理都在本机浏览器完成，图片不会上传。
        </div>
        <button type="button" className="link-btn" onClick={onOpenSources}>
          数据来源、许可与调研笔记 <ExternalLink size={11} />
        </button>
      </footer>
    </aside>
  );
}
