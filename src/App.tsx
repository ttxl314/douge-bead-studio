// SPDX-License-Identifier: MIT
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { ImagePlus } from 'lucide-react';
import type {
  BoardConfig,
  ExportContext,
  FitMode,
  GenerateSettings,
  ImageSettings,
  Palette,
  Pattern,
  PreviewMode,
  ProjectFile,
  SamplePreset,
  Tool,
} from './types';
import { BOARDS } from './data/boards';
import { PALETTES } from './data/palettes';
import { SAMPLES } from './data/samples';
import {
  DEFAULT_BOARD_CONFIG,
  DEFAULT_GENERATE_SETTINGS,
  DEFAULT_IMAGE_SETTINGS,
  DEFAULT_PALETTE_ID,
  MAX_HISTORY,
} from './lib/defaults';
import {
  computePlacement,
  effectiveAspect,
  getGenerationTarget,
  MAX_DIM,
  resolveBoard,
  type GenerationTarget,
} from './lib/layout';
import {
  getActiveColors,
  parseCustomPalette,
  recommendedBoardForPalette,
  CUSTOM_PALETTE_TEMPLATE,
} from './lib/palette';
import { getPatternStats, getUsedColors } from './lib/pattern';
import { generationKey } from './lib/key';
import {
  downloadText,
  parseProjectFile,
  serializeProject,
  slugify,
} from './lib/project';
import {
  imageFileFromClipboard,
  loadSourceFromFile,
  loadSourceFromUrl,
  type LoadedSource,
} from './lib/source';
import { generatePattern } from './lib/generate';
import { TopBar } from './components/TopBar';
import { ImagePanel } from './components/ImagePanel';
import { BoardPanel } from './components/BoardPanel';
import { PalettePanel } from './components/PalettePanel';
import { Stage } from './components/Stage';
import { RightPanel, type ExportTab } from './components/RightPanel';
import { ColorPickerModal, type PickerMode } from './components/ColorPickerModal';
import { InfoModal, type InfoTab } from './components/InfoModal';
import { Toast, type ToastState } from './components/Toast';
import { ExportModal } from './components/ExportModal';
import { MobileDock, type MobileTab } from './components/MobileDock';
import { MobileSheet } from './components/MobileSheet';
import { useMediaQuery } from './hooks/useMediaQuery';

function stripExt(name: string): string {
  return (name || '').replace(/\.[^.]+$/, '').trim();
}

function errorMessage(err: unknown, fallback: string): string {
  return err instanceof Error && err.message ? err.message : fallback;
}

