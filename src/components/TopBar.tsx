// SPDX-License-Identifier: MIT
import { useEffect, useRef, useState } from 'react';
import { createPortal } from 'react-dom';
import {
  BookOpen,
  CircleHelp,
  Database,
  Download,
  FolderOpen,
  Menu,
  Save,
  ShieldCheck,
  X,
} from 'lucide-react';

interface TopBarProps {
  onOpenResearch: () => void;
  onOpenHelp: () => void;
  onOpenSources: () => void;
  onSaveProject: () => void;
  onOpenProjectFile: (file: File) => void;
  onExport: () => void;
  canExport: boolean;
  dirty: boolean;
  projectLoading?: boolean;
}

export function TopBar({
  onOpenResearch,
  onOpenHelp,
  onOpenSources,
  onSaveProject,
  onOpenProjectFile,
  onExport,
  canExport,
  dirty,
  projectLoading,
}: TopBarProps) {
  const projectRef = useRef<HTMLInputElement>(null);
  const [menuOpen, setMenuOpen] = useState(false);
  const menuCloseRef = useRef<HTMLButtonElement>(null);
  const menuPrevRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!menuOpen) return;
    menuPrevRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => menuCloseRef.current?.focus({ preventScroll: true }), 40);
    const onKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape') setMenuOpen(false);
    };
    window.addEventListener('keydown', onKey);
    return () => {
      window.clearTimeout(timer);
      window.removeEventListener('keydown', onKey);
      menuPrevRef.current?.focus?.({ preventScroll: true });
    };
  }, [menuOpen]);

  return (
    <header className="topbar">
      <div className="brand">
        <span className="brand-mark" aria-hidden="true">
          <svg viewBox="0 0 40 40" width="38" height="38">
            <rect width="40" height="40" rx="11" fill="#231F1A" />
            <circle cx="13.5" cy="13.5" r="5.2" fill="#F2C14E" />
            <circle cx="26.5" cy="13.5" r="5.2" fill="#E45A3B" />
            <circle cx="13.5" cy="26.5" r="5.2" fill="#2F7A68" />
            <circle cx="26.5" cy="26.5" r="5.2" fill="#FBF6EA" />
            <circle cx="13.5" cy="13.5" r="1.8" fill="#231F1A" />
            <circle cx="26.5" cy="13.5" r="1.8" fill="#231F1A" />
            <circle cx="13.5" cy="26.5" r="1.8" fill="#231F1A" />
            <circle cx="26.5" cy="26.5" r="1.8" fill="#231F1A" />
          </svg>
        </span>
        <div className="brand-text">
          <div className="brand-name-row">
            <span className="brand-name">豆格</span>
            <span className="brand-en">DOUGE</span>
          </div>
          <span className="brand-sub">拼豆图纸工作台 · 把喜欢的图，拼成一颗颗豆子</span>
        </div>
      </div>

      <nav className="topnav" aria-label="主导航">
        <span className="nav-item active">工作台</span>
        <button type="button" className="nav-item" onClick={onOpenResearch}>
          <BookOpen size={14} /> 调研笔记
        </button>
        <button type="button" className="nav-item" onClick={onOpenHelp}>
          <CircleHelp size={14} /> 使用指南
        </button>
      </nav>

      <div className="topbar-actions">
        <span className="local-pill" title="所有图片处理都在本机浏览器里完成，不上传服务器">
          <ShieldCheck size={13} /> 本地处理
        </span>
        <input
          ref={projectRef}
          type="file"
          accept=".json,.douge.json,application/json"
          className="visually-hidden"
          onChange={(e) => {
            const f = e.target.files?.[0];
            if (f) onOpenProjectFile(f);
            e.target.value = '';
          }}
        />
        <button
          type="button"
          className="btn btn-ghost topbar-btn"
          onClick={() => projectRef.current?.click()}
          disabled={projectLoading}
          title="打开 .douge.json 工程文件"
        >
          <FolderOpen size={15} />
          <span>打开工程</span>
        </button>
        <button
          type="button"
          className="btn btn-ghost topbar-btn"
          onClick={onSaveProject}
          title="保存为 .douge.json 工程文件，之后可继续编辑"
        >
          <Save size={15} />
          <span>保存工程</span>
          {dirty && <span className="dirty-dot" aria-label="有未保存修改" />}
        </button>
        <button
          type="button"
          className="btn btn-ghost topbar-more"
          onClick={() => setMenuOpen(true)}
          aria-label="更多操作：打开/保存工程、调研笔记与使用指南"
          aria-haspopup="dialog"
          title="更多操作"
        >
          <Menu size={18} />
        </button>
        <button
          type="button"
          className="btn btn-primary topbar-export"
          onClick={onExport}
          disabled={!canExport}
          title="导出 PDF / PNG / SVG / 数据 / 硬件包"
        >
          <Download size={16} />
          <span>导出图纸</span>
        </button>
      </div>

      {menuOpen &&
        createPortal(
          <div
            className="tm-overlay"
            onPointerDown={(e) => {
              if (e.target === e.currentTarget) setMenuOpen(false);
            }}
          >
            <section className="tm-sheet" role="dialog" aria-modal="true" aria-label="工程与信息">
              <div className="tm-grab" aria-hidden="true" />
              <header className="tm-head">
                <div>
                  <span className="tm-eyebrow">豆格 · DOUGE</span>
                  <h2>工程与信息</h2>
                </div>
                <button
                  ref={menuCloseRef}
                  type="button"
                  className="ms-close"
                  onClick={() => setMenuOpen(false)}
                  aria-label="关闭菜单"
                >
                  <X size={19} />
                </button>
              </header>
              <div className="tm-list">
                <button
                  type="button"
                  className="tm-item"
                  onClick={() => {
                    setMenuOpen(false);
                    projectRef.current?.click();
                  }}
                  disabled={projectLoading}
                >
                  <span className="tm-ico">
                    <FolderOpen size={18} />
                  </span>
                  <span className="tm-copy">
                    <strong>打开工程</strong>
                    <small>继续编辑之前保存的 .douge.json</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="tm-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onSaveProject();
                  }}
                >
                  <span className="tm-ico">
                    <Save size={18} />
                  </span>
                  <span className="tm-copy">
                    <strong>保存工程</strong>
                    <small>含原图、设置、手改与备料记录</small>
                  </span>
                  {dirty && <span className="tm-flag">未保存</span>}
                </button>
                <div className="tm-sep" />
                <button
                  type="button"
                  className="tm-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenResearch();
                  }}
                >
                  <span className="tm-ico">
                    <BookOpen size={18} />
                  </span>
                  <span className="tm-copy">
                    <strong>调研笔记</strong>
                    <small>竞品、板型、色卡与硬件协议</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="tm-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenHelp();
                  }}
                >
                  <span className="tm-ico">
                    <CircleHelp size={18} />
                  </span>
                  <span className="tm-copy">
                    <strong>使用指南</strong>
                    <small>四步流程、导出说明与快捷键</small>
                  </span>
                </button>
                <button
                  type="button"
                  className="tm-item"
                  onClick={() => {
                    setMenuOpen(false);
                    onOpenSources();
                  }}
                >
                  <span className="tm-ico">
                    <Database size={18} />
                  </span>
                  <span className="tm-copy">
                    <strong>数据来源与许可</strong>
                    <small>色卡、字体与协议来源</small>
                  </span>
                </button>
              </div>
            </section>
          </div>,
          document.body,
        )}
    </header>
  );
}
