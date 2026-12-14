// SPDX-License-Identifier: MIT
import { useEffect, useRef, type ReactNode } from 'react';
import { createPortal } from 'react-dom';
import { X } from 'lucide-react';

interface MobileSheetProps {
  open: boolean;
  eyebrow?: string;
  title: string;
  subtitle?: string;
  onClose: () => void;
  children: ReactNode;
}

/**
 * 手机/平板底部面板：复用桌面端的设置面板，避免把长表单堆在图纸下方。
 * Esc 由 App 统一处理（这样上层还有取色/信息弹窗时不会把面板一起关掉）。
 */
export function MobileSheet({ open, eyebrow, title, subtitle, onClose, children }: MobileSheetProps) {
  const closeRef = useRef<HTMLButtonElement>(null);
  const previousRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    if (!open) return;
    previousRef.current =
      document.activeElement instanceof HTMLElement ? document.activeElement : null;
    const timer = window.setTimeout(() => closeRef.current?.focus({ preventScroll: true }), 40);
    return () => {
      window.clearTimeout(timer);
      previousRef.current?.focus?.({ preventScroll: true });
    };
  }, [open]);

  if (!open) return null;

  return createPortal(
    <div
      className="ms-overlay"
      onPointerDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <section className="ms-sheet" role="dialog" aria-modal="true" aria-label={title}>
        <div className="ms-grab" aria-hidden="true" />
        <header className="ms-head">
          <div className="ms-head-text">
            {eyebrow && <span className="ms-eyebrow">{eyebrow}</span>}
            <h2>{title}</h2>
            {subtitle && <p className="ms-sub">{subtitle}</p>}
          </div>
          <button
            ref={closeRef}
            type="button"
            className="ms-close"
            onClick={onClose}
            aria-label="关闭面板"
          >
            <X size={19} />
          </button>
        </header>
        <div className="ms-body">{children}</div>
        <footer className="ms-foot">
          <button type="button" className="btn btn-primary ms-done" onClick={onClose}>
            完成，返回图纸
          </button>
        </footer>
      </section>
    </div>,
    document.body,
  );
}
