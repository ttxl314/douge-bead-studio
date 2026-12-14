// SPDX-License-Identifier: MIT
import { useEffect, useMemo, useRef, useState } from 'react';
import { Check, Search, Sparkles, X } from 'lucide-react';
import type { Palette, PaletteColor } from '../types';
import { getDefaultEnabledCodes } from '../lib/palette';

export type PickerMode = 'brush' | 'enabled' | 'replace' | null;

interface ColorPickerModalProps {
  open: boolean;
  mode: PickerMode;
  palette: Palette | null;
  enabledCodes: string[] | null;
  activeColor: string | null;
  replaceSource?: string | null;
  onClose: () => void;
  onPick: (code: string) => void;
  onApplyEnabled: (codes: string[] | null) => void;
}

function isVisible(c: PaletteColor): boolean {
  return !c.unidentified;
}

export function ColorPickerModal({
  open,
  mode,
  palette,
  enabledCodes,
  activeColor,
  replaceSource = null,
  onClose,
  onPick,
  onApplyEnabled,
}: ColorPickerModalProps) {
  const [query, setQuery] = useState('');
  const [selected, setSelected] = useState<Set<string>>(new Set());
  const searchRef = useRef<HTMLInputElement>(null);

  const defaultCodes = useMemo(() => (palette ? getDefaultEnabledCodes(palette) : []), [palette]);
  const visibleColors = useMemo(
    () => (palette ? palette.colors.filter(isVisible) : []),
    [palette],
  );

  useEffect(() => {
    if (!open || !palette || !mode) return;
    setQuery('');
    if (mode === 'enabled') {
      const base = enabledCodes ? enabledCodes.filter((c) => palette.colors.some((p) => p.code === c)) : defaultCodes;
      setSelected(new Set(base));
    } else {
      setSelected(new Set());
    }
    const t = window.setTimeout(() => searchRef.current?.focus(), 60);
    return () => window.clearTimeout(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, mode, palette?.id, enabledCodes]);

  useEffect(() => {
    if (!open) return;
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        e.preventDefault();
        onClose();
      }
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [open, onClose]);

  if (!open || !palette || !mode) return null;

  const q = query.trim().toLowerCase();
  const filtered = q
    ? visibleColors.filter((c) =>
        `${c.code} ${c.name} ${c.hex} ${c.group}`.toLowerCase().includes(q),
      )
    : visibleColors;

  const groups: Array<{ name: string; colors: PaletteColor[] }> = [];
  for (const c of filtered) {
    let g = groups[groups.length - 1];
    if (!g || g.name !== c.group) {
      g = { name: c.group, colors: [] };
      groups.push(g);
    }
    g.colors.push(c);
  }

  const toggle = (code: string) => {
    setSelected((prev) => {
      const next = new Set(prev);
      if (next.has(code)) next.delete(code);
      else next.add(code);
      return next;
    });
  };

  const toggleGroup = (colors: PaletteColor[]) => {
    setSelected((prev) => {
      const next = new Set(prev);
      const allOn = colors.every((c) => next.has(c.code));
      for (const c of colors) {
        if (allOn) next.delete(c.code);
        else next.add(c.code);
      }
      return next;
    });
  };

  const applyEnabled = () => {
    const picked = visibleColors.filter((c) => selected.has(c.code)).map((c) => c.code);
    if (picked.length === 0) return;
    const def = new Set(defaultCodes);
    const sameAsDefault =
      picked.length === def.size && picked.every((c) => def.has(c));
    onApplyEnabled(sameAsDefault ? null : picked);
    onClose();
  };

  const defaultSet = new Set(defaultCodes);
  const isReplace = mode === 'replace';
  const isPickOne = mode === 'brush' || isReplace;
  const replaceColor = replaceSource
    ? palette.colors.find((c) => c.code === replaceSource)
    : null;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal cp-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="cp-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="modal-head">
          <div>
            <span className="eyebrow">
              {isReplace ? '全图替换色号' : mode === 'brush' ? '画笔颜色' : '可用色号'}
            </span>
            <h2 id="cp-title">
              {isReplace
                ? `把 ${replaceSource ?? ''} 全部替换为…`
                : mode === 'brush'
                  ? '从色卡里选一个颜色'
                  : '选择你手头有的色号'}
            </h2>
            <p className="modal-sub">
              {palette.name} · 共 {visibleColors.length} 色
              {isReplace
                ? ` · 全图所有 ${replaceSource ?? ''} 会统一替换成目标色号，可在替换后撤销。`
                : mode === 'enabled'
                  ? ' · 只勾选的色号会参与自动配色；特效/透明色可手动启用。'
                  : ' · 点颜色即可选为画笔；也可以直接右键画布取色。'}
            </p>
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="cp-toolbar">
          <div className="search-box">
            <Search size={15} />
            <input
              ref={searchRef}
              type="search"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              placeholder="搜索色号、名称或 HEX，如 C7 / 红 / #E30328"
              aria-label="搜索色号"
            />
          </div>
          {mode === 'enabled' && (
            <div className="cp-tools">
              <span className="cp-count">
                已选 <strong>{selected.size}</strong> / {visibleColors.length}
              </span>
              <button
                type="button"
                className="link-btn"
                onClick={() => setSelected(new Set(defaultCodes))}
                title="只选常规色：排除特殊材质、透明与未识别色"
              >
                仅常规色
              </button>
              <span className="dot-sep">·</span>
              <button
                type="button"
                className="link-btn"
                onClick={() => setSelected(new Set(visibleColors.map((c) => c.code)))}
              >
                全选
              </button>
              <span className="dot-sep">·</span>
              <button type="button" className="link-btn" onClick={() => setSelected(new Set())}>
                清空
              </button>
            </div>
          )}
        </div>

        <div className="cp-body">
          {groups.length === 0 ? (
            <div className="cp-empty">
              没有找到匹配「{query}」的色号。试试只输入字母+数字（如 C7），或清空搜索。
            </div>
          ) : (
            groups.map((g) => {
              const allOn = g.colors.every((c) => selected.has(c.code));
              return (
                <div className="cp-group" key={g.name}>
                  <div className="cp-group-head">
                    <span>
                      {g.name} 系 <small>{g.colors.length} 色</small>
                    </span>
                    {mode === 'enabled' && (
                      <button type="button" className="link-btn" onClick={() => toggleGroup(g.colors)}>
                        {allOn ? '取消本组' : '全选本组'}
                      </button>
                    )}
                  </div>
                  <div className="cp-grid">
                    {g.colors.map((c) => {
                      const picked =
                        mode === 'enabled'
                          ? selected.has(c.code)
                          : isReplace
                            ? c.code === replaceSource
                            : activeColor === c.code;
                      const isDefault = defaultSet.has(c.code);
                      return (
                        <button
                          key={c.code}
                          type="button"
                          className={`cp-color ${picked ? 'on' : ''} ${c.special || c.transparent ? 'fx' : ''}`}
                          onClick={() => {
                            if (isPickOne) onPick(c.code);
                            else toggle(c.code);
                          }}
                          title={`${c.code}${c.name !== c.code ? ` · ${c.name}` : ''} · ${c.hex}${
                            c.special ? ' · 特殊材质（默认不参与配色）' : ''
                          }${c.transparent ? ' · 透明色（默认不参与配色）' : ''}${
                            mode === 'enabled' && !isDefault ? ' · 默认排除' : ''
                          }`}
                          aria-pressed={mode === 'enabled' ? picked : undefined}
                        >
                          <span className="cp-swatch" style={{ background: c.hex }}>
                            {picked && (
                              <span className="cp-check">
                                <Check size={15} strokeWidth={3} />
                              </span>
                            )}
                          </span>
                          <span className="cp-meta">
                            <span className="cp-code" style={{ fontFamily: 'var(--font-mono)' }}>
                              {c.code}
                            </span>
                            {c.name !== c.code && <span className="cp-name">{c.name}</span>}
                            {(c.special || c.transparent) && (
                              <span className="cp-flag">
                                {c.transparent ? '透明' : '特效'}
                              </span>
                            )}
                            {mode === 'enabled' && !isDefault && !c.special && !c.transparent && (
                              <span className="cp-flag muted">未识别</span>
                            )}
                          </span>
                        </button>
                      );
                    })}
                  </div>
                </div>
              );
            })
          )}
        </div>

        <div className="modal-foot cp-foot">
          {mode === 'enabled' ? (
            <>
              <div className="cp-foot-note">
                <Sparkles size={13} />
                <span>
                  标「特效 / 透明」的颜色默认不参与自动配色；想用也可手动勾选。选好后会立刻重新生成图纸。
                </span>
              </div>
              <div className="modal-foot-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  取消
                </button>
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={applyEnabled}
                  disabled={selected.size === 0}
                >
                  <Check size={15} /> 应用选色（{selected.size} 色）
                </button>
              </div>
            </>
          ) : (
            <>
              <div className="cp-foot-note">
                {isReplace ? (
                  <span>
                    当前替换：
                    {replaceColor ? (
                      <>
                        <strong style={{ fontFamily: 'var(--font-mono)' }}>
                          {' '}
                          {replaceColor.code}
                          {replaceColor.name !== replaceColor.code ? ` · ${replaceColor.name}` : ''}
                        </strong>{' '}
                        → 点上方任意颜色作为目标；替换会进入撤销历史。
                      </>
                    ) : (
                      ' 请选择目标色号。'
                    )}
                  </span>
                ) : (
                  <span>
                    当前画笔：
                    {activeColor ? (
                      <strong style={{ fontFamily: 'var(--font-mono)' }}> {activeColor}</strong>
                    ) : (
                      ' 未选择'
                    )}
                    。选中后可直接在画布上逐格点画。
                  </span>
                )}
              </div>
              <div className="modal-foot-actions">
                <button type="button" className="btn btn-ghost" onClick={onClose}>
                  关闭
                </button>
              </div>
            </>
          )}
        </div>
      </div>
    </div>
  );
}
