// SPDX-License-Identifier: MIT
import { useRef } from 'react';
import {
  FlipHorizontal2,
  FlipVertical2,
  ImagePlus,
  RotateCcw,
  RotateCw,
  SlidersHorizontal,
  Upload,
} from 'lucide-react';
import type {
  FitMode,
  ImageSettings,
  LayoutMode,
  SamplePreset,
} from '../types';
import { SAMPLES } from '../data/samples';
import type { LoadedSource } from '../lib/source';
import { SideSection } from './SideSection';

interface ImagePanelProps {
  source: LoadedSource | null;
  sampleId: string | null;
  imageSettings: ImageSettings;
  fitMode: FitMode;
  layoutMode: LayoutMode;
  imageLoading: boolean;
  onFile: (file: File) => void;
  onSample: (sample: SamplePreset) => void;
  onChange: (patch: Partial<ImageSettings>) => void;
  onFitModeChange: (mode: FitMode) => void;
}

const FIT_LABELS: Record<FitMode, string> = {
  contain: '完整显示',
  cover: '铺满裁切',
  stretch: '拉伸铺满',
};

const SAMPLING_LABELS: Record<ImageSettings['sampling'], string> = {
  average: '平滑平均',
  dominant: '主导色',
  nearest: '像素硬边',
};

const BG_LABELS: Record<ImageSettings['bgMode'], string> = {
  off: '不处理',
  auto: '自动识别边框',
  white: '白色背景',
  black: '黑色背景',
  custom: '指定颜色',
};

function fitHint(fit: FitMode, layout: LayoutMode): string {
  if (layout === 'fit') {
    if (fit === 'contain') return '按原图比例缩放并居中放进板内（留边会生效），空余钉位不摆豆。';
    if (fit === 'cover') return '裁切填满板内有效区域，画面边缘会被裁掉；适合满铺照片或背景。';
    return '忽略原图比例，拉伸铺满板内有效区域；人像/文字容易变形。';
  }
  if (fit === 'contain') return '完整保留画面；与目标区域比例不一致的地方会留空白格。';
  if (fit === 'cover') return '裁切填满整个目标区域，画面边缘会被裁掉；适合照片与全幅背景。';
  return '忽略原图比例拉伸铺满整个目标区域；人像/文字容易变形。';
}

function samplingHint(mode: ImageSettings['sampling']): string {
  if (mode === 'average') return '照片推荐：按面积平均，渐变自然；像素画边缘可能略发灰。';
  if (mode === 'dominant') return '像素画 / 线稿推荐：每格取占比最高的颜色，减少灰边与串色。';
  return '硬边：每格只取中心像素；适合本就按格绘制的像素画或 1:1 截图。';
}