export default function App() {
  /* ------------------------------------------------------------------ 状态 */
  const [source, setSource] = useState<LoadedSource | null>(null);
  const [title, setTitle] = useState('我的拼豆图纸');
  const [sampleId, setSampleId] = useState<string | null>(null);
  const [boardConfig, setBoardConfig] = useState<BoardConfig>({
    ...DEFAULT_BOARD_CONFIG,
    custom: { ...DEFAULT_BOARD_CONFIG.custom },
  });
  const [imageSettings, setImageSettings] = useState<ImageSettings>({ ...DEFAULT_IMAGE_SETTINGS });
  const [generateSettings, setGenerateSettings] = useState<GenerateSettings>({
    ...DEFAULT_GENERATE_SETTINGS,
  });
  const [customPalette, setCustomPalette] = useState<Palette | null>(null);
  const [pattern, setPattern] = useState<Pattern | null>(null);
  const [owned, setOwned] = useState<Record<string, number>>({});

  const [past, setPast] = useState<(string | null)[][]>([]);
  const [future, setFuture] = useState<(string | null)[][]>([]);
  const [activeColor, setActiveColor] = useState<string | null>(null);
  const [highlightCode, setHighlightCode] = useState<string | null>(null);
  const [tool, setTool] = useState<Tool>('browse');
  const [previewMode, setPreviewMode] = useState<PreviewMode>('pattern');
  const [showGrid, setShowGrid] = useState(true);

  const [generating, setGenerating] = useState(false);
  const [imageLoading, setImageLoading] = useState(false);
  const [projectLoading, setProjectLoading] = useState(false);
  const [genError, setGenError] = useState<string | null>(null);
  const [warnings, setWarnings] = useState<string[]>([]);
  const [regenNonce, setRegenNonce] = useState(0);
  const [manuallyEdited, setManuallyEdited] = useState(false);
  const [dirty, setDirty] = useState(false);

  const [toast, setToast] = useState<ToastState | null>(null);
  const [pickerMode, setPickerMode] = useState<PickerMode>(null);
  const [replaceSource, setReplaceSource] = useState<string | null>(null);
  const [infoOpen, setInfoOpen] = useState(false);
  const [infoTab, setInfoTab] = useState<InfoTab>('research');
  const [exportOpen, setExportOpen] = useState(false);
  const [exportTab, setExportTab] = useState<ExportTab>('pdf');
  const [dragOver, setDragOver] = useState(false);
  const [mobileSheet, setMobileSheet] = useState<MobileTab | null>(null);
  const compact = useMediaQuery('(max-width: 1120px)');

  /* ------------------------------------------------------------------ refs */
  const patternRef = useRef<Pattern | null>(null);
  const lastKeyRef = useRef<string | null>(null);
  const editBeforeRef = useRef<(string | null)[] | null>(null);
  const initRef = useRef(false);
  const toastTimer = useRef<number | null>(null);
  const loadFileRef = useRef<(file: File) => void>(() => {});
  const modalOpenRef = useRef(false);

  /* ------------------------------------------------------------------ 派生 */
  const effectivePalette = useMemo<Palette>(() => {
    if (generateSettings.paletteId === 'custom') {
      return (
        customPalette ??
        PALETTES.find((p) => p.id === DEFAULT_PALETTE_ID) ??
        PALETTES[0]
      );
    }
    return (
      PALETTES.find((p) => p.id === generateSettings.paletteId) ??
      PALETTES.find((p) => p.id === DEFAULT_PALETTE_ID) ??
      PALETTES[0]
    );
  }, [generateSettings.paletteId, customPalette]);

  const board = useMemo(() => resolveBoard(boardConfig, BOARDS), [boardConfig, BOARDS]);

  const target: GenerationTarget | null = useMemo(() => {
    if (!source) return null;
    return getGenerationTarget(
      board,
      boardConfig,
      source.info.width,
      source.info.height,
      imageSettings.rotation,
    );
  }, [source, board, boardConfig, imageSettings.rotation]);

  const targetPlacement = useMemo(
    () => (target ? computePlacement(board, boardConfig, target.width, target.height) : null),
    [target, board, boardConfig],
  );
  const patternPlacement = useMemo(
    () => (pattern ? computePlacement(board, boardConfig, pattern.width, pattern.height) : null),
    [pattern, board, boardConfig],
  );
  const placement = patternPlacement ?? targetPlacement;
  const stats = useMemo(
    () => (pattern && effectivePalette ? getPatternStats(pattern, effectivePalette) : null),
    [pattern, effectivePalette],
  );
  const enabledCount = useMemo(
    () => getActiveColors(effectivePalette, generateSettings.enabledCodes).length,
    [effectivePalette, generateSettings.enabledCodes],
  );
  const recommendedBoard = useMemo(
    () => recommendedBoardForPalette(effectivePalette, BOARDS),
    [effectivePalette],
  );
  const generationKeyValue = useMemo(
    () =>
      generationKey({
        sourceUid: source?.uid ?? null,
        boardConfig,
        imageSettings,
        generateSettings,
        customPalette,
      }),
    [source?.uid, boardConfig, imageSettings, generateSettings, customPalette],
  );
  const canExport = !!pattern && !!effectivePalette && !!patternPlacement && !genError;
  const exportCtx: ExportContext | null = useMemo(() => {
    if (!pattern || !effectivePalette || !patternPlacement) return null;
    return {
      title: title || '我的拼豆图纸',
      pattern,
      palette: effectivePalette,
      placement: patternPlacement,
      owned,
      sourceDataUrl: source?.info.dataUrl ?? null,
      sourceName: source?.info.name,
    };
  }, [pattern, effectivePalette, patternPlacement, title, owned, source]);

  /* ------------------------------------------------------------------ 通知 */
  const notify = useCallback((message: string, tone: 'ok' | 'error' | 'info' = 'ok') => {
    if (toastTimer.current) window.clearTimeout(toastTimer.current);
    setToast({ id: Date.now(), message, tone });
    toastTimer.current = window.setTimeout(
      () => setToast(null),
      tone === 'error' ? 6500 : 3800,
    );
  }, []);

  useEffect(
    () => () => {
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
    },
    [],
  );

  /* ------------------------------------------------------------------ 生成 */
  useEffect(() => {
    if (!source || !effectivePalette) return;
    if (lastKeyRef.current === generationKeyValue) return;
    let cancelled = false;
    setGenerating(true);
    setGenError(null);
    const timer = window.setTimeout(() => {
      if (cancelled) return;
      try {
        const res = generatePattern({
          image: source.image,
          srcWidth: source.info.width,
          srcHeight: source.info.height,
          board,
          boardConfig,
          imageSettings,
          generate: { ...generateSettings, paletteId: effectivePalette.id },
          palette: effectivePalette,
        });
        if (cancelled) return;
        lastKeyRef.current = generationKeyValue;
        patternRef.current = res.pattern;
        setPattern(res.pattern);
        setWarnings(res.warnings);
        setGenError(null);
        setPast([]);
        setFuture([]);
        setManuallyEdited(false);
        setGenerating(false);
        setImageLoading(false);
        const used = getUsedColors(res.pattern, effectivePalette);
        const codes = new Set(used.map((u) => u.color.code));
        setActiveColor((prev) => (prev && codes.has(prev) ? prev : (used[0]?.color.code ?? null)));
        setHighlightCode((prev) => (prev && codes.has(prev) ? prev : null));
      } catch (err) {
        if (cancelled) return;
        setGenError(errorMessage(err, '生成图纸时出错，请调整设置后重试。'));
        setWarnings([]);
        setGenerating(false);
        setImageLoading(false);
      }
    }, 30);
    return () => {
      cancelled = true;
      window.clearTimeout(timer);
    };
  }, [
    generationKeyValue,
    regenNonce,
    source,
    effectivePalette,
    board,
    boardConfig,
    imageSettings,
    generateSettings,
  ]);

  /* ------------------------------------------------------------------ 锁定比例 */
  useEffect(() => {
    if (!source || boardConfig.mode !== 'free' || !boardConfig.lockAspect) return;
    const aspect = effectiveAspect(source.info.width, source.info.height, imageSettings.rotation);
    const h = Math.max(1, Math.min(MAX_DIM, Math.round(boardConfig.freeWidth / aspect)));
    if (h !== boardConfig.freeHeight) {
      setBoardConfig((prev) => ({ ...prev, freeHeight: h }));
    }
  }, [
    source,
    boardConfig.mode,
    boardConfig.lockAspect,
    boardConfig.freeWidth,
    boardConfig.freeHeight,
    imageSettings.rotation,
  ]);

  /* ------------------------------------------------------------------ 载入图片 */
  const applySample = useCallback(
    async (sample: SamplePreset, markDirty: boolean) => {
      setImageLoading(true);
      setGenerating(false);
      setGenError(null);
      setWarnings([]);
      try {
        const loaded = await loadSourceFromUrl(sample.src, sample.name);
        const rec = sample.recommended;
        const boardCfg: BoardConfig = {
          ...DEFAULT_BOARD_CONFIG,
          custom: { ...DEFAULT_BOARD_CONFIG.custom },
          presetId: rec.boardId,
          mode: 'fit',
          margin: 0,
          fitMode: rec.fitMode ?? 'contain',
          lockAspect: false,
        };
        const img: ImageSettings = {
          ...DEFAULT_IMAGE_SETTINGS,
          sampling: rec.sampling ?? 'average',
          bgMode: rec.bgMode ?? 'off',
          bgTolerance: rec.bgTolerance ?? DEFAULT_IMAGE_SETTINGS.bgTolerance,
        };
        const gen: GenerateSettings = {
          ...DEFAULT_GENERATE_SETTINGS,
          paletteId: rec.paletteId,
          maxColors: rec.maxColors,
          dithering: rec.dithering ?? 'none',
        };
        lastKeyRef.current = null;
        patternRef.current = null;
        setSource(loaded);
        setSampleId(sample.id);
        setTitle(sample.name);
        setBoardConfig(boardCfg);
        setImageSettings(img);
        setGenerateSettings(gen);
        setCustomPalette(null);
        setOwned({});
        setPattern(null);
        setPast([]);
        setFuture([]);
        setActiveColor(null);
        setHighlightCode(null);
        setTool('browse');
        setManuallyEdited(false);
        if (markDirty) setDirty(true);
        setImageLoading(false);
        setGenerating(true);
      } catch (err) {
        setImageLoading(false);
        setGenerating(false);
        notify(errorMessage(err, '示例图加载失败。'), 'error');
      }
    },
    [notify],
  );

  const loadFile = useCallback(
    async (file: File) => {
      setImageLoading(true);
      setGenerating(false);
      setGenError(null);
      setWarnings([]);
      try {
        const loaded = await loadSourceFromFile(file);
        lastKeyRef.current = null;
        patternRef.current = null;
        setSource(loaded);
        setSampleId(null);
        setTitle(stripExt(file.name) || '我的拼豆图纸');
        setImageSettings({ ...DEFAULT_IMAGE_SETTINGS });
        setPattern(null);
        setPast([]);
        setFuture([]);
        setActiveColor(null);
        setHighlightCode(null);
        setTool('browse');
        setOwned({});
        setManuallyEdited(false);
        setDirty(true);
        setImageLoading(false);
        setGenerating(true);
      } catch (err) {
        setImageLoading(false);
        setGenerating(false);
        notify(errorMessage(err, '图片读取失败，请换一张试试。'), 'error');
      }
    },
    [notify],
  );
  loadFileRef.current = loadFile;

  useEffect(() => {
    if (initRef.current) return;
    initRef.current = true;
    void applySample(SAMPLES[0], false);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  /* ------------------------------------------------------------------ 拖拽 / 粘贴 */
  modalOpenRef.current = exportOpen || infoOpen || pickerMode !== null;
  useEffect(() => {
    if (!compact) setMobileSheet(null);
  }, [compact]);
  useEffect(() => {
    let depth = 0;
    const hasFiles = (e: DragEvent) => !!e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files');
    const onEnter = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth++;
      setDragOver(true);
    };
    const onOver = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      if (e.dataTransfer) e.dataTransfer.dropEffect = 'copy';
    };
    const onLeave = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      depth = Math.max(0, depth - 1);
      if (depth === 0) setDragOver(false);
    };
    const onDrop = (e: DragEvent) => {
      if (!hasFiles(e)) return;
      e.preventDefault();
      depth = 0;
      setDragOver(false);
      if (modalOpenRef.current) return;
      const f = e.dataTransfer?.files?.[0];
      if (f) void loadFileRef.current(f);
    };
    window.addEventListener('dragenter', onEnter);
    window.addEventListener('dragover', onOver);
    window.addEventListener('dragleave', onLeave);
    window.addEventListener('drop', onDrop);
    return () => {
      window.removeEventListener('dragenter', onEnter);
      window.removeEventListener('dragover', onOver);
      window.removeEventListener('dragleave', onLeave);
      window.removeEventListener('drop', onDrop);
    };
  }, []);

  useEffect(() => {
    const onPaste = (e: ClipboardEvent) => {
      if (modalOpenRef.current) return;
      const t = e.target as HTMLElement | null;
      if (
        t &&
        (t.tagName === 'INPUT' || t.tagName === 'TEXTAREA' || t.tagName === 'SELECT' || t.isContentEditable)
      ) {
        return;
      }
      const file = imageFileFromClipboard(e);
      if (file) {
        e.preventDefault();
        void loadFileRef.current(file);
      }
    };
    window.addEventListener('paste', onPaste);
    return () => window.removeEventListener('paste', onPaste);
  }, []);

  /* ------------------------------------------------------------------ 编辑 */
  useEffect(() => {
    patternRef.current = pattern;
  }, [pattern]);

  const markDirty = useCallback(() => setDirty(true), []);

  const beginEdit = useCallback(() => {
    editBeforeRef.current = patternRef.current ? patternRef.current.cells.slice() : null;
  }, []);

  const paintCell = useCallback((row: number, col: number, code: string | null) => {
    setPattern((prev) => {
      if (!prev) return prev;
      const i = row * prev.width + col;
      if (i < 0 || i >= prev.cells.length || prev.cells[i] === code) return prev;
      const cells = prev.cells.slice();
      cells[i] = code;
      const next = { ...prev, cells };
      patternRef.current = next;
      return next;
    });
    setDirty(true);
    setManuallyEdited(true);
  }, []);

  const endEdit = useCallback(() => {
    const before = editBeforeRef.current;
    editBeforeRef.current = null;
    const cur = patternRef.current;
    if (!before || !cur || before.length !== cur.cells.length) return;
    let changed = false;
    for (let i = 0; i < before.length; i++) {
      if (before[i] !== cur.cells[i]) {
        changed = true;
        break;
      }
    }
    if (!changed) return;
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), before]);
    setFuture([]);
  }, []);

  const fillCells = useCallback((row: number, col: number, code: string) => {
    const cur = patternRef.current;
    if (!cur) return;
    const W = cur.width;
    const H = cur.height;
    if (row < 0 || row >= H || col < 0 || col >= W) return;
    const start = row * W + col;
    const target = cur.cells[start] ?? null;
    if (target === code) return;
    const cells = cur.cells.slice();
    const seen = new Uint8Array(W * H);
    const stack: number[] = [start];
    seen[start] = 1;
    let changed = 0;
    while (stack.length > 0) {
      const idx = stack.pop()!;
      if ((cur.cells[idx] ?? null) !== target) continue;
      cells[idx] = code;
      changed++;
      const x = idx % W;
      const y = (idx / W) | 0;
      const push = (n: number) => {
        if (!seen[n] && (cur.cells[n] ?? null) === target) {
          seen[n] = 1;
          stack.push(n);
        }
      };
      if (x > 0) push(idx - 1);
      if (x < W - 1) push(idx + 1);
      if (y > 0) push(idx - W);
      if (y < H - 1) push(idx + W);
    }
    if (changed === 0) return;
    const before = cur.cells.slice();
    const next = { ...cur, cells };
    patternRef.current = next;
    setPattern(next);
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), before]);
    setFuture([]);
    setDirty(true);
    setManuallyEdited(true);
    setHighlightCode((prev) => (prev === target ? code : prev));
  }, []);

  const applyReplace = useCallback(
    (from: string, to: string) => {
      const cur = patternRef.current;
      if (!cur || from === to) return;
      let changed = false;
      for (const c of cur.cells) {
        if (c === from) {
          changed = true;
          break;
        }
      }
      if (!changed) return;
      const cells = cur.cells.map((c) => (c === from ? to : c));
      const before = cur.cells.slice();
      const next = { ...cur, cells };
      patternRef.current = next;
      setPattern(next);
      setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), before]);
      setFuture([]);
      setDirty(true);
      setManuallyEdited(true);
      setHighlightCode((prev) => (prev === from ? to : prev));
      setActiveColor(to);
      setTool('brush');
      notify(`已把全图的 ${from} 替换为 ${to}；可随时撤销。`);
    },
    [notify],
  );

  const undo = useCallback(() => {
    if (past.length === 0 || !patternRef.current) return;
    const cur = patternRef.current;
    const prevCells = past[past.length - 1];
    setPast((p) => p.slice(0, -1));
    setFuture((f) => [...f, cur.cells.slice()]);
    const next = { ...cur, cells: prevCells.slice() };
    patternRef.current = next;
    setPattern(next);
    setDirty(true);
    setManuallyEdited(true);
    setHighlightCode((h) => (h && next.cells.includes(h) ? h : null));
  }, [past]);

  const redo = useCallback(() => {
    if (future.length === 0 || !patternRef.current) return;
    const cur = patternRef.current;
    const nextCells = future[future.length - 1];
    setFuture((f) => f.slice(0, -1));
    setPast((p) => [...p.slice(-(MAX_HISTORY - 1)), cur.cells.slice()]);
    const next = { ...cur, cells: nextCells.slice() };
    patternRef.current = next;
    setPattern(next);
    setDirty(true);
    setManuallyEdited(true);
    setHighlightCode((h) => (h && next.cells.includes(h) ? h : null));
  }, [future]);

  /* ------------------------------------------------------------------ 选择与工具 */
  const handleToolChange = useCallback(
    (t: Tool) => {
      if ((t === 'brush' || t === 'fill') && !activeColor) {
        const first =
          stats?.usedColors[0]?.color.code ??
          effectivePalette.colors.find((c) => !c.special && !c.transparent && !c.unidentified)
            ?.code ??
          null;
        if (first) setActiveColor(first);
        else {
          setPickerMode('brush');
          return;
        }
      }
      setTool(t);
    },
    [activeColor, stats, effectivePalette],
  );

  const handleSelectColor = useCallback(
    (code: string) => {
      setHighlightCode((prev) => (prev === code ? null : code));
      setActiveColor(code);
      setTool('brush');
    },
    [],
  );

  const handleSelectHighlight = useCallback((code: string | null) => {
    setHighlightCode(code);
    if (code) setActiveColor(code);
  }, []);

  const handlePickColor = useCallback(
    (code: string) => {
      setActiveColor(code);
      setTool('brush');
      setPickerMode(null);
      setReplaceSource(null);
      setHighlightCode((prev) => (prev && prev !== code ? null : prev));
      const col = effectivePalette.colors.find((c) => c.code === code);
      setToast({
        id: Date.now(),
        message: `已取色 ${code}${col && col.name !== code ? ` · ${col.name}` : ''}，现在可以逐格点画。`,
        tone: 'info',
      });
      if (toastTimer.current) window.clearTimeout(toastTimer.current);
      toastTimer.current = window.setTimeout(() => setToast(null), 2600);
    },
    [effectivePalette],
  );

  const handlePickerPick = useCallback(
    (code: string) => {
      if (pickerMode === 'replace' && replaceSource) {
        applyReplace(replaceSource, code);
        setPickerMode(null);
        setReplaceSource(null);
        return;
      }
      handlePickColor(code);
    },
    [pickerMode, replaceSource, applyReplace, handlePickColor],
  );

  const closePicker = useCallback(() => {
    setPickerMode(null);
    setReplaceSource(null);
  }, []);

  const openReplace = useCallback((code: string) => {
    setReplaceSource(code);
    setPickerMode('replace');
  }, []);

  const openBrushPicker = useCallback(() => {
    setReplaceSource(null);
    setPickerMode('brush');
  }, []);

  const openEnabledPicker = useCallback(() => {
    setReplaceSource(null);
    setPickerMode('enabled');
  }, []);

  /* ------------------------------------------------------------------ 图片与板型 */
  const handleImageChange = useCallback((patch: Partial<ImageSettings>) => {
    setImageSettings((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  }, []);

  const handleFitModeChange = useCallback((mode: FitMode) => {
    setBoardConfig((prev) => ({ ...prev, fitMode: mode }));
    setDirty(true);
  }, []);

  const handleBoardChange = useCallback((next: BoardConfig) => {
    setBoardConfig(next);
    setDirty(true);
  }, []);

  const handleGenerateChange = useCallback((patch: Partial<GenerateSettings>) => {
    setGenerateSettings((prev) => ({ ...prev, ...patch }));
    setDirty(true);
  }, []);

  const selectPalette = useCallback(
    (id: string) => {
      if (id === 'custom' && !customPalette) {
        notify('还没有自定义色卡，请先导入 CSV 或 JSON。', 'info');
        return;
      }
      if (id === generateSettings.paletteId) return;
      setGenerateSettings((prev) => ({ ...prev, paletteId: id, enabledCodes: null }));
      setOwned({});
      setActiveColor(null);
      setHighlightCode(null);
      setDirty(true);
    },
    [customPalette, generateSettings.paletteId, notify],
  );

  const importCustomPalette = useCallback(
    async (file: File) => {
      try {
        const text = await file.text();
        const p = parseCustomPalette(text, file.name);
        setCustomPalette(p);
        setGenerateSettings((prev) => ({ ...prev, paletteId: 'custom', enabledCodes: null }));
        setOwned({});
        setActiveColor(null);
        setHighlightCode(null);
        setDirty(true);
        notify(`已导入自定义色卡「${p.name}」，共 ${p.count} 色。`);
      } catch (err) {
        notify(errorMessage(err, '自定义色卡导入失败，请检查格式。'), 'error');
      }
    },
    [notify],
  );

  const downloadTemplate = useCallback(() => {
    downloadText('\uFEFF' + CUSTOM_PALETTE_TEMPLATE, '豆格-自定义色卡模板.csv', 'text/csv;charset=utf-8');
    notify('CSV 模板已下载：按「色号,名称,HEX」填好后即可导入。', 'info');
  }, [notify]);

  const useRecommendedBoard = useCallback(() => {
    if (!recommendedBoard) return;
    setBoardConfig((prev) => ({
      ...prev,
      presetId: recommendedBoard.id,
      mode: 'fit',
      margin: 0,
      fitMode: 'contain',
    }));
    setDirty(true);
    notify(`已改用「${recommendedBoard.name}」单板适配。`, 'info');
  }, [recommendedBoard, notify]);

  /* ------------------------------------------------------------------ 工程 */
  const saveProject = useCallback(() => {
    if (!pattern || !effectivePalette) {
      notify('还没有可保存的图纸。先导入图片让豆格生成一张吧。', 'info');
      return;
    }
    const project: ProjectFile = {
      app: 'douge',
      version: 1,
      savedAt: new Date().toISOString(),
      title: title || '我的拼豆图纸',
      source: source?.info ?? null,
      board: boardConfig,
      image: imageSettings,
      generate: { ...generateSettings, paletteId: effectivePalette.id },
      paletteId: effectivePalette.id,
      customPalette: effectivePalette.id === 'custom' ? customPalette : null,
      pattern,
      owned,
    };
    downloadText(
      serializeProject(project),
      `${slugify(title || '我的拼豆图纸')}.douge.json`,
      'application/json;charset=utf-8',
    );
    setDirty(false);
    notify('工程已保存为 .douge.json；之后用「打开工程」可继续编辑（含手动改图与备料记录）。');
  }, [pattern, effectivePalette, title, source, boardConfig, imageSettings, generateSettings, customPalette, owned, notify]);

  const openProjectFile = useCallback(
    async (file: File) => {
      setProjectLoading(true);
      setImageLoading(true);
      setGenerating(false);
      setGenError(null);
      setWarnings([]);
      try {
        const text = await file.text();
        const proj = parseProjectFile(text);
        let paletteId = proj.paletteId;
        let custom: Palette | null = proj.customPalette;
        if (paletteId === 'custom' && !custom) {
          throw new Error('工程使用自定义色卡，但没有附带色卡数据，无法恢复。');
        }
        if (paletteId !== 'custom' && !PALETTES.some((p) => p.id === paletteId)) {
          paletteId = DEFAULT_PALETTE_ID;
        }
        const palette =
          paletteId === 'custom'
            ? (custom as Palette)
            : (PALETTES.find((p) => p.id === paletteId) ?? PALETTES[0]);
        if (paletteId !== 'custom') custom = null;

        let boardCfg = proj.board;
        if (boardCfg.presetId !== 'custom' && !BOARDS.some((b) => b.id === boardCfg.presetId)) {
          boardCfg = { ...boardCfg, presetId: DEFAULT_BOARD_CONFIG.presetId };
        }
        const gen: GenerateSettings = { ...proj.generate, paletteId, enabledCodes: null };
        if (proj.generate.enabledCodes) {
          const valid = proj.generate.enabledCodes.filter((c) => palette.colors.some((p) => p.code === c));
          gen.enabledCodes = valid.length > 0 ? valid : null;
        }
        const img = proj.image;

        let loaded: LoadedSource | null = null;
        if (proj.source) {
          loaded = await loadSourceFromUrl(proj.source.dataUrl, proj.source.name);
        }

        let restored: Pattern | null = null;
        if (proj.pattern) {
          const codes = new Set(palette.colors.map((c) => c.code));
          const ok = proj.pattern.cells.every((c) => c == null || codes.has(c));
          if (ok) {
            restored = { ...proj.pattern, paletteId };
          } else if (!loaded) {
            throw new Error('工程中的图纸与色卡不一致，且没有原图，无法重新生成。');
          }
        }

        lastKeyRef.current = null;
        patternRef.current = null;
        setSource(loaded);
        setSampleId(null);
        setTitle(proj.title || '我的拼豆图纸');
        setBoardConfig(boardCfg);
        setImageSettings(img);
        setGenerateSettings(gen);
        setCustomPalette(custom);
        setOwned(proj.owned ?? {});
        setPast([]);
        setFuture([]);
        setTool('browse');
        setHighlightCode(null);
        setDirty(false);
        setImageLoading(false);

        if (restored) {
          const used = getUsedColors(restored, palette);
          patternRef.current = restored;
          setPattern(restored);
          setActiveColor(used[0]?.color.code ?? null);
          setManuallyEdited(true);
          setWarnings([]);
          setGenerating(false);
          if (loaded) {
            lastKeyRef.current = generationKey({
              sourceUid: loaded.uid,
              boardConfig: boardCfg,
              imageSettings: img,
              generateSettings: gen,
              customPalette: custom,
            });
          }
          notify('工程已恢复：手动改图、备料记录与设置都在。');
        } else {
          setPattern(null);
          setActiveColor(null);
          setManuallyEdited(false);
          setGenerating(true);
          notify('工程已打开：正在按原图与设置重新生成图纸。');
        }
      } catch (err) {
        setImageLoading(false);
        setGenerating(false);
        notify(errorMessage(err, '工程文件打开失败。'), 'error');
      } finally {
        setProjectLoading(false);
      }
    },
    [notify],
  );

  /* ------------------------------------------------------------------ 焦点与弹窗 */
  const openInfo = useCallback((tab: InfoTab) => {
    setInfoTab(tab);
    setInfoOpen(true);
  }, []);

  const openExport = useCallback((tab: ExportTab = 'pdf') => {
    if (!pattern) return;
    if (compact) setMobileSheet(null);
    setExportTab(tab);
    setExportOpen(true);
  }, [pattern, compact]);

  const stepFocus = useCallback(
    (dir: number) => {
      const list = stats?.usedColors ?? [];
      if (list.length === 0) return;
      const idx = highlightCode ? list.findIndex((u) => u.color.code === highlightCode) : -1;
      const next = (Math.max(0, idx) + dir + list.length) % list.length;
      const code = list[next].color.code;
      setHighlightCode(code);
      setActiveColor(code);
    },
    [stats, highlightCode],
  );

  const retryGeneration = useCallback(() => {
    lastKeyRef.current = null;
    setGenError(null);
    setGenerating(true);
    setRegenNonce((n) => n + 1);
  }, []);

  /* ------------------------------------------------------------------ 快捷键 */
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (modalOpenRef.current) return;
      if (e.key === 'Escape' && mobileSheet) {
        e.preventDefault();
        setMobileSheet(null);
        return;
      }
      const el = e.target as HTMLElement | null;
      const typing =
        !!el &&
        (el.tagName === 'INPUT' || el.tagName === 'TEXTAREA' || el.tagName === 'SELECT' || el.isContentEditable);
      const mod = e.ctrlKey || e.metaKey;
      if (mod && e.key.toLowerCase() === 's') {
        e.preventDefault();
        saveProject();
        return;
      }
      if (typing) return;
      if (mod && e.key.toLowerCase() === 'z') {
        e.preventDefault();
        if (e.shiftKey) redo();
        else undo();
        return;
      }
      if (mod && e.key.toLowerCase() === 'y') {
        e.preventDefault();
        redo();
        return;
      }
      if (e.key === 'ArrowLeft' && highlightCode) {
        e.preventDefault();
        stepFocus(-1);
        return;
      }
      if (e.key === 'ArrowRight' && highlightCode) {
        e.preventDefault();
        stepFocus(1);
        return;
      }
      if (e.key === 'Escape') {
        if (highlightCode) setHighlightCode(null);
        return;
      }
      if (mod || e.altKey) return;
      const k = e.key.toLowerCase();
      if (k === 'v') handleToolChange('browse');
      else if (k === 'b') handleToolChange('brush');
      else if (k === 'e') handleToolChange('eraser');
      else if (k === 'f') handleToolChange('fill');
      else if (k === 'i') handleToolChange('eyedropper');
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [saveProject, undo, redo, highlightCode, stepFocus, handleToolChange, mobileSheet]);

  /* ------------------------------------------------------------------ 标题 */
  useEffect(() => {
    document.title = `${title || '我的拼豆图纸'} · 豆格`;
  }, [title]);

  /* ------------------------------------------------------------------ 渲染 */
  const handleTitleChange = (v: string) => {
    setTitle(v);
    setDirty(true);
  };

  /* 设置面板在桌面左栏与手机底部面板中复用；手机上不再把长表单堆在图纸下方。 */
  const imagePanelEl = (
    <ImagePanel
      source={source}
      sampleId={sampleId}
      imageSettings={imageSettings}
      fitMode={boardConfig.fitMode}
      layoutMode={boardConfig.mode}
      imageLoading={imageLoading}
      onFile={(f) => {
        if (compact) setMobileSheet(null);
        void loadFile(f);
      }}
      onSample={(s) => {
        if (compact) setMobileSheet(null);
        void applySample(s, true);
      }}
      onChange={handleImageChange}
      onFitModeChange={handleFitModeChange}
    />
  );
  const boardPanelEl = (
    <BoardPanel
      config={boardConfig}
      board={board}
      target={target}
      placement={targetPlacement}
      onChange={handleBoardChange}
    />
  );
  const palettePanelEl = (
    <PalettePanel
      palette={effectivePalette}
      customPalette={customPalette}
      generate={generateSettings}
      enabledCount={enabledCount}
      recommendedBoard={recommendedBoard}
      currentBoard={board}
      onChange={handleGenerateChange}
      onSelectPalette={selectPalette}
      onOpenEnabled={openEnabledPicker}
      onImportCustom={(f) => void importCustomPalette(f)}
      onDownloadTemplate={downloadTemplate}
      onOpenSources={() => openInfo('sources')}
      onUseRecommendedBoard={useRecommendedBoard}
    />
  );
  const rightPanelEl = (
    <RightPanel
      title={title}
      onTitleChange={handleTitleChange}
      pattern={pattern}
      palette={effectivePalette}
      stats={stats}
      placement={patternPlacement}
      board={board}
      owned={owned}
      onChangeOwned={(next) => {
        setOwned(next);
        setDirty(true);
      }}
      highlightCode={highlightCode}
      activeColor={activeColor}
      onSelectColor={handleSelectColor}
      onReplaceColor={openReplace}
      onOpenBrushPicker={openBrushPicker}
      onOpenExport={openExport}
      onOpenHelp={() => openInfo('help')}
      onOpenSources={() => openInfo('sources')}
      onSaveProject={saveProject}
      canExport={canExport}
      dirty={dirty}
    />
  );

  const mobileSheetMeta =
    mobileSheet === 'image'
      ? {
          eyebrow: '画面设置',
          title: '图片与构图',
          subtitle: `${source?.info.name ?? '未导入图片'} · 支持 PNG / JPG / WebP / GIF / BMP / SVG`,
        }
      : mobileSheet === 'board'
        ? {
            eyebrow: '板型与尺寸',
            title: '拼豆板与尺寸',
            subtitle: `${board.name} · ${
              boardConfig.mode === 'fit' ? '单板适配' : boardConfig.mode === 'multi' ? '多板拼接' : '自由尺寸'
            }${pattern ? ` · 图纸 ${pattern.width}×${pattern.height}` : ''}`,
          }
        : mobileSheet === 'palette'
          ? {
              eyebrow: '色号与配色',
              title: '色号库与配色',
              subtitle: `${effectivePalette.shortName} · 可自动配色 ${enabledCount} 色 · 本图 ${stats?.colorCount ?? 0} 色`,
            }
          : mobileSheet === 'bom'
            ? {
                eyebrow: '清单与备料',
                title: '图纸摘要与备料',
                subtitle: `${pattern ? `${pattern.width}×${pattern.height} 格 · ` : ''}${stats?.totalBeads ?? 0} 颗 · ${stats?.colorCount ?? 0} 色`,
              }
            : null;

  return (
    <div className="app">
      <TopBar
        onOpenResearch={() => openInfo('research')}
        onOpenHelp={() => openInfo('help')}
        onOpenSources={() => openInfo('sources')}
        onSaveProject={saveProject}
        onOpenProjectFile={(f) => void openProjectFile(f)}
        onExport={() => openExport('pdf')}
        canExport={canExport}
        dirty={dirty}
        projectLoading={projectLoading}
      />

      <main className="workspace">
        {!compact && (
          <aside className="left-panel" aria-label="转换设置">
            <p className="left-intro">
              <span>从图片到图纸</span>
              改任何一项都会自动重算；满意后再去右侧精修与导出。
            </p>
            {imagePanelEl}
            {boardPanelEl}
            {palettePanelEl}
            <p className="left-foot">
              色卡与板型参考了公开资料；色值为屏幕近似，采购请以实物色卡为准。
            </p>
          </aside>
        )}

        <Stage
          pattern={pattern}
          palette={effectivePalette}
          board={board}
          placement={placement}
          stats={stats}
          previewMode={previewMode}
          onPreviewModeChange={setPreviewMode}
          showGrid={showGrid}
          onShowGridChange={setShowGrid}
          highlightCode={highlightCode}
          activeColor={activeColor}
          tool={tool}
          onToolChange={handleToolChange}
          onSelectBrush={openBrushPicker}
          onPickColor={handlePickColor}
          onSelectHighlight={handleSelectHighlight}
          onBeginEdit={beginEdit}
          onPaint={paintCell}
          onFill={fillCells}
          onEndEdit={endEdit}
          onUndo={undo}
          onRedo={redo}
          canUndo={past.length > 0 && !!pattern}
          canRedo={future.length > 0 && !!pattern}
          generating={generating}
          imageLoading={imageLoading}
          error={genError}
          warnings={warnings}
          onRetry={retryGeneration}
          onRequestColor={openBrushPicker}
          edited={manuallyEdited}
        />

        {!compact && rightPanelEl}
      </main>

      {compact && (
        <MobileDock
          active={mobileSheet}
          onOpen={(tab) => setMobileSheet((prev) => (prev === tab ? null : tab))}
          onExport={() => openExport('pdf')}
          canExport={canExport}
        />
      )}

      {compact && (
        <MobileSheet
          open={mobileSheet !== null}
          eyebrow={mobileSheetMeta?.eyebrow}
          title={mobileSheetMeta?.title ?? ''}
          subtitle={mobileSheetMeta?.subtitle}
          onClose={() => setMobileSheet(null)}
        >
          {mobileSheet === 'image' && imagePanelEl}
          {mobileSheet === 'board' && boardPanelEl}
          {mobileSheet === 'palette' && palettePanelEl}
          {mobileSheet === 'bom' && rightPanelEl}
        </MobileSheet>
      )}

      <ColorPickerModal
        open={pickerMode !== null}
        mode={pickerMode}
        palette={effectivePalette}
        enabledCodes={generateSettings.enabledCodes}
        activeColor={activeColor}
        replaceSource={replaceSource}
        onClose={closePicker}
        onPick={handlePickerPick}
        onApplyEnabled={(codes) => {
          setGenerateSettings((prev) => ({ ...prev, enabledCodes: codes }));
          setDirty(true);
          notify(codes === null ? '已恢复默认选色（排除透明 / 特殊 / 未识别色）。' : `已选 ${codes.length} 个可用色号，正在重新配色。`, 'info');
        }}
      />

      <InfoModal
        open={infoOpen}
        tab={infoTab}
        onTabChange={setInfoTab}
        onClose={() => setInfoOpen(false)}
      />

      {exportOpen && exportCtx && (
        <ExportModal
          open={exportOpen}
          onClose={() => setExportOpen(false)}
          ctx={exportCtx}
          onNotify={notify}
          initialTab={exportTab}
        />
      )}

      <Toast toast={toast} onClose={() => setToast(null)} />

      {dragOver && (
        <div className="drop-overlay" aria-hidden="true">
          <div className="drop-card">
            <span className="drop-icon">
              <ImagePlus size={30} />
            </span>
            <strong>松开即可导入图片</strong>
            <span>PNG / JPG / WebP / GIF / BMP / SVG / AVIF · 图片只在本机处理</span>
          </div>
        </div>
      )}
    </div>
  );
}
