// SPDX-License-Identifier: MIT
/**
 * 导出弹窗：打印 PDF / 高清 PNG / 矢量与数据 / 硬件与设备。
 *
 * 设计要点：
 * - 4 个标签页 + 右侧实时预览（页数、像素尺寸、设备映射、ZIP 内容等）；
 * - 下载统一走 Blob + a[download]；PDF 显示逐页渲染进度；
 * - BLE 明确提示：基于公开的 pindouban 协议文档 V1.3.0 生成、未经实机验证、
 *   个人使用免费、商用/收费集成需阅读原项目许可（商用需授权，非开源许可）；
 * - 键盘可达：Esc 关闭、Tab 焦点陷阱、标签页方向键切换、打开时焦点管理。
 */
import {
  useCallback,
  useEffect,
  useId,
  useMemo,
  useRef,
  useState,
  type ChangeEvent,
  type KeyboardEvent as ReactKeyboardEvent,
  type ReactNode,
} from 'react';
import { createPortal } from 'react-dom';
import {
  ArrowRight,
  Bluetooth,
  Check,
  Cpu,
  Download,
  FileCode,
  FileJson,
  FileSpreadsheet,
  Image as ImageIcon,
  Info,
  Layers,
  Loader2,
  Package,
  Palette,
  Printer,
  Ruler,
  ScanLine,
  Sparkles,
  TriangleAlert,
  X,
} from 'lucide-react';
import type { ExportContext } from '../types';
import { formatInt, formatMmValue } from '../lib/export/common';
import {
  DEFAULT_PDF_OPTIONS,
  PDF_MAX_PAGES,
  buildPdf,
  estimatePdf,
  type PdfOptions,
} from '../lib/export/pdf';
import {
  DEFAULT_BLOCKS_PNG_OPTIONS,
  DEFAULT_HARDWARE_PNG_OPTIONS,
  DEFAULT_PNG_OPTIONS,
  EMPTY_CELL_OPTIONS,
  planPngOutput,
  renderPatternPng,
  type PngKind,
  type PngOptions,
} from '../lib/export/png';
import {
  DEFAULT_SVG_OPTIONS,
  describeSvg,
  renderPatternSvg,
  type SvgKind,
  type SvgOptions,
} from '../lib/export/svg';
import {
  BLE_DEVICE_PRESETS,
  BLE_LICENSE_NOTE,
  BLE_PROTOCOL_SOURCE,
  BLE_PROTOCOL_VERSION,
  BLE_WARNING,
  buildBlePackage,
  checkBleFit,
} from '../lib/export/ble';
import { buildHardwareZip, hardwareZipFileList } from '../lib/export/hardware';
import { buildBomCsv, buildCoordsCsv, stringifyHardwareJson } from '../lib/export/data';
import { exportFileNames } from '../lib/export/names';

import './export-modal.css';

export type ExportModalTab = 'pdf' | 'png' | 'vector' | 'hardware';

export interface ExportModalProps {
  open: boolean;
  onClose: () => void;
  ctx: ExportContext;
  onNotify?: (msg: string, tone?: 'ok' | 'error') => void;
  /** 打开时定位到的标签页（默认 'pdf'）；open 变为 true 时同步 */
  initialTab?: 'pdf' | 'png' | 'vector' | 'hardware';
}

type BusyKind = 'pdf' | 'png' | 'hw-png' | 'svg' | 'data' | 'ble' | 'zip';

const TABS: Array<{
  id: ExportModalTab;
  label: string;
  icon: typeof Printer;
  hint: string;
}> = [
  { id: 'pdf', label: '打印 PDF', icon: Printer, hint: 'A4 / A3 · 1:1 · 封面 / BOM / 分色施工' },
  { id: 'png', label: '高清 PNG', icon: ImageIcon, hint: '标注图纸 / 纯色块 / 硬件底图' },
  { id: 'vector', label: '矢量与数据', icon: Layers, hint: 'SVG · BOM CSV · 坐标 CSV · 硬件 JSON' },
  { id: 'hardware', label: '硬件与设备', icon: Cpu, hint: '设备映射 · BLE 帧 · 硬件 ZIP' },
];

const BUSY_LABELS: Record<BusyKind, string> = {
  pdf: '正在渲染 PDF 页面…',
  png: '正在渲染 PNG…',
  'hw-png': '正在渲染硬件底图…',
  svg: '正在生成 SVG…',
  data: '正在整理数据文件…',
  ble: '正在生成 BLE 帧数据…',
  zip: '正在渲染硬件底图并打包 ZIP…',
};

const PNG_KIND_CARDS: Array<{
  id: PngKind;
  title: string;
  meta: string;
  desc: string;
  icon: typeof Printer;
}> = [
  { id: 'annotated', title: '标注图纸', meta: '分享 / 打印', desc: '标题、行列坐标、格内色号、图例与 BOM', icon: FileCode },
  { id: 'blocks', title: '纯色块', meta: '像素画 / 二次加工', desc: '无文字；可带网格 / 板线；空格可透明', icon: Layers },
  { id: 'hardware', title: '硬件底图', meta: '相机 / 机器视觉', desc: '静区、四角定位标记、按拼豆板对齐', icon: ScanLine },
];

const PDF_ENLARGE_OPTIONS = [
  { value: 1 as const, label: '1×', hint: '1:1' },
  { value: 1.5 as const, label: '1.5×', hint: '放大 1.5 倍' },
  { value: 2 as const, label: '2×', hint: '放大 2 倍' },
];

const PNG_CELL_OPTIONS: Record<PngKind, number[]> = {
  annotated: [36, 48, 64],
  blocks: [16, 24, 32, 48, 64],
  hardware: [16, 24, 32],
};

/* ========================================================================== */
/* 基础控件                                                                   */
/* ========================================================================== */

function Seg<T extends string | number>({
  value,
  options,
  onChange,
  ariaLabel,
  disabled,
}: {
  value: T;
  options: Array<{ value: T; label: string; hint?: string }>;
  onChange: (v: T) => void;
  ariaLabel: string;
  disabled?: boolean;
}) {
  const auto = useId().replace(/:/g, '');
  return (
    <div className="em-seg" role="radiogroup" aria-label={ariaLabel}>
      {options.map((o) => (
        <label key={String(o.value)} className={`em-seg-item${disabled ? ' is-disabled' : ''}`}>
          <input
            type="radio"
            name={`em-seg-${auto}`}
            value={String(o.value)}
            checked={value === o.value}
            disabled={disabled}
            onChange={() => onChange(o.value)}
          />
          <span className="em-seg-face">
            <span>{o.label}</span>
            {o.hint ? <small>{o.hint}</small> : null}
          </span>
        </label>
      ))}
    </div>
  );
}

function Switch({
  checked,
  onChange,
  label,
  hint,
  disabled,
}: {
  checked: boolean;
  onChange: (v: boolean) => void;
  label: string;
  hint?: string;
  disabled?: boolean;
}) {
  return (
    <label className={`em-switch${disabled ? ' is-disabled' : ''}`}>
      <input
        type="checkbox"
        checked={checked}
        disabled={disabled}
        onChange={(e: ChangeEvent<HTMLInputElement>) => onChange(e.target.checked)}
      />
      <span className="em-switch-track" aria-hidden="true">
        <span className="em-switch-thumb" />
      </span>
      <span className="em-switch-copy">
        <span className="em-switch-label">{label}</span>
        {hint ? <span className="em-switch-hint">{hint}</span> : null}
      </span>
    </label>
  );
}

function Stepper({
  value,
  min,
  max,
  step = 1,
  onChange,
  label,
  suffix,
  disabled,
}: {
  value: number;
  min: number;
  max: number;
  step?: number;
  onChange: (v: number) => void;
  label: string;
  suffix?: string;
  disabled?: boolean;
}) {
  return (
    <div className="em-stepper" role="group" aria-label={label}>
      <button
        type="button"
        className="em-stepper-btn"
        aria-label={`${label}：减少`}
        disabled={disabled || value <= min}
        onClick={() => onChange(Math.max(min, value - step))}
      >
        −
      </button>
      <span className="em-stepper-value" aria-live="polite">
        {value}
        {suffix ? <small>{suffix}</small> : null}
      </span>
      <button
        type="button"
        className="em-stepper-btn"
        aria-label={`${label}：增加`}
        disabled={disabled || value >= max}
        onClick={() => onChange(Math.min(max, value + step))}
      >
        +
      </button>
    </div>
  );
}

function Select<T extends string>({
  value,
  options,
  onChange,
  ariaLabel,
}: {
  value: T;
  options: Array<{ value: T; label: string }>;
  onChange: (v: T) => void;
  ariaLabel: string;
}) {
  return (
    <div className="em-select-wrap">
      <select
        className="em-select"
        aria-label={ariaLabel}
        value={value}
        onChange={(e: ChangeEvent<HTMLSelectElement>) => onChange(e.target.value as T)}
      >
        {options.map((o) => (
          <option key={o.value} value={o.value}>
            {o.label}
          </option>
        ))}
      </select>
    </div>
  );
}

function Alert({
  tone,
  title,
  children,
  icon,
}: {
  tone: 'amber' | 'error' | 'info' | 'warn' | 'ok';
  title?: string;
  children: ReactNode;
  icon?: ReactNode;
}) {
  return (
    <div className={`em-alert em-alert--${tone}`} role={tone === 'error' ? 'alert' : 'note'}>
      <span className="em-alert-icon" aria-hidden="true">
        {icon ?? (tone === 'info' || tone === 'ok' ? <Info size={16} /> : <TriangleAlert size={16} />)}
      </span>
      <div className="em-alert-body">
        {title ? <strong className="em-alert-title">{title}</strong> : null}
        {children}
      </div>
    </div>
  );
}

function Field({
  label,
  hint,
  children,
}: {
  label: string;
  hint?: string;
  children: ReactNode;
}) {
  return (
    <div className="em-field">
      <div className="em-field-label">{label}</div>
      <div className="em-field-control">
        {children}
        {hint ? <p className="em-field-hint">{hint}</p> : null}
      </div>
    </div>
  );
}

/* ========================================================================== */
/* 图案缩略图（Canvas 直绘，速度快、无文字）                                   */
/* ========================================================================== */