export function ImagePanel({
  source,
  sampleId,
  imageSettings,
  fitMode,
  layoutMode,
  imageLoading,
  onFile,
  onSample,
  onChange,
  onFitModeChange,
}: ImagePanelProps) {
  const fileRef = useRef<HTMLInputElement>(null);

  const adjusted =
    imageSettings.brightness !== 0 ||
    imageSettings.contrast !== 0 ||
    imageSettings.saturation !== 0 ||
    imageSettings.rotation !== 0 ||
    imageSettings.flipH ||
    imageSettings.flipV ||
    imageSettings.bgMode !== 'off';

  const rotate = (dir: -1 | 1) => {
    const next = ((imageSettings.rotation + dir * 90 + 360) % 360) as 0 | 90 | 180 | 270;
    onChange({ rotation: next });
  };

  const resetLook = () => {
    onChange({
      brightness: 0,
      contrast: 0,
      saturation: 0,
      rotation: 0,
      flipH: false,
      flipV: false,
      bgMode: 'off',
      bgTolerance: 24,
      bgColor: '#FFFFFF',
    });
  };

  return (
    <SideSection
      step="01"
      title="图片与构图"
      subtitle="导入任意图片，定好画面与背景"
      icon={<ImagePlus size={16} />}
      badge={
        sampleId ? (
          <span className="mini-badge">示例</span>
        ) : source ? (
          <span className="mini-badge ghost">已导入</span>
        ) : null
      }
    >
      <input
        ref={fileRef}
        type="file"
        accept="image/png,image/jpeg,image/webp,image/gif,image/bmp,image/svg+xml,image/avif,image/*"
        className="visually-hidden"
        onChange={(e) => {
          const f = e.target.files?.[0];
          if (f) onFile(f);
          e.target.value = '';
        }}
      />
      {source ? (
        <div className="image-hero">
          <div className="image-thumb">
            <img src={source.info.dataUrl} alt={source.info.name} />
          </div>
          <div className="image-meta">
            <strong title={source.info.name}>{source.info.name}</strong>
            <span className="mono-meta">
              {source.info.width} × {source.info.height} px
            </span>
            <div className="image-meta-actions">
              <button
                type="button"
                className="btn btn-soft btn-sm"
                onClick={() => fileRef.current?.click()}
                disabled={imageLoading}
              >
                <Upload size={14} /> 更换图片
              </button>
            </div>
          </div>
        </div>
      ) : (
        <button
          type="button"
          className="drop-inline"
          onClick={() => fileRef.current?.click()}
          disabled={imageLoading}
        >
          <ImagePlus size={22} />
          <strong>导入图片</strong>
          <span>点击选择，或把图片拖到窗口里 / Ctrl+V 粘贴</span>
        </button>
      )}

      <div className="sample-block">
        <div className="label-row">
          <span className="field-label">或试试示例</span>
          <span className="micro-note">点击即换图并套用推荐参数</span>
        </div>
        <div className="sample-strip">
          {SAMPLES.map((s) => (
            <button
              key={s.id}
              type="button"
              className={`sample-card ${sampleId === s.id ? 'on' : ''}`}
              onClick={() => onSample(s)}
              title={`${s.name} · ${s.caption}`}
              disabled={imageLoading}
            >
              <span className="sample-thumb">
                <img src={s.src} alt="" />
              </span>
              <span className="sample-name">{s.name}</span>
            </button>
          ))}
        </div>
        <p className="micro-note">
          支持 PNG / JPG / WebP / GIF / BMP / SVG / AVIF；HEIC、TIFF 请先转成 JPG。
        </p>
      </div>

      <div className="field">
        <div className="label-row">
          <label htmlFor="fit-mode">图片构图</label>
          <span className="value-tag">{FIT_LABELS[fitMode]}</span>
        </div>
        <div className="segmented sm three" id="fit-mode" role="group" aria-label="图片构图">
          {(['contain', 'cover', 'stretch'] as FitMode[]).map((m) => (
            <button
              key={m}
              type="button"
              className={fitMode === m ? 'on' : ''}
              onClick={() => onFitModeChange(m)}
            >
              {FIT_LABELS[m]}
            </button>
          ))}
        </div>
        <p className="field-hint">{fitHint(fitMode, layoutMode)}</p>
      </div>

      <div className="field field-inline">
        <span className="field-label">旋转 / 翻转</span>
        <div className="icon-btn-row">
          <button
            type="button"
            className="icon-btn"
            onClick={() => rotate(-1)}
            title="向左旋转 90°"
            aria-label="向左旋转 90 度"
          >
            <RotateCcw size={16} />
          </button>
          <button
            type="button"
            className="icon-btn"
            onClick={() => rotate(1)}
            title="向右旋转 90°"
            aria-label="向右旋转 90 度"
          >
            <RotateCw size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${imageSettings.flipH ? 'on' : ''}`}
            onClick={() => onChange({ flipH: !imageSettings.flipH })}
            title="水平翻转"
            aria-label="水平翻转"
            aria-pressed={imageSettings.flipH}
          >
            <FlipHorizontal2 size={16} />
          </button>
          <button
            type="button"
            className={`icon-btn ${imageSettings.flipV ? 'on' : ''}`}
            onClick={() => onChange({ flipV: !imageSettings.flipV })}
            title="垂直翻转"
            aria-label="垂直翻转"
            aria-pressed={imageSettings.flipV}
          >
            <FlipVertical2 size={16} />
          </button>
          {imageSettings.rotation !== 0 && (
            <span className="mini-note">已旋转 {imageSettings.rotation}°</span>
          )}
        </div>
      </div>

      <div className="field">
        <div className="label-row">
          <label htmlFor="bg-mode">背景去除</label>
          <span className="value-tag">{BG_LABELS[imageSettings.bgMode]}</span>
        </div>
        <select
          id="bg-mode"
          value={imageSettings.bgMode}
          onChange={(e) => onChange({ bgMode: e.target.value as ImageSettings['bgMode'] })}
        >
          <option value="off">不处理（保留透明 / 原背景）</option>
          <option value="auto">自动识别边框主色</option>
          <option value="white">去除白色背景</option>
          <option value="black">去除黑色背景</option>
          <option value="custom">去除指定颜色</option>
        </select>
        {imageSettings.bgMode !== 'off' && (
          <div className="slider-row">
            <label htmlFor="bg-tol">容差</label>
            <input
              id="bg-tol"
              type="range"
              min={0}
              max={80}
              step={1}
              value={imageSettings.bgTolerance}
              onChange={(e) => onChange({ bgTolerance: Number(e.target.value) })}
            />
            <span className="mono-value">{imageSettings.bgTolerance}</span>
          </div>
        )}
        {imageSettings.bgMode === 'custom' && (
          <div className="color-input-row">
            <input
              type="color"
              value={/^#[0-9a-fA-F]{6}$/.test(imageSettings.bgColor) ? imageSettings.bgColor : '#FFFFFF'}
              onChange={(e) => onChange({ bgColor: e.target.value.toUpperCase() })}
              aria-label="背景目标颜色"
            />
            <span className="mono-value">{imageSettings.bgColor}</span>
          </div>
        )}
        <p className="field-hint">
          {imageSettings.bgMode === 'off'
            ? '透明 PNG 的透明区域会自动成为空白格；不透明图片则整张铺满。'
            : imageSettings.bgMode === 'auto'
              ? '取四边最多的颜色，从外向内去掉相近区域；边框多为透明时自动跳过。建议容差 10–35。'
              : '只去掉与边缘连通的相近颜色，主体内部同色会保留。容差越大去掉越多。'}
        </p>
      </div>

      <details className="mini-details">
        <summary>
          <span>
            <SlidersHorizontal size={14} /> 画面微调与采样
          </span>
          <span className="summary-meta">
            {SAMPLING_LABELS[imageSettings.sampling]}
            {adjusted ? ' · 已调整' : ''}
          </span>
        </summary>
        <div className="details-body">
          <div className="field">
            <label htmlFor="sampling">采样方式</label>
            <select
              id="sampling"
              value={imageSettings.sampling}
              onChange={(e) =>
                onChange({ sampling: e.target.value as ImageSettings['sampling'] })
              }
            >
              <option value="average">平滑平均（照片推荐）</option>
              <option value="dominant">主导色（像素画 / 线稿推荐）</option>
              <option value="nearest">像素硬边（1:1 像素画）</option>
            </select>
            <p className="field-hint">{samplingHint(imageSettings.sampling)}</p>
          </div>

          <div className="slider-row">
            <label htmlFor="brightness">亮度</label>
            <input
              id="brightness"
              type="range"
              min={-100}
              max={100}
              step={1}
              value={imageSettings.brightness}
              onChange={(e) => onChange({ brightness: Number(e.target.value) })}
            />
            <span className="mono-value">{imageSettings.brightness > 0 ? '+' : ''}{imageSettings.brightness}</span>
          </div>
          <div className="slider-row">
            <label htmlFor="contrast">对比度</label>
            <input
              id="contrast"
              type="range"
              min={-100}
              max={100}
              step={1}
              value={imageSettings.contrast}
              onChange={(e) => onChange({ contrast: Number(e.target.value) })}
            />
            <span className="mono-value">{imageSettings.contrast > 0 ? '+' : ''}{imageSettings.contrast}</span>
          </div>
          <div className="slider-row">
            <label htmlFor="saturation">饱和度</label>
            <input
              id="saturation"
              type="range"
              min={-100}
              max={100}
              step={1}
              value={imageSettings.saturation}
              onChange={(e) => onChange({ saturation: Number(e.target.value) })}
            />
            <span className="mono-value">{imageSettings.saturation > 0 ? '+' : ''}{imageSettings.saturation}</span>
          </div>
          {adjusted && (
            <button type="button" className="link-btn" onClick={resetLook}>
              重置画面调整（保留采样方式）
            </button>
          )}
        </div>
      </details>
    </SideSection>
  );
}
