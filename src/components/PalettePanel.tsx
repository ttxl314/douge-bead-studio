// SPDX-License-Identifier: MIT
import { useRef } from 'react';
import {
  Check,
  ExternalLink,
  FileDown,
  Palette as PaletteIcon,
  RotateCcw,
  Ruler,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type { BoardPreset, GenerateSettings, Palette } from '../types';
import { PALETTES } from '../data/palettes';
import { SideSection } from './SideSection';

interface PalettePanelProps {
  palette: Palette;
  customPalette: Palette | null;
  generate: GenerateSettings;
  enabledCount: number;
  recommendedBoard: BoardPreset | null;
  currentBoard: BoardPreset;
  onChange: (patch: Partial<GenerateSettings>) => void;
  onSelectPalette: (id: string) => void;
  onOpenEnabled: () => void;
  onImportCustom: (file: File) => void;
  onDownloadTemplate: () => void;
  onOpenSources: () => void;
  onUseRecommendedBoard: () => void;
}

const GROUPS: Array<{ label: string; ids: string[] }> = [
  {
    label: '国内主流色卡',
    ids: ['mard-221', 'mard-291', 'coco-291', 'manman-278', 'panpan-289', 'mixiaowo-290'],
  },
  { label: '优肯 Artkal', ids: ['artkal-c-197', 'artkal-m-221', 'artkal-418', 'artkal-s-199'] },
  { label: '国际品牌', ids: ['perler', 'hama'] },
];

const MAX_COLOR_OPTIONS: Array<{ value: number; label: string }> = [
  { value: 8, label: '8 色 · 好拼' },
  { value: 12, label: '12 色 · 好拼' },
  { value: 16, label: '16 色 · 均衡' },
  { value: 24, label: '24 色 · 平衡（推荐）' },
  { value: 32, label: '32 色 · 精细' },
  { value: 48, label: '48 色 · 精细' },
  { value: 64, label: '64 色 · 高还原' },
  { value: 0, label: '不限 · 尽量还原' },
];

const RARE_OPTIONS = [
  { value: 0, label: '关闭（保留全部颜色）' },
  { value: 0.3, label: '0.3% 以下 · 轻' },
  { value: 0.6, label: '0.6% 以下 · 推荐' },
  { value: 1, label: '1% 以下 · 中' },
  { value: 2, label: '2% 以下 · 强' },
];

export function PalettePanel({
  palette,
  customPalette,
  generate,
  enabledCount,
  recommendedBoard,
  currentBoard,
  onChange,
  onSelectPalette,
  onOpenEnabled,
  onImportCustom,
  onDownloadTemplate,
  onOpenSources,
  onUseRecommendedBoard,
}: PalettePanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);
  const isCustom = palette.id === 'custom';
  const customEnabled = generate.enabledCodes !== null;
  const maxVal = generate.maxColors;
  const hasMaxOption = MAX_COLOR_OPTIONS.some((o) => o.value === maxVal);
  const hasRareOption = RARE_OPTIONS.some((o) => o.value === generate.rareMergePct);
  const themeMismatch =
    recommendedBoard !== null && recommendedBoard.id !== currentBoard.id;

  return (
    <SideSection
      step="03"
      title="色号库与配色"
      subtitle="选真实色卡，控制用色与过渡"
      icon={<PaletteIcon size={16} />}
      badge={
        enabledCount < palette.count ? (
          <span className="mini-badge ghost">
            {enabledCount} / {palette.count} 可配
          </span>
        ) : null
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept=".csv,.json,.txt,text/csv,application/json"
        className="visually-hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onImportCustom(f);
          e.target.value = '';
        }}
      />

      <div className="field">
        <div className="label-row">
          <label htmlFor="palette-select">品牌色卡</label>
          <button type="button" className="link-btn-inline" onClick={onOpenSources}>
            <ExternalLink size={12} /> 数据来源
          </button>
        </div>
        <select
          id="palette-select"
          value={palette.id}
          onChange={(e) => onSelectPalette(e.target.value)}
        >
          {GROUPS.map((g) => {
            const items = g.ids
              .map((id) => PALETTES.find((p) => p.id === id))
              .filter((p): p is Palette => !!p);
            if (items.length === 0) return null;
            return (
              <optgroup key={g.label} label={g.label}>
                {items.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name}（{p.matchableCount} 色可配）
                  </option>
                ))}
              </optgroup>
            );
          })}
          {customPalette && (
            <optgroup label="我的色卡">
              <option value="custom">{customPalette.name}（可配 {customPalette.matchableCount} 色）</option>
            </optgroup>
          )}
        </select>

        <div className="palette-meta">
          <span className="meta-chip strong">{palette.count} 色</span>
          <span className="meta-chip">
            <Check size={11} /> 自动配色 {palette.matchableCount} 色
          </span>
          <span className="meta-chip">{palette.beadSize}</span>
          {palette.tier && <span className="meta-chip gold">主流度 {palette.tier}</span>}
        </div>
        <p className="field-hint">
          {palette.description}
          {isCustom ? '' : ` 豆径：${palette.beadSizeNote}`}
        </p>
        {!isCustom && (
          <button type="button" className="source-link" onClick={onOpenSources}>
            来源：{palette.sourceLabel} · {palette.license}
            <ExternalLink size={11} />
          </button>
        )}
      </div>

      {themeMismatch && recommendedBoard && (
        <div className="inline-tip">
          <Ruler size={14} />
          <span>
            这套色卡常见豆径是 {palette.beadSize}，配「{recommendedBoard.name}」更顺手。
          </span>
          <button type="button" className="link-btn" onClick={onUseRecommendedBoard}>
            改用
          </button>
        </div>
      )}

      <div className="field">
        <div className="label-row">
          <span className="field-label">可用色号</span>
          <span className="value-tag">
            {enabledCount} / {palette.count}
          </span>
        </div>
        <div className="enabled-row">
          <button type="button" className="btn btn-soft btn-sm" onClick={onOpenEnabled}>
            <SlidersHorizontal size={14} /> 选择我有的色号
          </button>
          {customEnabled && (
            <button
              type="button"
              className="link-btn"
              onClick={() => onChange({ enabledCodes: null })}
              title="恢复为默认：排除透明、特殊效果与未识别色"
            >
              <RotateCcw size={12} /> 恢复默认
            </button>
          )}
        </div>
        <p className="field-hint">
          {customEnabled
            ? `当前只使用你勾选的 ${enabledCount} 个色号；未启用的颜色不会出现在图纸和清单里。`
            : '默认排除透明、特殊材质（珠光/夜光/温变/亮片等）和未识别色；点上面按钮可按手头豆子勾选。'}
        </p>
      </div>

      <div className="field-grid">
        <div className="field">
          <label htmlFor="max-colors">用色上限</label>
          <select
            id="max-colors"
            value={maxVal}
            onChange={(e) => onChange({ maxColors: Number(e.target.value) })}
          >
            {!hasMaxOption && <option value={maxVal}>{maxVal} 色（工程设置）</option>}
            {MAX_COLOR_OPTIONS.map((o) => (
              <option key={o.value} value={o.value}>
                {o.label}
              </option>
            ))}
          </select>
        </div>
        <div className="field">
          <label htmlFor="dither-mode">渐变抖动</label>
          <select
            id="dither-mode"
            value={generate.dithering}
            onChange={(e) =>
              onChange({ dithering: e.target.value as GenerateSettings['dithering'] })
            }
          >
            <option value="none">不抖动</option>
            <option value="floyd">误差扩散 Floyd–Steinberg</option>
            <option value="bayer">有序抖动 Bayer 4×4</option>
          </select>
        </div>
      </div>

      {generate.dithering !== 'none' && (
        <div className="slider-row">
          <label htmlFor="dither-strength">抖动强度</label>
          <input
            id="dither-strength"
            type="range"
            min={10}
            max={100}
            step={5}
            value={generate.ditherStrength}
            onChange={(e) => onChange({ ditherStrength: Number(e.target.value) })}
          />
          <span className="mono-value">{generate.ditherStrength}%</span>
        </div>
      )}

      <p className="field-hint tight">
        {generate.maxColors > 0
          ? `用色上限 ${generate.maxColors} 色：先在 Lab 做 k-means 选色，再映射到真实色号。实际可能更少（受色卡色域限制）。`
          : '不限用色：逐格匹配最近的真实色号，还原度最高，但照片可能产生较多零散色。'}
        {generate.dithering !== 'none'
          ? ' 抖动会用相邻色模拟过渡，更适合照片/渐变；会增加零散豆，像素画建议关闭。'
          : ''}
      </p>

      <details className="mini-details">
        <summary>
          <span>
            <SlidersHorizontal size={14} /> 清理与优化（可选）
          </span>
          <span className="summary-meta">
            {generate.rareMergePct > 0 || generate.despeckle ? '已开启' : '默认关闭'}
          </span>
        </summary>
        <div className="details-body">
          <div className="field">
            <label htmlFor="rare-merge">合并极少量色</label>
            <select
              id="rare-merge"
              value={generate.rareMergePct}
              onChange={(e) => onChange({ rareMergePct: Number(e.target.value) })}
            >
              {!hasRareOption && (
                <option value={generate.rareMergePct}>{generate.rareMergePct}%（工程设置）</option>
              )}
              {RARE_OPTIONS.map((o) => (
                <option key={o.value} value={o.value}>
                  {o.label}
                </option>
              ))}
            </select>
            <p className="field-hint">
              占比低于阈值的颜色会并入最接近的常用色。例：0.6% × 841 颗 ≈ 5 颗以下。做精细挂件时慎用。
            </p>
          </div>
          <label className="check-row">
            <input
              type="checkbox"
              checked={generate.despeckle}
              onChange={(e) => onChange({ despeckle: e.target.checked })}
            />
            <span>
              <strong>清理孤立单颗</strong>
              <small>四邻都不同色、且邻居里已有 ≥2 颗同色的孤豆会被归并；可能吃掉眼睛高光，建议导出前对比。</small>
            </span>
          </label>
        </div>
      </details>

      <div className="palette-foot">
        <div className="custom-import-row">
          <button type="button" className="link-btn" onClick={() => fileRef.current?.click()}>
            <Upload size={13} /> {customPalette ? '替换自定义色卡' : '导入自定义色卡'}
          </button>
          <span className="dot-sep">·</span>
          <button type="button" className="link-btn" onClick={onDownloadTemplate}>
            <FileDown size={13} /> 下载 CSV 模板
          </button>
        </div>
        <p className="micro-note">
          支持 CSV（色号,名称,HEX）或 JSON；自定义色卡最多 1000 色。HEX 为屏幕参考值，不同批次/屏幕会有差异，采购请以实物色卡为准。
        </p>
      </div>
    </SideSection>
  );
}