function PatternThumb({
  ctx,
  fill = false,
  ariaLabel,
}: {
  ctx: ExportContext;
  fill?: boolean;
  ariaLabel?: string;
}) {
  const ref = useRef<HTMLCanvasElement>(null);
  useEffect(() => {
    const canvas = ref.current;
    if (!canvas) return;
    const pattern = ctx.pattern;
    const W = Math.max(1, pattern.width);
    const H = Math.max(1, pattern.height);
    const px = Math.max(3, Math.min(24, Math.floor(620 / Math.max(W, H))));
    canvas.width = W * px;
    canvas.height = H * px;
    const c = canvas.getContext('2d');
    if (!c) return;
    const map = new Map(ctx.palette.colors.map((cl) => [cl.code, cl]));
    for (let r = 0; r < H; r++) {
      for (let col = 0; col < W; col++) {
        const code = pattern.cells[r * W + col];
        c.fillStyle = code == null ? '#F2ECDF' : map.get(code)?.hex ?? '#CCCCCC';
        c.fillRect(col * px, r * px, px, px);
      }
    }
  }, [ctx.pattern, ctx.palette]);
  return (
    <canvas
      ref={ref}
      className={`em-thumb-canvas${fill ? ' em-thumb-canvas--fill' : ''}`}
      role={ariaLabel ? 'img' : undefined}
      aria-label={ariaLabel}
      aria-hidden={ariaLabel ? undefined : true}
    />
  );
}

/* ========================================================================== */
/* 下载工具                                                                   */
/* ========================================================================== */

function triggerDownload(blob: Blob, filename: string): void {
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = filename;
  a.rel = 'noopener';
  a.style.display = 'none';
  document.body.appendChild(a);
  a.click();
  a.remove();
  window.setTimeout(() => URL.revokeObjectURL(url), 5000);
}

function textBlob(text: string, mime: string): Blob {
  return new Blob([text], { type: mime });
}

function formatMb(bytes: number): string {
  if (bytes >= 1024 * 1024) return `${(bytes / 1024 / 1024).toFixed(1)} MB`;
  return `${Math.max(1, Math.round(bytes / 1024))} KB`;
}

function clampInt(raw: string, min: number, max: number): number {
  const n = Math.round(Number(raw));
  if (!Number.isFinite(n)) return min;
  return Math.min(max, Math.max(min, n));
}

/* ========================================================================== */
/* 主组件                                                                     */
/* ========================================================================== */

export function ExportModal({
  open,
  onClose,
  ctx,
  onNotify,
  initialTab = 'pdf',
}: ExportModalProps) {
  const uid = useId().replace(/:/g, '');
  const dialogRef = useRef<HTMLDivElement>(null);
  const prevFocusRef = useRef<HTMLElement | null>(null);
  const prevOpenRef = useRef(false);
  const onCloseRef = useRef(onClose);
  onCloseRef.current = onClose;
  const notifyRef = useRef(onNotify);
  notifyRef.current = onNotify;

  const runToken = useRef(0);
  const busyRef = useRef<BusyKind | null>(null);

  /* ---------------- 标签与状态 ---------------- */
  const [tab, setTab] = useState<ExportModalTab>(initialTab);
  const [busy, setBusy] = useState<BusyKind | null>(null);
  const [progress, setProgress] = useState<{ done: number; total: number; label: string } | null>(null);
  const [error, setError] = useState<string | null>(null);

  /* PDF */
  const [pdf, setPdf] = useState<PdfOptions>(() => ({
    ...DEFAULT_PDF_OPTIONS,
    // 2.6mm 小豆在 1:1 时格内色号只有约 1mm，打印几乎不可读，默认关闭；需要读码可开启或印 200%。
    showCodes: ctx.placement.board.pitchMm >= 4,
  }));

  /* PNG（标注 / 纯色块共用尺寸与网格开关；硬件底图独立参数，与硬件页共用） */
  const [pngKind, setPngKind] = useState<PngKind>('annotated');
  const [pngCell, setPngCell] = useState(48);
  const [pngShowCodes, setPngShowCodes] = useState(true);
  const [pngShowCoordinates, setPngShowCoordinates] = useState(true);
  const [pngShowGrid, setPngShowGrid] = useState(true);
  const [pngShowBoardLines, setPngShowBoardLines] = useState(true);
  const [pngShowLegend, setPngShowLegend] = useState(true);
  const [pngShowBom, setPngShowBom] = useState(true);
  const [blockEmpty, setBlockEmpty] = useState<PngOptions['emptyCells']>('transparent');
  const [hwCell, setHwCell] = useState(24);
  const [hwQuiet, setHwQuiet] = useState(2);
  const [hwFiducials, setHwFiducials] = useState(true);
  const [hwEmpty, setHwEmpty] = useState<PngOptions['emptyCells']>('transparent');

  /* SVG */
  const [svgKind, setSvgKind] = useState<SvgKind>('annotated');
  const [svgShowCodes, setSvgShowCodes] = useState(true);
  const [svgShowCoordinates, setSvgShowCoordinates] = useState(true);
  const [svgShowGrid, setSvgShowGrid] = useState(true);
  const [svgShowBoardLines, setSvgShowBoardLines] = useState(true);

  /* BLE */
  const [blePreset, setBlePreset] = useState('104');
  const [bleCustomW, setBleCustomW] = useState(104);
  const [bleCustomH, setBleCustomH] = useState(104);
  const [bleCenter, setBleCenter] = useState(true);

  /* ---------------- 打开/关闭联动 ---------------- */
  useEffect(() => {
    const becameOpen = open && !prevOpenRef.current;
    if (becameOpen) {
      setTab(initialTab);
      setError(null);
      setProgress(null);
      busyRef.current = null;
      setBusy(null);
    }
    if (!open) {
      runToken.current += 1;
      busyRef.current = null;
      setBusy(null);
      setProgress(null);
    }
    prevOpenRef.current = open;
  }, [open, initialTab]);

  const handleClose = useCallback(() => {
    runToken.current += 1;
    busyRef.current = null;
    onCloseRef.current();
  }, []);

  /* 焦点管理：打开时聚焦对话框；Esc 关闭；Tab 焦点陷阱；关闭后还原焦点 */
  useEffect(() => {
    if (!open) return;
    const dialog = dialogRef.current;
    prevFocusRef.current = (document.activeElement as HTMLElement | null) ?? null;
    const focusTimer = window.setTimeout(() => {
      dialog?.focus({ preventScroll: true });
    }, 30);
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';

    const focusable = (): HTMLElement[] => {
      if (!dialog) return [];
      const nodes = dialog.querySelectorAll<HTMLElement>(
        'a[href], button:not([disabled]), input:not([disabled]), select:not([disabled]), textarea:not([disabled]), [tabindex]:not([tabindex="-1"])',
      );
      return Array.from(nodes).filter(
        (el) => el.offsetParent !== null || el === document.activeElement,
      );
    };

    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        e.stopPropagation();
        handleClose();
        return;
      }
      if (e.key !== 'Tab') return;
      const list = focusable();
      if (list.length === 0) {
        e.preventDefault();
        dialog?.focus();
        return;
      }
      const first = list[0];
      const last = list[list.length - 1];
      const active = document.activeElement as HTMLElement | null;
      if (e.shiftKey) {
        if (active === first || active === dialog || !dialog?.contains(active)) {
          e.preventDefault();
          last.focus();
        }
      } else if (active === last) {
        e.preventDefault();
        first.focus();
      }
    };

    document.addEventListener('keydown', onKeyDown, true);
    return () => {
      window.clearTimeout(focusTimer);
      document.removeEventListener('keydown', onKeyDown, true);
      document.body.style.overflow = prevOverflow;
      const prev = prevFocusRef.current;
      if (prev && typeof prev.focus === 'function' && document.contains(prev)) {
        window.setTimeout(() => prev.focus({ preventScroll: true }), 0);
      }
    };
  }, [open, handleClose]);

  /* ---------------- 派生数据 ---------------- */
  const beadCount = useMemo(() => {
    let n = 0;
    for (const c of ctx.pattern.cells) if (c != null) n++;
    return n;
  }, [ctx.pattern.cells]);
  const colorSet = useMemo(() => {
    const s = new Set<string>();
    for (const c of ctx.pattern.cells) if (c != null) s.add(c);
    return s;
  }, [ctx.pattern.cells]);

  const names = useMemo(() => exportFileNames(ctx), [ctx]);

  const pngOpts: PngOptions = useMemo(() => {
    if (pngKind === 'hardware') {
      return {
        ...DEFAULT_HARDWARE_PNG_OPTIONS,
        cellPx: hwCell,
        quietZoneCells: hwQuiet,
        fiducials: hwFiducials,
        emptyCells: hwEmpty,
      };
    }
    if (pngKind === 'blocks') {
      return {
        ...DEFAULT_BLOCKS_PNG_OPTIONS,
        cellPx: pngCell,
        showGrid: pngShowGrid,
        showBoardLines: pngShowBoardLines,
        emptyCells: blockEmpty,
      };
    }
    return {
      ...DEFAULT_PNG_OPTIONS,
      cellPx: pngCell,
      showCodes: pngShowCodes,
      showCoordinates: pngShowCoordinates,
      showGrid: pngShowGrid,
      showBoardLines: pngShowBoardLines,
      showLegend: pngShowLegend,
      showBom: pngShowBom,
    };
  }, [
    pngKind,
    hwCell,
    hwQuiet,
    hwFiducials,
    hwEmpty,
    pngCell,
    pngShowGrid,
    pngShowBoardLines,
    blockEmpty,
    pngShowCodes,
    pngShowCoordinates,
    pngShowLegend,
    pngShowBom,
  ]);

  const hwPngOpts: PngOptions = useMemo(
    () => ({
      ...DEFAULT_HARDWARE_PNG_OPTIONS,
      cellPx: hwCell,
      quietZoneCells: hwQuiet,
      fiducials: hwFiducials,
      emptyCells: hwEmpty,
    }),
    [hwCell, hwQuiet, hwFiducials, hwEmpty],
  );

  const svgOpts: SvgOptions = useMemo(
    () => ({
      kind: svgKind,
      showCodes: svgKind === 'annotated' ? svgShowCodes : false,
      showCoordinates: svgKind === 'annotated' ? svgShowCoordinates : false,
      showGrid: svgShowGrid,
      showBoardLines: svgShowBoardLines,
    }),
    [svgKind, svgShowCodes, svgShowCoordinates, svgShowGrid, svgShowBoardLines],
  );

  const deviceW = blePreset === 'custom' ? clampInt(String(bleCustomW), 1, 256) : Number(blePreset);
  const deviceH = blePreset === 'custom' ? clampInt(String(bleCustomH), 1, 256) : Number(blePreset);

  const pdfEst = useMemo(() => {
    try {
      return estimatePdf(ctx, pdf);
    } catch {
      return null;
    }
  }, [ctx, pdf]);

  const pngPlan = useMemo(() => {
    try {
      return planPngOutput(ctx, pngOpts);
    } catch {
      return null;
    }
  }, [ctx, pngOpts]);

  const hwPlan = useMemo(() => {
    try {
      return planPngOutput(ctx, hwPngOpts);
    } catch {
      return null;
    }
  }, [ctx, hwPngOpts]);

  const svgInfo = useMemo(() => {
    try {
      return describeSvg(ctx, svgOpts);
    } catch {
      return null;
    }
  }, [ctx, svgOpts]);

  const svgString = useMemo(() => {
    if (tab !== 'vector') return '';
    try {
      return renderPatternSvg(ctx, svgOpts);
    } catch {
      return '';
    }
  }, [tab, ctx, svgOpts]);

  const svgViewBox = useMemo(() => {
    const m = svgString.match(/viewBox="0 0 ([\d.]+) ([\d.]+)"/);
    return m ? { w: Number(m[1]), h: Number(m[2]) } : null;
  }, [svgString]);

  const svgBytes = useMemo(() => {
    if (!svgString) return 0;
    return new TextEncoder().encode(svgString).length;
  }, [svgString]);

  const bleFit = useMemo(
    () => checkBleFit(ctx, deviceW, deviceH, bleCenter),
    [ctx, deviceW, deviceH, bleCenter],
  );

  const blePkg = useMemo(() => {
    if (tab !== 'hardware' || !bleFit.ok) return null;
    try {
      return buildBlePackage(ctx, { deviceWidth: deviceW, deviceHeight: deviceH, center: bleCenter });
    } catch {
      return null;
    }
  }, [tab, ctx, bleFit.ok, deviceW, deviceH, bleCenter]);

  const zipFiles = useMemo(() => {
    return hardwareZipFileList(bleFit.ok).map((f) => {
      if (f.name !== 'pattern-hardware.png') return f;
      const marks = hwQuiet > 0 && hwFiducials ? '四角定位标记' : '无定位标记';
      return {
        ...f,
        desc: `硬件识别底图（${hwCell} px/格 · 静区 ${hwQuiet} · ${marks} · ${EMPTY_CELL_OPTIONS.find((o) => o.value === hwEmpty)?.label ?? hwEmpty}）`,
      };
    });
  }, [bleFit.ok, hwCell, hwQuiet, hwFiducials, hwEmpty]);

  const orientationLabel = pdfEst?.orientation === 'landscape' ? '横版' : '竖版';
  const pdfTooMany = !!pdfEst && pdfEst.pages > 30;
  const pdfOverLimit = !!pdfEst && pdfEst.pages > PDF_MAX_PAGES;
  const activeWarnings = pngPlan?.warnings ?? [];

  const tabMeta = (id: ExportModalTab): string => {
    switch (id) {
      case 'pdf':
        return pdfEst ? `共 ${pdfEst.pages} 页` : '—';
      case 'png':
        return pngPlan ? `${pngPlan.width}×${pngPlan.height} px` : '—';
      case 'vector':
        return 'SVG · CSV · JSON';
      case 'hardware':
        return `${deviceW}×${deviceH} · ${bleFit.ok ? '可容纳' : '超出设备'}`;
      default:
        return '';
    }
  };

  /* ---------------- 动作 ---------------- */
  const runAction = useCallback(
    async (kind: BusyKind, fn: (token: number) => Promise<string>) => {
      if (busyRef.current) return;
      const token = ++runToken.current;
      busyRef.current = kind;
      setBusy(kind);
      setError(null);
      setProgress(null);
      try {
        const msg = await fn(token);
        if (token === runToken.current && msg) notifyRef.current?.(msg, 'ok');
      } catch (err) {
        if (token === runToken.current) {
          const m = err instanceof Error ? err.message : String(err);
          const text = m || '导出失败，请重试。';
          setError(text);
          notifyRef.current?.(text, 'error');
        }
      } finally {
        if (token === runToken.current) {
          busyRef.current = null;
          setBusy(null);
          setProgress(null);
        }
      }
    },
    [],
  );

  const downloadPdf = () => {
    if (!pdfEst || pdfOverLimit) return;
    void runAction('pdf', async (token) => {
      const captured: PdfOptions = { ...pdf };
      const est = estimatePdf(ctx, captured);
      setProgress({ done: 0, total: est.pages, label: '准备渲染…' });
      const blob = await buildPdf(ctx, captured, (done, total, label) => {
        if (token === runToken.current) setProgress({ done, total, label });
      });
      if (token !== runToken.current) return '';
      triggerDownload(blob, names.printPdf);
      return `PDF 已生成并开始下载（共 ${est.pages} 页，${formatMb(blob.size)}）`;
    });
  };

  const downloadPng = () => {
    const opts = pngOpts;
    const kind = pngKind;
    const plan = pngPlan;
    if (!plan) return;
    void runAction('png', async (token) => {
      const blob = await renderPatternPng(ctx, opts);
      if (token !== runToken.current) return '';
      const filename =
        kind === 'annotated' ? names.patternPng : kind === 'blocks' ? names.blocksPng : names.hardwarePng;
      triggerDownload(blob, filename);
      return `PNG 已导出（${plan.width} × ${plan.height} px，${formatMb(blob.size)}）`;
    });
  };

  const downloadHardwarePng = () => {
    const opts = hwPngOpts;
    const plan = hwPlan;
    if (!plan) return;
    void runAction('hw-png', async (token) => {
      const blob = await renderPatternPng(ctx, opts);
      if (token !== runToken.current) return '';
      triggerDownload(blob, names.hardwarePng);
      return `硬件底图已导出（${plan.width} × ${plan.height} px，静区 ${hwQuiet} 格）`;
    });
  };

  const downloadSvg = () => {
    const opts = svgOpts;
    const kind = svgKind;
    void runAction('svg', async (token) => {
      const svg = renderPatternSvg(ctx, opts);
      if (token !== runToken.current) return '';
      const filename = kind === 'annotated' ? names.patternSvg : names.blocksSvg;
      triggerDownload(textBlob(svg, 'image/svg+xml;charset=utf-8'), filename);
      return `SVG 已导出（${formatMb(new Blob([svg]).size)}，单位 mm）`;
    });
  };

  const downloadData = (kind: 'bom' | 'coords' | 'json') => {
    void runAction('data', async (token) => {
      if (kind === 'bom') {
        const csv = buildBomCsv(ctx);
        if (token !== runToken.current) return '';
        triggerDownload(textBlob(csv, 'text/csv;charset=utf-8'), names.bomCsv);
        return `BOM CSV 已导出（${colorSet.size} 色）`;
      }
      if (kind === 'coords') {
        const csv = buildCoordsCsv(ctx);
        if (token !== runToken.current) return '';
        triggerDownload(textBlob(csv, 'text/csv;charset=utf-8'), names.coordsCsv);
        return `坐标 CSV 已导出（${beadCount} 颗豆）`;
      }
      const json = stringifyHardwareJson(ctx);
      if (token !== runToken.current) return '';
      triggerDownload(textBlob(json, 'application/json;charset=utf-8'), names.hardwareJson);
      return '硬件 JSON 已导出（含校验和）';
    });
  };

  const downloadBle = () => {
    if (!bleFit.ok) return;
    const pkg = blePkg;
    void runAction('ble', async (token) => {
      const p =
        pkg ?? buildBlePackage(ctx, { deviceWidth: deviceW, deviceHeight: deviceH, center: bleCenter });
      if (token !== runToken.current) return '';
      triggerDownload(
        new Blob([p.bin as unknown as BlobPart], { type: 'application/octet-stream' }),
        names.bleBin,
      );
      return `BLE 帧数据已导出（${p.frames.length} 包 / ${p.bin.length} 字节）`;
    });
  };

  const downloadBleManifest = () => {
    if (!bleFit.ok) return;
    const pkg = blePkg;
    void runAction('data', async (token) => {
      const p =
        pkg ?? buildBlePackage(ctx, { deviceWidth: deviceW, deviceHeight: deviceH, center: bleCenter });
      if (token !== runToken.current) return '';
      triggerDownload(
        textBlob(`${JSON.stringify(p.manifest, null, 2)}\n`, 'application/json;charset=utf-8'),
        names.bleManifest,
      );
      return 'BLE manifest 已导出';
    });
  };

  const downloadZip = () => {
    if (!hwPlan) return;
    const hwOpts = hwPngOpts;
    const bleOpts = bleFit.ok
      ? { deviceWidth: deviceW, deviceHeight: deviceH, center: bleCenter }
      : undefined;
    void runAction('zip', async (token) => {
      const blob = await buildHardwareZip(ctx, hwOpts, bleOpts);
      if (token !== runToken.current) return '';
      triggerDownload(blob, names.hardwareZip);
      return `硬件数据包已导出（${formatMb(blob.size)}，${bleOpts ? '含 BLE 与 manifest' : '不含 BLE'}）`;
    });
  };

  /* 标签方向键 */
  const onTabsKeyDown = (e: ReactKeyboardEvent<HTMLDivElement>) => {
    const idx = TABS.findIndex((t) => t.id === tab);
    let next = idx;
    if (e.key === 'ArrowRight') next = (idx + 1) % TABS.length;
    else if (e.key === 'ArrowLeft') next = (idx - 1 + TABS.length) % TABS.length;
    else if (e.key === 'Home') next = 0;
    else if (e.key === 'End') next = TABS.length - 1;
    else return;
    e.preventDefault();
    const target = TABS[next];
    setTab(target.id);
    setError(null);
    document.getElementById(`${uid}-tab-${target.id}`)?.focus();
  };

  /* ---------------- 页脚信息 / 按钮 ---------------- */
  const footerInfo = (() => {
    switch (tab) {
      case 'pdf':
        if (!pdfEst) return '—';
        return `${pdfEst.pages} 页 · ${pdfEst.paper.toUpperCase()} ${orientationLabel} · ${
          pdf.scaleMode === 'fit'
            ? '适应页面'
            : pdf.enlarge === 1
              ? '1:1 实际大小'
              : `放大 ${pdf.enlarge}×`
        }`;
      case 'png':
        return pngPlan
          ? `${pngPlan.width} × ${pngPlan.height} px · ${pngPlan.cellPx} px/格${pngPlan.scaled ? '（自动缩放）' : ''}`
          : '—';
      case 'vector':
        return svgInfo ? `${svgInfo.groups} 色组 · ${svgInfo.cols}×${svgInfo.rows} 格 · 单位 mm` : '—';
      case 'hardware':
        return `${deviceW}×${deviceH} 设备 · 工作区 ${ctx.placement.workspaceWidth}×${ctx.placement.workspaceHeight} · ${
          bleFit.ok ? (blePkg ? `${blePkg.frames.length} 包 BLE` : 'BLE 可容纳') : 'BLE 不可用'
        }`;
      default:
        return '';
    }
  })();

  const downloadDisabled = !!busy;

  const footerActions = (() => {
    if (tab === 'pdf') {
      return (
        <button
          type="button"
          className="em-btn em-btn--primary"
          onClick={downloadPdf}
          disabled={downloadDisabled || !pdfEst || pdfOverLimit}
          title={names.printPdf}
        >
          {busy === 'pdf' ? <Loader2 size={15} className="em-spin" /> : <Download size={15} />}
          {busy === 'pdf' ? '正在生成 PDF…' : '生成并下载 PDF'}
          {busy !== 'pdf' ? <ArrowRight size={14} /> : null}
        </button>
      );
    }
    if (tab === 'png') {
      return (
        <button
          type="button"
          className="em-btn em-btn--primary"
          onClick={downloadPng}
          disabled={downloadDisabled || !pngPlan}
          title={
            pngKind === 'annotated'
              ? names.patternPng
              : pngKind === 'blocks'
                ? names.blocksPng
                : names.hardwarePng
          }
        >
          {busy === 'png' ? <Loader2 size={15} className="em-spin" /> : <Download size={15} />}
          {busy === 'png' ? '正在渲染 PNG…' : '下载 PNG'}
          {busy !== 'png' ? <ArrowRight size={14} /> : null}
        </button>
      );
    }
    if (tab === 'vector') {
      return (
        <button
          type="button"
          className="em-btn em-btn--primary"
          onClick={downloadSvg}
          disabled={downloadDisabled || !svgString}
          title={svgKind === 'annotated' ? names.patternSvg : names.blocksSvg}
        >
          {busy === 'svg' ? <Loader2 size={15} className="em-spin" /> : <Download size={15} />}
          {busy === 'svg' ? '正在生成 SVG…' : '下载 SVG'}
          {busy !== 'svg' ? <ArrowRight size={14} /> : null}
        </button>
      );
    }
    return (
      <>
        <button
          type="button"
          className="em-btn em-btn--ghost"
          onClick={downloadBle}
          disabled={downloadDisabled || !bleFit.ok || !blePkg}
          title={bleFit.ok ? names.bleBin : bleFit.reason ?? '当前设备无法容纳工作区'}
        >
          {busy === 'ble' ? <Loader2 size={15} className="em-spin" /> : <Bluetooth size={15} />}
          {busy === 'ble' ? '正在生成…' : '仅下载 BLE .bin'}
        </button>
        <button
          type="button"
          className="em-btn em-btn--primary"
          onClick={downloadZip}
          disabled={downloadDisabled || !hwPlan}
          title={names.hardwareZip}
        >
          {busy === 'zip' ? <Loader2 size={15} className="em-spin" /> : <Package size={15} />}
          {busy === 'zip' ? '正在打包 ZIP…' : '下载硬件包 ZIP'}
          {busy !== 'zip' ? <ArrowRight size={14} /> : null}
        </button>
      </>
    );
  })();

  if (!open) return null;

  const landscapePaper = pdfEst?.orientation === 'landscape';

  /* ====================================================================== */
  /* 渲染                                                                   */
  /* ====================================================================== */

  return createPortal(
    <div
      className="em-overlay"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) handleClose();
      }}
    >
      <section
        className="em-dialog"
        role="dialog"
        aria-modal="true"
        aria-labelledby={`${uid}-title`}
        aria-describedby={`${uid}-desc`}
        ref={dialogRef}
        tabIndex={-1}
      >
        {/* 头部 */}
        <header className="em-head">
          <div className="em-head-copy">
            <div className="em-eyebrow">
              <span className="em-eyebrow-dot" aria-hidden="true" />
              导出中心
              <span className="em-eyebrow-sep">/</span>
              {ctx.placement.board.shortName} × {ctx.placement.boardCount}
              <span className="em-eyebrow-sep">/</span>
              {ctx.palette.shortName || ctx.palette.name}
            </div>
            <h2 id={`${uid}-title`} className="em-title">
              导出「{ctx.title || '未命名图纸'}」
            </h2>
            <p id={`${uid}-desc`} className="em-sub">
              {ctx.pattern.width} × {ctx.pattern.height} 格 ·{' '}
              {beadCount > 0 ? `${formatInt(beadCount)} 颗 · ${colorSet.size} 色` : '空白图纸'} · 成品{' '}
              {formatMmValue(ctx.placement.patternWidthMm)} × {formatMmValue(ctx.placement.patternHeightMm)} mm
              {pdfEst ? ` · 打印包 ${pdfEst.pages} 页` : ''}
            </p>
          </div>
          <button type="button" className="em-close" onClick={handleClose} aria-label="关闭导出弹窗">
            <X size={18} />
          </button>
        </header>

        {/* 标签 */}
        <div className="em-tabs" role="tablist" aria-label="导出类型" onKeyDown={onTabsKeyDown}>
          {TABS.map((t) => {
            const Icon = t.icon;
            const active = tab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                role="tab"
                id={`${uid}-tab-${t.id}`}
                aria-selected={active}
                aria-controls={`${uid}-panel`}
                tabIndex={active ? 0 : -1}
                className={`em-tab${active ? ' is-active' : ''}`}
                onClick={() => {
                  setTab(t.id);
                  setError(null);
                }}
              >
                <span className="em-tab-icon" aria-hidden="true">
                  <Icon size={17} />
                </span>
                <span className="em-tab-copy">
                  <span className="em-tab-label">{t.label}</span>
                  <span className="em-tab-meta">{tabMeta(t.id)}</span>
                </span>
              </button>
            );
          })}
        </div>

        {/* 主体 */}
        <div
          className="em-body"
          id={`${uid}-panel`}
          role="tabpanel"
          aria-labelledby={`${uid}-tab-${tab}`}
          tabIndex={0}
        >
          <div className="em-main">
            {/* ============================ 打印 PDF ============================ */}
            {tab === 'pdf' && (
              <>
                <section className="em-section">
                  <div className="em-section-head">
                    <h3>纸张与方向</h3>
                    <p>300 DPI 排版；页脚带 50 mm 校准尺；页眉标注板号与行列范围。</p>
                  </div>
                  <Field label="纸张">
                    <Seg
                      ariaLabel="纸张大小"
                      value={pdf.paper}
                      options={[
                        { value: 'a4', label: 'A4', hint: '210 × 297 mm' },
                        { value: 'a3', label: 'A3', hint: '297 × 420 mm' },
                      ]}
                      onChange={(paper) => setPdf((p) => ({ ...p, paper }))}
                    />
                  </Field>
                  <Field
                    label="方向"
                    hint={
                      pdf.orientation === 'auto'
                        ? `自动：比较竖/横版页数与版心贴合度${pdfEst ? `，本次为${orientationLabel}` : ''}。`
                        : undefined
                    }
                  >
                    <Seg
                      ariaLabel="页面方向"
                      value={pdf.orientation}
                      options={[
                        { value: 'auto', label: '自动' },
                        { value: 'portrait', label: '竖版' },
                        { value: 'landscape', label: '横版' },
                      ]}
                      onChange={(orientation) => setPdf((p) => ({ ...p, orientation }))}
                    />
                  </Field>
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>比例与分页</h3>
                    <p>1:1 实际大小按钉距精确排版；页脚 50 mm 标尺可用于核对打印缩放。</p>
                  </div>
                  <Field label="打印比例">
                    <Seg
                      ariaLabel="打印比例"
                      value={pdf.scaleMode}
                      options={[
                        { value: 'actual', label: '1:1 实际大小', hint: '可按 1.5× / 2× 放大' },
                        { value: 'fit', label: '适应页面', hint: '整页缩放，省纸' },
                      ]}
                      onChange={(scaleMode) => setPdf((p) => ({ ...p, scaleMode }))}
                    />
                  </Field>
                  {pdf.scaleMode === 'actual' ? (
                    <Field label="放大倍数" hint="每格实际尺寸 = 钉距 × 放大倍数；1× 即 1:1。">
                      <Seg
                        ariaLabel="放大倍数"
                        value={pdf.enlarge}
                        options={PDF_ENLARGE_OPTIONS}
                        onChange={(enlarge) => setPdf((p) => ({ ...p, enlarge }))}
                      />
                    </Field>
                  ) : (
                    <p className="em-note">
                      <Info size={14} aria-hidden="true" />
                      适应页面下每页自动缩放到版心，放大倍数不生效。
                    </p>
                  )}
                  <Switch
                    checked={pdf.boardPaging}
                    onChange={(boardPaging) => setPdf((p) => ({ ...p, boardPaging }))}
                    label="一页一块板（按拼豆板分页）"
                    hint="按分板切片输出，每页标注板号与行列范围。关闭后：适应页面 = 整图一页；1:1 = 按可打印区域分页。1:1 单板放不下时会自动回退并提示。"
                  />
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>版面内容</h3>
                    <p>封面含标题、统计、图案/原图预览、板图页码示意与校准尺；BOM 与分色施工图独立成页。</p>
                  </div>
                  <Switch
                    checked={pdf.includeCover}
                    onChange={(includeCover) => setPdf((p) => ({ ...p, includeCover }))}
                    label="封面"
                    hint="标题、统计、图案预览、板图/页码示意、50 mm 校准尺与打印提示"
                  />
                  <Switch
                    checked={pdf.includeSource && pdf.includeCover}
                    disabled={!pdf.includeCover}
                    onChange={(includeSource) => setPdf((p) => ({ ...p, includeSource }))}
                    label="封面附原图缩略图"
                    hint={
                      !ctx.sourceDataUrl
                        ? '当前工程未提供原图（sourceDataUrl），将不显示原图缩略图'
                        : pdf.includeCover
                          ? '封面会附上原图缩略图，方便对照配色'
                          : '需先开启封面'
                    }
                  />
                  <Switch
                    checked={pdf.includeBom}
                    onChange={(includeBom) => setPdf((p) => ({ ...p, includeBom }))}
                    label="备料清单 BOM"
                    hint="多列自动分页，含色块、色号、名称、颗数、占比；有备料记录时显示已有 / 还差"
                  />
                  <Switch
                    checked={pdf.includeColorSteps}
                    onChange={(includeColorSteps) => setPdf((p) => ({ ...p, includeColorSteps }))}
                    label="分色施工图"
                    hint="按用量降序把色号分组，每组一页；本页色全彩，其余色淡化 60%，方便逐色拼装"
                  />
                  {pdf.includeColorSteps ? (
                    <Field label="每组色号" hint="每页最多放几个色号（按用量降序分组）。">
                      <Stepper
                        label="每组色号数"
                        value={pdf.colorStepGroupSize}
                        min={1}
                        max={24}
                        onChange={(v) => setPdf((p) => ({ ...p, colorStepGroupSize: v }))}
                        suffix=" 色 / 页"
                      />
                    </Field>
                  ) : null}
                  <div className="em-toggle-grid">
                    <Switch
                      checked={pdf.showCodes}
                      onChange={(showCodes) => setPdf((p) => ({ ...p, showCodes }))}
                  label="格内色号"
                  hint={
                    ctx.placement.board.pitchMm < 4
                      ? '2.6mm 1:1 时色号约 1mm，默认关闭；可开启或印 200% 读码版'
                      : '在小格内显示色号；极小格会自动缩小或省略'
                  }
                    />
                    <Switch
                      checked={pdf.showCoordinates}
                      onChange={(showCoordinates) => setPdf((p) => ({ ...p, showCoordinates }))}
                      label="行列坐标"
                      hint="每 5 格 + 边缘标注工作区行/列号"
                    />
                  </div>
                </section>

                {pdfTooMany && !pdfOverLimit ? (
                  <Alert tone="amber" title={`预计共 ${pdfEst?.pages} 页，超过 30 页`}>
                    <p>
                      建议改用 A3、降低放大倍数、关闭分色施工图或减少拼豆板数量，避免打印与装订负担过重。
                    </p>
                  </Alert>
                ) : null}
                {pdfOverLimit ? (
                  <Alert tone="error" title={`预计共 ${pdfEst?.pages} 页，超过单次生成上限 ${PDF_MAX_PAGES} 页`}>
                    <p>请改用 A3、选择“适应页面”、关闭分色施工图或减少拼豆板数量后再生成。</p>
                  </Alert>
                ) : null}
              </>
            )}

            {/* ============================ 高清 PNG ============================ */}
            {tab === 'png' && (
              <>
                <section className="em-section">
                  <div className="em-section-head">
                    <h3>输出类型</h3>
                    <p>所有 PNG 均为无损像素图；标注图以图案本体绘制，不扩展整板空白。</p>
                  </div>
                  <div className="em-kind-grid" role="radiogroup" aria-label="PNG 类型">
                    {PNG_KIND_CARDS.map((k) => {
                      const Icon = k.icon;
                      const active = pngKind === k.id;
                      return (
                        <label key={k.id} className={`em-kind${active ? ' is-active' : ''}`}>
                          <input
                            type="radio"
                            name={`${uid}-pngkind`}
                            checked={active}
                            onChange={() => setPngKind(k.id)}
                          />
                          <span className="em-kind-face">
                            <span className="em-kind-icon" aria-hidden="true">
                              <Icon size={18} />
                            </span>
                            <span className="em-kind-copy">
                              <span className="em-kind-title">
                                {k.title}
                                <small>{k.meta}</small>
                              </span>
                              <span className="em-kind-desc">{k.desc}</span>
                            </span>
                            <span className="em-kind-check" aria-hidden="true">
                              <Check size={12} />
                            </span>
                          </span>
                        </label>
                      );
                    })}
                  </div>
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>{pngKind === 'annotated' ? '标注图纸' : pngKind === 'blocks' ? '纯色块' : '硬件底图'}</h3>
                    <p>
                      {pngKind === 'annotated'
                        ? '含标题、行列坐标、格内色号、图例与 BOM；底部按用量列出备料清单。'
                        : pngKind === 'blocks'
                          ? '不含文字；可叠加网格 / 板线；空单元格可透明、白色或哑光暖灰。'
                          : '无文字、无网格、无抗锯齿，整数格纯 palette 颜色；含静区与四角黑白定位标记。'}
                    </p>
                  </div>

                  <Field
                    label="每格像素"
                    hint={
                      pngKind === 'hardware'
                        ? '硬件底图建议 16 / 24 / 32 px；与「硬件与设备」页共用参数。'
                        : pngKind === 'blocks'
                          ? '建议 16–64 px；超大画布会自动降低每格像素以满足预算。'
                          : '建议 36–64 px；每格越大，色号与文字越清晰。'
                    }
                  >
                    <Seg
                      ariaLabel="每格像素"
                      value={pngKind === 'hardware' ? hwCell : pngCell}
                      options={PNG_CELL_OPTIONS[pngKind].map((v) => ({
                        value: v,
                        label: `${v} px`,
                      }))}
                      onChange={(v) => {
                        if (pngKind === 'hardware') setHwCell(v);
                        else setPngCell(v);
                      }}
                    />
                  </Field>

                  {pngKind === 'annotated' ? (
                    <>
                      <div className="em-toggle-grid">
                        <Switch checked={pngShowCodes} onChange={setPngShowCodes} label="格内色号" hint="字体颜色按底色自动选黑/白" />
                        <Switch checked={pngShowCoordinates} onChange={setPngShowCoordinates} label="行列坐标" hint="每 5 格 + 边缘" />
                        <Switch checked={pngShowGrid} onChange={setPngShowGrid} label="网格线" hint="每 5 格加粗提示" />
                        <Switch checked={pngShowBoardLines} onChange={setPngShowBoardLines} label="板界线" hint="按拼豆板边界绘制" />
                        <Switch checked={pngShowLegend} onChange={setPngShowLegend} label="图例" hint="底部色卡图例" />
                        <Switch checked={pngShowBom} onChange={setPngShowBom} label="备料清单 BOM" hint="含已有 / 还差（若有记录）" />
                      </div>
                      <p className="em-note">
                        <Info size={14} aria-hidden="true" />
                        空单元格以浅底 + 细点表示；标注图尺寸自适应，超过 16000 px 或 48MP 时自动等比降低每格像素。
                      </p>
                    </>
                  ) : null}

                  {pngKind === 'blocks' ? (
                    <>
                      <div className="em-toggle-grid">
                        <Switch checked={pngShowGrid} onChange={setPngShowGrid} label="网格线" hint="每格细分隔线" />
                        <Switch checked={pngShowBoardLines} onChange={setPngShowBoardLines} label="板界线" hint="图案内按拼豆板边界绘制" />
                      </div>
                      <Field label="空白格">
                        <Select
                          ariaLabel="空白格颜色"
                          value={blockEmpty}
                          options={EMPTY_CELL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                          onChange={setBlockEmpty}
                        />
                      </Field>
                      <p className="em-note">
                        <Info size={14} aria-hidden="true" />
                        纯色块不含任何文字；透明底适合叠加到其他画面或继续加工。
                      </p>
                    </>
                  ) : null}

                  {pngKind === 'hardware' ? (
                    <>
                      <Field label="静区" hint="四周额外的空白格数，用于定位标记与相机识别。">
                        <Stepper
                          label="静区格数"
                          value={hwQuiet}
                          min={0}
                          max={6}
                          onChange={setHwQuiet}
                          suffix=" 格"
                        />
                      </Field>
                      <div className="em-toggle-grid">
                        <Switch
                          checked={hwFiducials && hwQuiet > 0}
                          disabled={hwQuiet === 0}
                          onChange={setHwFiducials}
                          label="四角定位标记"
                          hint={hwQuiet === 0 ? '静区为 0 时无法绘制定位标记' : '白底 + 黑方块，位于静区四角'}
                        />
                      </div>
                      <Field label="空白格">
                        <Select
                          ariaLabel="硬件底图空白格"
                          value={hwEmpty}
                          options={EMPTY_CELL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                          onChange={setHwEmpty}
                        />
                      </Field>
                      <Alert tone="info" title="与「硬件与设备」页共用参数">
                        <p>
                          只下载底图 PNG 时不需要 BLE；完整交付（底图 + 数据 + manifest + 可选 BLE）请到「硬件与设备」页打包 ZIP。
                        </p>
                      </Alert>
                    </>
                  ) : null}

                  {activeWarnings.length > 0 ? (
                    <div className="em-warn-list">
                      {activeWarnings.map((w, i) => (
                        <p key={i} className="em-warn">
                          <TriangleAlert size={13} aria-hidden="true" />
                          <span>{w}</span>
                        </p>
                      ))}
                    </div>
                  ) : null}
                </section>
              </>
            )}

            {/* ============================ 矢量与数据 ============================ */}
            {tab === 'vector' && (
              <>
                <section className="em-section">
                  <div className="em-section-head">
                    <h3>矢量 SVG</h3>
                    <p>纯矢量、单位 mm，可被浏览器 / Illustrator / Inkscape / 激光 / CNC 打开；按色号分组。</p>
                  </div>
                  <Field label="SVG 类型">
                    <Seg
                      ariaLabel="SVG 类型"
                      value={svgKind}
                      options={[
                        { value: 'annotated', label: '标注矢量', hint: '标题 · 坐标 · 色号 · 浅底空格' },
                        { value: 'blocks', label: '纯色块', hint: '无文字 · 透明空格 · 适合加工' },
                      ]}
                      onChange={setSvgKind}
                    />
                  </Field>
                  <div className="em-toggle-grid">
                    {svgKind === 'annotated' ? (
                      <>
                        <Switch checked={svgShowCodes} onChange={setSvgShowCodes} label="格内色号" hint="按底色自动黑/白" />
                        <Switch checked={svgShowCoordinates} onChange={setSvgShowCoordinates} label="行列坐标" hint="每 5 格 + 边缘" />
                      </>
                    ) : null}
                    <Switch checked={svgShowGrid} onChange={setSvgShowGrid} label="网格线" hint="每 5 格加粗" />
                    <Switch checked={svgShowBoardLines} onChange={setSvgShowBoardLines} label="板界线" hint="按拼豆板边界" />
                  </div>
                  <p className="em-note">
                    <Info size={14} aria-hidden="true" />
                    {svgKind === 'annotated'
                      ? '标注矢量含标题、坐标带与浅底空格，适合查看 / 校对；需要切割或激光加工请选「纯色块」。'
                      : '纯色块 SVG 背景透明、空单元格不绘制、无任何文字；每个色号一个 <g>，每格一个 <rect>。'}
                  </p>
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>数据导出</h3>
                    <p>CSV 均带 UTF-8 BOM（Excel 直接打开不乱码）；JSON 含校验和与坐标约定。</p>
                  </div>
                  <div className="em-file-list">
                    <div className="em-file">
                      <span className="em-file-icon" aria-hidden="true">
                        <FileSpreadsheet size={17} />
                      </span>
                      <span className="em-file-copy">
                        <span className="em-file-name">{names.bomCsv}</span>
                        <span className="em-file-desc">
                          {colorSet.size} 个色号 · 色号 / 名称 / HEX / 颗数 / 占比
                          {ctx.owned && Object.keys(ctx.owned).length > 0 ? ' / 已有 / 还差' : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="em-btn em-btn--ghost em-btn--sm"
                        onClick={() => downloadData('bom')}
                        disabled={!!busy}
                      >
                        {busy === 'data' ? <Loader2 size={13} className="em-spin" /> : <Download size={13} />}
                        下载
                      </button>
                    </div>
                    <div className="em-file">
                      <span className="em-file-icon" aria-hidden="true">
                        <FileSpreadsheet size={17} />
                      </span>
                      <span className="em-file-copy">
                        <span className="em-file-name">{names.coordsCsv}</span>
                        <span className="em-file-desc">
                          {beadCount} 颗豆 · 行优先 · 行列 / 板号 / 板内坐标 / X_mm,Y_mm 中心 / RGB；空格不输出
                        </span>
                      </span>
                      <button
                        type="button"
                        className="em-btn em-btn--ghost em-btn--sm"
                        onClick={() => downloadData('coords')}
                        disabled={!!busy}
                      >
                        {busy === 'data' ? <Loader2 size={13} className="em-spin" /> : <Download size={13} />}
                        下载
                      </button>
                    </div>
                    <div className="em-file">
                      <span className="em-file-icon" aria-hidden="true">
                        <FileJson size={17} />
                      </span>
                      <span className="em-file-copy">
                        <span className="em-file-name">{names.hardwareJson}</span>
                        <span className="em-file-desc">
                          schema / 配色 / BOM / 逐豆坐标（pattern · workspace · board）/ FNV-1a 校验和
                        </span>
                      </span>
                      <button
                        type="button"
                        className="em-btn em-btn--ghost em-btn--sm"
                        onClick={() => downloadData('json')}
                        disabled={!!busy}
                      >
                        {busy === 'data' ? <Loader2 size={13} className="em-spin" /> : <Download size={13} />}
                        下载
                      </button>
                    </div>
                  </div>
                  <p className="em-note">
                    <Info size={14} aria-hidden="true" />
                    需要「底图 PNG + 上述数据 + manifest.txt + 可选 BLE」的整套交付？请到「硬件与设备」页下载硬件包 ZIP。
                  </p>
                </section>
              </>
            )}

            {/* ============================ 硬件与设备 ============================ */}
            {tab === 'hardware' && (
              <>
                <Alert tone="amber" title="BLE 协议与许可提醒" icon={<TriangleAlert size={16} />}>
                  <p>
                    基于公开的 pindouban 协议文档 V{BLE_PROTOCOL_VERSION} 生成，未经实机验证；个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）。
                  </p>
                  <p className="em-alert-fine">
                    {BLE_LICENSE_NOTE} 协议来源：
                    <a href={BLE_PROTOCOL_SOURCE} target="_blank" rel="noreferrer noopener">
                      tumao7/pindouban
                    </a>
                    。生成的数据只包含帧字节（清屏 → 按色绘制 → 提交显示），不含蓝牙连接流程；发送前请核对设备分辨率与坐标原点（左上）。
                  </p>
                </Alert>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>设备与坐标映射</h3>
                    <p>工作区按设备分辨率居中（或左上对齐）；坐标原点在左上，范围 0–255。</p>
                  </div>
                  <Field label="设备分辨率">
                    <Select
                      ariaLabel="设备分辨率"
                      value={blePreset}
                      options={BLE_DEVICE_PRESETS.map((p) => ({
                        value: p.id,
                        label: p.id === 'custom' ? '自定义…' : `${p.label}（${p.hint}）`,
                      }))}
                      onChange={setBlePreset}
                    />
                  </Field>
                  {blePreset === 'custom' ? (
                    <Field label="设备宽高" hint="宽 / 高均为 1–256 的整数（协议坐标 0–255）。">
                      <div className="em-inline-inputs">
                        <label className="em-input-wrap">
                          <span>宽</span>
                          <input
                            className="em-input"
                            type="number"
                            min={1}
                            max={256}
                            step={1}
                            value={bleCustomW}
                            aria-label="设备宽度"
                            onChange={(e) => setBleCustomW(clampInt(e.target.value, 1, 256))}
                          />
                        </label>
                        <span className="em-times" aria-hidden="true">
                          ×
                        </span>
                        <label className="em-input-wrap">
                          <span>高</span>
                          <input
                            className="em-input"
                            type="number"
                            min={1}
                            max={256}
                            step={1}
                            value={bleCustomH}
                            aria-label="设备高度"
                            onChange={(e) => setBleCustomH(clampInt(e.target.value, 1, 256))}
                          />
                        </label>
                      </div>
                    </Field>
                  ) : null}
                  <Switch
                    checked={bleCenter}
                    onChange={setBleCenter}
                    label="在工作区内居中放置"
                    hint={
                      bleFit.ok
                        ? `居中后设备偏移为 (${bleFit.offsetX}, ${bleFit.offsetY})；关闭则从左上角 (0, 0) 开始。`
                        : '关闭居中时从左上角 (0, 0) 开始；当前工作区仍超出设备，无法发送。'
                    }
                  />
                  {!bleFit.ok ? (
                    <Alert tone="error" title="当前工作区无法放入所选设备">
                      <p>{bleFit.reason}</p>
                      <p className="em-alert-fine">
                        可改选 104×104 等更大分辨率，或回到排版减少拼豆板 / 缩小图案。硬件 ZIP 仍可下载（不含 BLE 数据）。
                      </p>
                    </Alert>
                  ) : (
                    <p className="em-note em-note--ok">
                      <Check size={14} aria-hidden="true" />
                      工作区 {ctx.placement.workspaceWidth}×{ctx.placement.workspaceHeight} 可放入设备 {deviceW}×
                      {deviceH}，偏移 ({bleFit.offsetX}, {bleFit.offsetY})。
                    </p>
                  )}
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>BLE 帧数据</h3>
                    <p>
                      清屏 [0x01] → 按色号分组绘制 [0x02, R,G,B, X1,Y1, …] → 提交显示 [0x03]；单包 ≤ 180 字节（最多 88 点），同包同色。
                    </p>
                  </div>
                  {bleFit.ok && blePkg ? (
                    <>
                      <div className="em-stats">
                        <div className="em-stat">
                          <span className="em-stat-label">总点数</span>
                          <span className="em-stat-value">{formatInt(blePkg.manifest.points)}</span>
                        </div>
                        <div className="em-stat">
                          <span className="em-stat-label">颜色数</span>
                          <span className="em-stat-value">{blePkg.manifest.colorCount}</span>
                        </div>
                        <div className="em-stat">
                          <span className="em-stat-label">帧 / 包数</span>
                          <span className="em-stat-value">{blePkg.frames.length}</span>
                        </div>
                        <div className="em-stat">
                          <span className="em-stat-label">总字节</span>
                          <span className="em-stat-value">{formatInt(blePkg.bin.length)}</span>
                        </div>
                        <div className="em-stat">
                          <span className="em-stat-label">最大包</span>
                          <span className="em-stat-value">
                            {Math.max(...blePkg.frames.map((f) => f.bytes.length))}
                            <small> B</small>
                          </span>
                        </div>
                        <div className="em-stat">
                          <span className="em-stat-label">偏移</span>
                          <span className="em-stat-value">
                            {blePkg.manifest.offset.x}, {blePkg.manifest.offset.y}
                          </span>
                        </div>
                      </div>
                      <div className="em-chips" aria-label="BLE 颜色分组（按用量降序）">
                        {blePkg.manifest.colors.map((c) => (
                          <span key={c.code} className="em-chip" title={`${c.name} · ${c.count} 颗 · ${c.packets} 包`}>
                            <span className="em-chip-swatch" style={{ background: c.hex }} aria-hidden="true" />
                            {c.code}
                            <small>×{c.count}</small>
                          </span>
                        ))}
                      </div>
                      <p className="em-note">
                        <Info size={14} aria-hidden="true" />
                        按色号用量降序分组（与 BOM 一致）；同色按行优先排序；每包最多 88 点 / 180 字节。
                      </p>
                      <div className="em-btn-row">
                        <button
                          type="button"
                          className="em-btn em-btn--soft em-btn--sm"
                          onClick={downloadBle}
                          disabled={!!busy}
                          title={names.bleBin}
                        >
                          {busy === 'ble' ? <Loader2 size={13} className="em-spin" /> : <Bluetooth size={13} />}
                          下载 BLE .bin
                        </button>
                        <button
                          type="button"
                          className="em-btn em-btn--ghost em-btn--sm"
                          onClick={downloadBleManifest}
                          disabled={!!busy}
                          title={names.bleManifest}
                        >
                          {busy === 'data' ? <Loader2 size={13} className="em-spin" /> : <FileJson size={13} />}
                          下载 manifest
                        </button>
                      </div>
                    </>
                  ) : (
                    <Alert tone="warn" title="BLE 帧数据不可用">
                      <p>{bleFit.reason ?? '当前工作区无法放入所选设备。'}</p>
                      <p className="em-alert-fine">
                        请调整设备分辨率或减少拼豆板 / 图案格数。也可以只导出硬件底图与数据（ZIP 不含 ble.bin）。
                      </p>
                    </Alert>
                  )}
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>硬件识别底图 PNG</h3>
                    <p>纯色块、无文字、无网格、无抗锯齿；整数格像素；按工作区 + 静区输出，四角白底黑方块定位标记。</p>
                  </div>
                  <Field label="每格像素">
                    <Seg
                      ariaLabel="硬件底图每格像素"
                      value={hwCell}
                      options={PNG_CELL_OPTIONS.hardware.map((v) => ({ value: v, label: `${v} px` }))}
                      onChange={setHwCell}
                    />
                  </Field>
                  <Field label="静区" hint="四周额外空白格数；默认 2 格。">
                    <Stepper label="硬件底图静区" value={hwQuiet} min={0} max={6} onChange={setHwQuiet} suffix=" 格" />
                  </Field>
                  <div className="em-toggle-grid">
                    <Switch
                      checked={hwFiducials && hwQuiet > 0}
                      disabled={hwQuiet === 0}
                      onChange={setHwFiducials}
                      label="四角定位标记"
                      hint={hwQuiet === 0 ? '静区为 0 时无法绘制' : '白底 + 黑方块，便于相机定位'}
                    />
                  </div>
                  <Field label="空白格">
                    <Select
                      ariaLabel="硬件底图空白格"
                      value={hwEmpty}
                      options={EMPTY_CELL_OPTIONS.map((o) => ({ value: o.value, label: o.label }))}
                      onChange={setHwEmpty}
                    />
                  </Field>
                  {hwPlan ? (
                    <>
                      <p className="em-note">
                        <ScanLine size={14} aria-hidden="true" />
                        输出 {hwPlan.width} × {hwPlan.height} px（{hwPlan.hardware?.cellsW}×{hwPlan.hardware?.cellsH} 格 ×{' '}
                        {hwPlan.cellPx} px）；{hwPlan.hardware?.fiducialsDrawn ? '已绘制定位标记' : '未绘制定位标记'}；
                        空白格：{EMPTY_CELL_OPTIONS.find((o) => o.value === hwEmpty)?.label ?? hwEmpty}。
                      </p>
                      {hwPlan.warnings.map((w, i) => (
                        <p key={i} className="em-warn">
                          <TriangleAlert size={13} aria-hidden="true" />
                          <span>{w}</span>
                        </p>
                      ))}
                      <div className="em-btn-row">
                        <button
                          type="button"
                          className="em-btn em-btn--ghost em-btn--sm"
                          onClick={downloadHardwarePng}
                          disabled={!!busy}
                          title={names.hardwarePng}
                        >
                          {busy === 'hw-png' ? <Loader2 size={13} className="em-spin" /> : <Download size={13} />}
                          仅下载硬件底图 PNG
                        </button>
                      </div>
                    </>
                  ) : null}
                </section>

                <section className="em-section">
                  <div className="em-section-head">
                    <h3>硬件数据包 ZIP</h3>
                    <p>
                      {bleFit.ok
                        ? '内含硬件底图、pattern.json、坐标 CSV、BOM CSV、manifest.txt，以及 BLE .bin / ble-manifest.json。'
                        : '当前设备无法容纳工作区：ZIP 将不含 BLE 数据，其余文件照常打包。'}
                      manifest.txt 会写明协议来源、版本、许可提醒与校验信息。
                    </p>
                  </div>
                  <div className="em-file-list">
                    {zipFiles.map((f) => (
                      <div key={f.name} className="em-file em-file--zip">
                        <span className="em-file-icon" aria-hidden="true">
                          {f.name.endsWith('.png') ? (
                            <ImageIcon size={16} />
                          ) : f.name.endsWith('.json') ? (
                            <FileJson size={16} />
                          ) : f.name.endsWith('.csv') ? (
                            <FileSpreadsheet size={16} />
                          ) : f.name.endsWith('.bin') ? (
                            <Bluetooth size={16} />
                          ) : (
                            <FileCode size={16} />
                          )}
                        </span>
                        <span className="em-file-copy">
                          <span className="em-file-name">{f.name}</span>
                          <span className="em-file-desc">{f.desc}</span>
                        </span>
                      </div>
                    ))}
                  </div>
                  <p className="em-note">
                    <Package size={14} aria-hidden="true" />
                    文件名为 {names.hardwareZip}；ZIP 内文件名固定，便于脚本消费。BLE 数据未实机验证，发送前请先核对设备。
                  </p>
                </section>
              </>
            )}
          </div>

          {/* ============================ 右侧预览 ============================ */}
          <aside className="em-aside" aria-label="导出预览与提示">
            {tab === 'pdf' && (
              <>
                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Sparkles size={14} aria-hidden="true" />
                      打印预览
                    </span>
                    <span className="em-pill">{pdfEst?.paper.toUpperCase() ?? 'A4'} · {orientationLabel}</span>
                  </div>
                  <div className={`em-paper${landscapePaper ? ' em-paper--landscape' : ''}`} aria-hidden="true">
                    <div className="em-paper-top">
                      <span className="em-paper-brand">豆格 · 打印包</span>
                      <span className="em-paper-pages">共 {pdfEst?.pages ?? '—'} 页</span>
                    </div>
                    <div className="em-paper-title">{ctx.title || '未命名图纸'}</div>
                    <div className="em-paper-sub">
                      {ctx.placement.board.shortName} · {ctx.pattern.width}×{ctx.pattern.height} 格 · 成品{' '}
            {formatMmValue(ctx.placement.patternWidthMm)}×{formatMmValue(ctx.placement.patternHeightMm)} mm
                    </div>
                    <div className="em-paper-thumb">
                      <PatternThumb ctx={ctx} />
                    </div>
                    <div className="em-paper-foot">
                      <span>
                        {pdf.scaleMode === 'fit'
                          ? '适应页面'
                          : pdf.enlarge === 1
                            ? '1:1 实际大小'
                            : `放大 ${pdf.enlarge}×`}
                      </span>
                <span>
                  {formatMmValue(ctx.placement.patternWidthMm)} ×{' '}
                  {formatMmValue(ctx.placement.patternHeightMm)} mm
                </span>
                    </div>
                  </div>
                  <div className="em-est">
                    {[
                      { label: '封面', pages: pdfEst?.coverPages ?? 0 },
                      { label: '图纸', pages: pdfEst?.patternPages ?? 0 },
                      { label: '备料清单 BOM', pages: pdfEst?.bomPages ?? 0 },
                      { label: '分色施工图', pages: pdfEst?.colorStepPages ?? 0 },
                    ].map((r) => (
                      <div key={r.label} className={`em-est-row${r.pages === 0 ? ' is-zero' : ''}`}>
                        <span>{r.label}</span>
                        <span>{r.pages} 页</span>
                      </div>
                    ))}
                    <div className="em-est-row em-est-row--total">
                      <span>合计</span>
                      <span className="em-est-total">
                        {pdfEst?.pages ?? '—'}
                        <small> 页</small>
                      </span>
                    </div>
                  </div>
                </div>

                {pdfEst && pdfEst.warnings.length > 0 ? (
                  <div className="em-aside-card em-aside-warn">
                    <div className="em-aside-head">
                      <span className="em-aside-title">
                        <TriangleAlert size={14} aria-hidden="true" />
                        打印提示（{pdfEst.warnings.length}）
                      </span>
                    </div>
                    <div className="em-warn-list">
                      {pdfEst.warnings.map((w, i) => (
                        <p key={i} className={`em-warn${w.includes('超过 30 页') || w.includes('上限') ? ' em-warn--strong' : ''}`}>
                          <TriangleAlert size={13} aria-hidden="true" />
                          <span>{w}</span>
                        </p>
                      ))}
                    </div>
                  </div>
                ) : null}

                <div className="em-aside-card em-aside-tips">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Ruler size={14} aria-hidden="true" />
                      打印与拼板
                    </span>
                  </div>
                  <ul className="em-tip-list">
                    <li>打印时选择「实际大小 / 100%」，不要选「适应页面」；先用页脚 50 mm 标尺核对缩放。</li>
                    <li>一页一块板时，页眉徽标与页脚会写明板号、列/行范围；按格线裁切、按页眉范围拼接。</li>
                    <li>1:1 单板放不下会自动回退为按可打印区域分页，并在提示中说明；分页边界用珊瑚橙裁切线标识。</li>
                    <li>封面的板图 / 页码示意中，P = PDF 页码；A1 为左上角。</li>
                  </ul>
                </div>
              </>
            )}

            {tab === 'png' && (
              <>
                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <ImageIcon size={14} aria-hidden="true" />
                      输出预览
                    </span>
                    <span className="em-pill">
                      {pngKind === 'annotated' ? '标注图纸' : pngKind === 'blocks' ? '纯色块' : '硬件底图'}
                    </span>
                  </div>
                  <div className="em-thumb-frame">
                    <PatternThumb ctx={ctx} ariaLabel="图案预览" />
                  </div>
                  <div className="em-est">
                    <div className="em-est-row em-est-row--total">
                      <span>输出像素</span>
                      <span className="em-est-total">
                        {pngPlan ? `${pngPlan.width} × ${pngPlan.height}` : '—'}
                        <small> px</small>
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>每格像素</span>
                      <span>{pngPlan ? `${pngPlan.cellPx} px / 格` : '—'}</span>
                    </div>
                    <div className="em-est-row">
                      <span>图案尺寸</span>
                      <span>
                        {ctx.pattern.width} × {ctx.pattern.height} 格
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>画布预算</span>
                      <span>{pngPlan?.scaled ? '已自动缩放' : '原尺寸（≤ 16000px / 48MP）'}</span>
                    </div>
                    {pngKind === 'hardware' ? (
                      <>
                        <div className="em-est-row">
                          <span>静区 / 标记</span>
                          <span>
                            {hwPlan?.hardware?.quiet ?? hwQuiet} 格 ·{' '}
                            {hwPlan?.hardware?.fiducialsDrawn ? '有定位标记' : '无定位标记'}
                          </span>
                        </div>
                        <div className="em-est-row">
                          <span>空白格</span>
                          <span>{EMPTY_CELL_OPTIONS.find((o) => o.value === hwEmpty)?.label ?? hwEmpty}</span>
                        </div>
                      </>
                    ) : null}
                  </div>
                  {activeWarnings.length > 0 ? (
                    <div className="em-warn-list">
                      {activeWarnings.map((w, i) => (
                        <p key={i} className="em-warn">
                          <TriangleAlert size={13} aria-hidden="true" />
                          <span>{w}</span>
                        </p>
                      ))}
                    </div>
                  ) : null}
                </div>

                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <ScanLine size={14} aria-hidden="true" />
                      硬件底图尺寸
                    </span>
                    <span className="em-pill">与硬件页共用参数</span>
                  </div>
                  <div className="em-est">
                    <div className="em-est-row">
                      <span>输出像素</span>
                      <span>{hwPlan ? `${hwPlan.width} × ${hwPlan.height} px` : '—'}</span>
                    </div>
                    <div className="em-est-row">
                      <span>每格 / 静区</span>
                      <span>
                        {hwCell} px · 静区 {hwQuiet} 格
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>定位标记</span>
                      <span>{hwQuiet > 0 && hwFiducials ? '四角黑/白方块' : '不绘制'}</span>
                    </div>
                  </div>
                  <p className="em-aside-note">
                    需要给相机 / 机器视觉 / 自动拼豆机使用时，推荐到「硬件与设备」页下载完整硬件 ZIP。
                  </p>
                </div>
              </>
            )}

            {tab === 'vector' && (
              <>
                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Layers size={14} aria-hidden="true" />
                      SVG 概览
                    </span>
                    <span className="em-pill">单位 mm</span>
                  </div>
                  <div className="em-est">
                    <div className="em-est-row em-est-row--total">
                      <span>viewBox</span>
                      <span className="em-est-total">
                        {svgViewBox ? `${svgViewBox.w} × ${svgViewBox.h}` : '—'}
                        <small> mm</small>
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>图案尺寸</span>
                      <span>
                        {svgInfo ? `${svgInfo.widthMm} × ${svgInfo.heightMm} mm` : '—'}（{ctx.pattern.width}×
                        {ctx.pattern.height} 格 × {ctx.placement.board.pitchMm} mm）
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>色号分组</span>
                      <span>{svgInfo?.groups ?? '—'} 组</span>
                    </div>
                    <div className="em-est-row">
                      <span>豆数</span>
                      <span>{formatInt(svgInfo?.beads ?? 0)} 颗</span>
                    </div>
                    <div className="em-est-row">
                      <span>文件大小</span>
                      <span>{svgString ? formatMb(svgBytes) : '切换本页后计算'}</span>
                    </div>
                  </div>
                  <div className="em-aside-head em-aside-head--sub">
                    <span className="em-aside-title">
                      <FileCode size={14} aria-hidden="true" />
                      分组结构
                    </span>
                  </div>
                  <pre className="em-code" aria-label="SVG 分组结构示例">
{`<g id="color-A1" data-code="A1"
   data-count="12" fill="#FAF5CD">
  <rect x="15" y="0" ... />
  ...
</g>`}
                  </pre>
                  <p className="em-aside-note">
                    组 id 做 XML 安全化并去重；色号 / 名称 / 标题全部做 XML 转义。viewBox 与宽高以 mm 标注（1 单位 = 1 mm）。
                  </p>
                </div>

                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Palette size={14} aria-hidden="true" />
                      数据文件
                    </span>
                  </div>
                  <div className="em-est">
                    <div className="em-est-row">
                      <span>BOM CSV</span>
                      <span>{colorSet.size} 行</span>
                    </div>
                    <div className="em-est-row">
                      <span>坐标 CSV</span>
                      <span>{formatInt(beadCount)} 行</span>
                    </div>
                    <div className="em-est-row">
                      <span>硬件 JSON</span>
                      <span>坐标 + 校验和</span>
                    </div>
                  </div>
                  <p className="em-aside-note">
                    所有 CSV 带 UTF-8 BOM；坐标以 pattern 左上角为原点，X_mm/Y_mm 为豆子中心。板号与板内坐标映射见 CSV / JSON。
                  </p>
                </div>
              </>
            )}

            {tab === 'hardware' && (
              <>
                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Cpu size={14} aria-hidden="true" />
                      设备映射
                    </span>
                    <span className={`em-pill${bleFit.ok ? ' em-pill--ok' : ' em-pill--warn'}`}>
                      {bleFit.ok ? '可容纳' : '超出设备'}
                    </span>
                  </div>
                  <DeviceMap
                    ctx={ctx}
                    deviceW={deviceW}
                    deviceH={deviceH}
                    center={bleCenter && bleFit.ok}
                    offsetX={bleFit.ok ? bleFit.offsetX : 0}
                    offsetY={bleFit.ok ? bleFit.offsetY : 0}
                    over={!bleFit.ok}
                  />
                  <div className="em-est">
                    <div className="em-est-row">
                      <span>设备分辨率</span>
                      <span>
                        {deviceW} × {deviceH}
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>工作区</span>
                      <span>
                        {ctx.placement.workspaceWidth} × {ctx.placement.workspaceHeight} 格（
                        {ctx.placement.workspaceWidthMm} × {ctx.placement.workspaceHeightMm} mm）
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>偏移（左上角）</span>
                      <span>{bleFit.ok ? `(${bleFit.offsetX}, ${bleFit.offsetY})` : '—'}</span>
                    </div>
                    <div className="em-est-row">
                      <span>图案落位</span>
                      <span>
                        工作区偏移 ({ctx.placement.offsetX}, {ctx.placement.offsetY})
                      </span>
                    </div>
                  </div>
                  {!bleFit.ok ? (
                    <p className="em-aside-note em-aside-note--warn">{bleFit.reason}</p>
                  ) : (
                    <p className="em-aside-note">
                      映射公式：设备坐标 = 工作区坐标 + 偏移；工作区偏移来自拼豆板留边 / 对齐。
                    </p>
                  )}
                </div>

                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Bluetooth size={14} aria-hidden="true" />
                      BLE 帧摘要
                    </span>
                  </div>
                  <div className="em-est">
                    <div className="em-est-row">
                      <span>协议文档</span>
                      <span>pindouban V{BLE_PROTOCOL_VERSION}</span>
                    </div>
                    <div className="em-est-row">
                      <span>总点数 / 颜色</span>
                      <span>
                        {blePkg ? `${formatInt(blePkg.manifest.points)} 点 / ${blePkg.manifest.colorCount} 色` : '—'}
                      </span>
                    </div>
                    <div className="em-est-row">
                      <span>帧数（清屏 + 绘制 + 显示）</span>
                      <span>{blePkg ? `${blePkg.frames.length} 包` : '—'}</span>
                    </div>
                    <div className="em-est-row">
                      <span>字节数</span>
                      <span>{blePkg ? `${formatInt(blePkg.bin.length)} B` : '—'}</span>
                    </div>
                    <div className="em-est-row">
                      <span>每包上限</span>
                      <span>180 B / 88 点</span>
                    </div>
                  </div>
                  <div className="em-warn-list">
                    <p className="em-warn em-warn--strong">
                      <TriangleAlert size={13} aria-hidden="true" />
                      <span>
                        基于公开的 pindouban 协议文档 V{BLE_PROTOCOL_VERSION} 生成，未经实机验证；个人使用免费，商用/收费产品集成前请阅读并遵守原项目许可（商用需授权）。
                      </span>
                    </p>
                  </div>
                </div>

                <div className="em-aside-card">
                  <div className="em-aside-head">
                    <span className="em-aside-title">
                      <Package size={14} aria-hidden="true" />
                      ZIP 内容（{zipFiles.length} 个文件）
                    </span>
                  </div>
                  <ul className="em-tip-list em-tip-list--dense">
                    {zipFiles.map((f) => (
                      <li key={f.name}>
                        <code>{f.name}</code>
                      </li>
                    ))}
                  </ul>
                  <p className="em-aside-note">
                    文件名：{names.hardwareZip}
                    {!bleFit.ok ? '（当前不含 ble.bin / ble-manifest.json）' : ''}。
                  </p>
                </div>
              </>
            )}
          </aside>
        </div>

        {/* 页脚 */}
        <footer className="em-foot">
          {busy || error ? (
            <div className="em-foot-status">
              {error ? (
                <div className="em-alert em-alert--error em-alert--compact" role="alert">
                  <span className="em-alert-icon" aria-hidden="true">
                    <TriangleAlert size={15} />
                  </span>
                  <div className="em-alert-body">
                    <strong className="em-alert-title">导出没有完成</strong>
                    <p>{error}</p>
                  </div>
                </div>
              ) : null}
              {busy ? (
                progress ? (
                  <div
                    className="em-progress"
                    role="progressbar"
                    aria-label="PDF 生成进度"
                    aria-valuemin={0}
                    aria-valuemax={progress.total}
                    aria-valuenow={progress.done}
                  >
                    <div className="em-progress-track">
                      <div
                        className="em-progress-fill"
                        style={{
                          width: `${Math.max(4, Math.round((progress.done / Math.max(1, progress.total)) * 100))}%`,
                        }}
                      />
                    </div>
                    <div className="em-progress-meta">
                      <span>
                        正在渲染：{progress.label}
                      </span>
                      <span>
                        {progress.done} / {progress.total} 页
                      </span>
                    </div>
                  </div>
                ) : (
                  <div className="em-progress em-progress--indeterminate" role="status">
                    <Loader2 size={14} className="em-spin" aria-hidden="true" />
                    <span>{BUSY_LABELS[busy]}</span>
                  </div>
                )
              ) : null}
            </div>
          ) : null}
          <div className="em-foot-row">
            <div className="em-foot-info">
              <span className="em-foot-info-main">{footerInfo}</span>
              <span className="em-foot-info-file">
                {tab === 'pdf'
                  ? names.printPdf
                  : tab === 'png'
                    ? pngKind === 'annotated'
                      ? names.patternPng
                      : pngKind === 'blocks'
                        ? names.blocksPng
                        : names.hardwarePng
                    : tab === 'vector'
                      ? svgKind === 'annotated'
                        ? names.patternSvg
                        : names.blocksSvg
                      : names.hardwareZip}
              </span>
            </div>
            <div className="em-foot-actions">{footerActions}</div>
          </div>
        </footer>
      </section>
    </div>,
    document.body,
  );
}

/* ========================================================================== */
/* 设备映射示意图                                                             */
/* ========================================================================== */

function DeviceMap({
  ctx,
  deviceW,
  deviceH,
  center,
  offsetX,
  offsetY,
  over,
}: {
  ctx: ExportContext;
  deviceW: number;
  deviceH: number;
  center: boolean;
  offsetX: number;
  offsetY: number;
  over: boolean;
}) {
  const pl = ctx.placement;
  const wsW = pl.workspaceWidth;
  const wsH = pl.workspaceHeight;
  const offX = center ? offsetX : 0;
  const offY = center ? offsetY : 0;
  const pct = (v: number, total: number) => `${(v / Math.max(1, total)) * 100}%`;
  return (
    <div className="em-device-wrap">
      <div
        className={`em-device${over ? ' is-over' : ''}`}
        style={{ aspectRatio: `${Math.max(1, deviceW)} / ${Math.max(1, deviceH)}` }}
        role="img"
        aria-label={`设备 ${deviceW}×${deviceH}，工作区 ${wsW}×${wsH}${over ? '（超出设备）' : `，偏移 (${offX}, ${offY})`}`}
      >
        <span className="em-device-grid" aria-hidden="true" />
        <span
          className="em-device-ws"
          style={{
            left: pct(offX, deviceW),
            top: pct(offY, deviceH),
            width: pct(wsW, deviceW),
            height: pct(wsH, deviceH),
          }}
        >
          <span
            className="em-device-pattern"
            style={{
              left: pct(pl.offsetX, wsW),
              top: pct(pl.offsetY, wsH),
              width: pct(pl.patternWidth, wsW),
              height: pct(pl.patternHeight, wsH),
            }}
          >
            <PatternThumb ctx={ctx} fill />
          </span>
          <span className="em-device-ws-label">
            {wsW}×{wsH}
          </span>
        </span>
        <span className="em-device-tag">
          {deviceW}×{deviceH}
        </span>
      </div>
      <p className={`em-device-cap${over ? ' is-over' : ''}`}>
        {over
          ? `工作区 ${wsW}×${wsH} 超出设备 ${deviceW}×${deviceH}`
          : `设备 ${deviceW}×${deviceH} · 工作区 ${wsW}×${wsH} · 偏移 (${offX}, ${offY}) · 图案落位 (${pl.offsetX}, ${pl.offsetY})`}
      </p>
    </div>
  );
}

export default ExportModal;
