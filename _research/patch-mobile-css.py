# SPDX-License-Identifier: MIT
from pathlib import Path
p=Path('src/styles/app.css')
s=p.read_text(encoding='utf-8')
start=s.index('@media (max-width: 1380px) {')
end=s.index('@media (prefers-reduced-motion: reduce) {')
new = r'''/* ==========================================================================
   手机 / 平板适配：≤1120px 使用底部导航 + 底部面板；桌面三栏保持不变
   ========================================================================== */
.topbar-more {
  display: none;
  width: 38px;
  height: 38px;
  padding: 0;
  border-radius: 11px;
  align-items: center;
  justify-content: center;
}
.mobile-dock {
  display: none;
  flex-shrink: 0;
  height: calc(58px + env(safe-area-inset-bottom));
  padding: 4px 6px env(safe-area-inset-bottom);
  align-items: stretch;
  justify-content: space-around;
  background: rgba(255, 253, 248, 0.97);
  border-top: 1px solid var(--line);
  box-shadow: 0 -14px 34px -26px rgba(35, 31, 26, 0.55);
  backdrop-filter: blur(14px);
  z-index: 35;
}
.dock-item {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  align-items: center;
  justify-content: center;
  gap: 3px;
  padding: 4px 2px;
  border: none;
  border-radius: 12px;
  background: transparent;
  color: var(--muted);
  font-size: 10px;
  font-weight: 650;
  line-height: 1.1;
}
.dock-item.on {
  color: var(--accent-dark);
  background: var(--accent-softer);
}
.dock-item:active:not(:disabled) {
  background: var(--paper-deep);
}
.dock-item:disabled {
  opacity: 0.4;
}
.dock-export {
  color: var(--accent-dark);
}
.ms-overlay,
.tm-overlay {
  position: fixed;
  inset: 0;
  z-index: 80;
  display: flex;
  align-items: flex-end;
  justify-content: center;
  background: rgba(28, 24, 20, 0.48);
  backdrop-filter: blur(3px);
  animation: fadeIn 0.18s ease;
}
.tm-overlay {
  z-index: 90;
}
.ms-sheet,
.tm-sheet {
  width: min(620px, 100%);
  max-height: 90dvh;
  display: flex;
  flex-direction: column;
  overflow: hidden;
  background: var(--paper);
  border-radius: 24px 24px 0 0;
  box-shadow: 0 -22px 60px -18px rgba(35, 31, 26, 0.45);
  padding-bottom: env(safe-area-inset-bottom);
  animation: sheetUp 0.26s cubic-bezier(0.22, 0.8, 0.3, 1);
}
.ms-grab,
.tm-grab {
  width: 42px;
  height: 4px;
  flex-shrink: 0;
  border-radius: 999px;
  background: var(--line-strong);
  margin: 9px auto 2px;
}
.ms-head,
.tm-head {
  flex-shrink: 0;
  display: flex;
  align-items: flex-start;
  justify-content: space-between;
  gap: 10px;
  padding: 6px 18px 10px;
}
.ms-head-text {
  min-width: 0;
}
.ms-eyebrow,
.tm-eyebrow {
  display: block;
  margin-bottom: 2px;
  font-family: var(--font-mono);
  font-size: 8.5px;
  font-weight: 700;
  letter-spacing: 0.2em;
  color: var(--accent-dark);
  text-transform: uppercase;
}
.ms-head h2,
.tm-head h2 {
  font-family: var(--font-serif);
  font-size: 22px;
  font-weight: 800;
  line-height: 1.15;
  color: var(--ink);
}
.ms-sub {
  margin-top: 3px;
  font-size: 10.5px;
  line-height: 1.4;
  color: var(--muted);
  overflow: hidden;
  text-overflow: ellipsis;
  white-space: nowrap;
}
.ms-close {
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 50%;
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink-soft);
}
.ms-close:active {
  background: var(--paper-deep);
}
.ms-body {
  flex: 1;
  min-height: 0;
  overflow-y: auto;
  overscroll-behavior: contain;
  -webkit-overflow-scrolling: touch;
  padding: 8px 16px 14px;
}
.ms-foot {
  flex-shrink: 0;
  padding: 8px 16px 10px;
  border-top: 1px solid rgba(206, 194, 174, 0.5);
  background: rgba(250, 247, 240, 0.94);
}
.ms-done {
  width: 100%;
  height: 44px;
  border-radius: 12px;
  font-size: 13px;
}
.tm-list {
  padding: 0 12px 12px;
  overflow-y: auto;
  overscroll-behavior: contain;
}
.tm-item {
  display: flex;
  align-items: center;
  gap: 12px;
  width: 100%;
  padding: 10px 12px;
  border: none;
  border-radius: 14px;
  background: transparent;
  color: var(--ink);
  text-align: left;
}
.tm-item:hover,
.tm-item:active {
  background: rgba(238, 232, 221, 0.85);
}
.tm-item:disabled {
  opacity: 0.45;
}
.tm-ico {
  flex-shrink: 0;
  width: 38px;
  height: 38px;
  display: inline-flex;
  align-items: center;
  justify-content: center;
  border-radius: 12px;
  border: 1px solid var(--line);
  background: var(--card);
  color: var(--ink-soft);
}
.tm-copy {
  flex: 1;
  min-width: 0;
  display: flex;
  flex-direction: column;
  gap: 2px;
}
.tm-copy strong {
  font-size: 13px;
  font-weight: 700;
}
.tm-copy small {
  font-size: 10px;
  color: var(--muted);
}
.tm-flag {
  flex-shrink: 0;
  padding: 3px 7px;
  border-radius: 999px;
  background: var(--accent-soft);
  color: var(--accent-dark);
  font-size: 9px;
  font-weight: 700;
}
.tm-sep {
  height: 1px;
  margin: 6px 12px;
  background: var(--line);
}
@keyframes sheetUp {
  from {
    opacity: 0.65;
    transform: translateY(34px);
  }
  to {
    opacity: 1;
    transform: translateY(0);
  }
}

@media (max-width: 1380px) {
  :root {
    --left-w: 304px;
    --right-w: 318px;
  }
  .brand-sub {
    display: none;
  }
  .topbar {
    gap: 12px;
    padding: 0 16px;
  }
  .topnav {
    margin-left: 2px;
  }
}
@media (max-width: 1240px) {
  .local-pill {
    display: none;
  }
  .topbar-btn span {
    display: none;
  }
  .topbar-btn {
    width: 36px;
    padding: 0;
  }
  .canvas-inner {
    padding: 20px 16px 74px;
  }
}

/* ---- 平板 / 手机：应用式布局 ---- */
@media (max-width: 1120px) {
  body {
    overflow: hidden;
  }
  .app {
    height: 100vh;
    height: 100dvh;
    min-height: 0;
    overflow: hidden;
  }
  .topbar {
    position: relative;
    height: auto;
    min-height: calc(56px + env(safe-area-inset-top));
    padding: env(safe-area-inset-top) 12px 0;
    flex-wrap: nowrap;
    gap: 8px;
    align-items: center;
  }
  .brand {
    flex: 1;
    min-width: 0;
    gap: 8px;
  }
  .brand-mark svg {
    width: 34px;
    height: 34px;
  }
  .brand-name {
    font-size: 23px;
  }
  .brand-sub,
  .brand-en {
    display: none;
  }
  .topnav,
  .local-pill,
  .topbar-btn {
    display: none !important;
  }
  .topbar-more {
    display: inline-flex;
    align-items: center;
    justify-content: center;
  }
  .topbar-actions {
    margin-left: auto;
    gap: 6px;
  }
  .topbar-export {
    height: 40px;
    margin-left: 0;
    padding: 0 12px;
    border-radius: 11px;
    font-size: 12px;
  }
  .workspace {
    display: block;
    flex: 1;
    height: auto;
    min-height: 0;
    overflow: hidden;
  }
  .stage {
    height: 100%;
    min-height: 0;
    border-bottom: none;
  }
  .left-panel,
  .right-panel {
    display: none !important;
  }
  .stage-topbar {
    height: 48px;
    gap: 6px;
    padding: 0 10px;
  }
  .stage-modes button {
    height: 32px;
    padding: 0 9px;
  }
  .stage-top-actions {
    gap: 5px;
  }
  .zoom-group {
    height: 34px;
  }
  .zoom-group button {
    padding: 0 9px;
  }
  .stage-top-actions .chip-btn {
    height: 34px;
    padding: 0 9px;
  }
  .canvas-inner {
    padding: 12px 10px 98px;
  }
  .canvas-tools {
    bottom: 8px;
    max-width: calc(100% - 16px);
    padding: 4px 6px;
    gap: 2px;
  }
  .tool-btn {
    height: 36px;
    padding: 0 8px;
  }
  .icon-only {
    width: 36px;
    height: 36px;
  }
  .brush-chip {
    height: 36px;
  }
  .stage-status {
    height: 36px;
    padding: 0 10px;
    font-size: 9.5px;
  }
  .focus-bar {
    top: 8px;
    right: 8px;
  }
  .stage-notice {
    top: 8px;
    left: 8px;
    max-width: 56%;
  }
  .mobile-dock {
    display: flex;
  }

  /* 底部面板中的设置表单：去掉卡片外框与重复标题，放大触控目标 */
  .ms-body .side-card {
    margin: 0;
    border: none;
    border-radius: 0;
    background: transparent;
    box-shadow: none;
    overflow: visible;
  }
  .ms-body .side-card-head {
    display: none;
  }
  .ms-body .side-card-body {
    padding: 0;
    animation: none;
  }
  .ms-body .right-panel {
    display: block !important;
    width: auto;
    overflow: visible;
    padding: 0;
    border: none;
    background: transparent;
  }
  .ms-body .right-panel .card {
    margin-bottom: 10px;
  }
  .ms-body .bom-list {
    max-height: none;
    overflow: visible;
  }
  .ms-body .bom-row {
    min-height: 42px;
  }
  .ms-body .right-foot {
    padding: 10px 0 0;
  }
  .ms-body .field {
    margin-bottom: 15px;
  }
  .ms-body select,
  .ms-body input[type='text'],
  .ms-body input[type='number'] {
    height: 42px;
    font-size: 13px;
  }
  .ms-body .segmented button {
    height: 36px;
  }
  .ms-body .chip-btn {
    height: 36px;
    padding: 0 11px;
  }
  .ms-body .icon-btn {
    width: 42px;
    height: 42px;
  }
  .ms-body .number-step {
    height: 42px;
  }
  .ms-body .number-step button {
    width: 38px;
  }
  .ms-body .btn-sm {
    height: 36px;
  }
  .ms-body .sample-strip {
    gap: 8px;
  }
  .ms-body .sample-thumb {
    height: 62px;
  }
  .ms-body .slider-row {
    margin: 10px 0;
  }
}

/* ---- 手机竖屏：进一步压缩顶栏与工具条 ---- */
@media (max-width: 760px) {
  .topbar {
    gap: 6px;
    padding-left: 10px;
    padding-right: 10px;
  }
  .brand-mark svg {
    width: 32px;
    height: 32px;
  }
  .brand-name {
    font-size: 21px;
  }
  .topbar-export {
    padding: 0 10px;
  }
  .stage-topbar {
    gap: 4px;
    padding: 0 8px;
  }
  .stage-modes button {
    padding: 0 7px;
    font-size: 10.5px;
  }
  .stage-top-actions {
    gap: 4px;
  }
  .stage-top-actions .chip-btn {
    padding: 0 7px;
    font-size: 10px;
  }
  .zoom-group .zoom-value {
    min-width: 44px;
    font-size: 9px;
  }
  .stage-status {
    padding: 0 9px;
  }
  .stage-status .status-right > span:nth-last-child(1) {
    display: none;
  }
  .tool-btn {
    padding: 0 6px;
    font-size: 10px;
  }
  .tool-btn span {
    display: none;
  }
  .icon-only {
    width: 32px;
    height: 32px;
  }
  .brush-chip {
    padding: 0 8px 0 4px;
  }
  .focus-bar {
    font-size: 10px;
    padding: 3px 5px 3px 8px;
  }
  .focus-name,
  .focus-index {
    display: none;
  }
  .stage-notice {
    max-width: 58%;
    font-size: 9px;
  }
  .mobile-dock {
    height: calc(56px + env(safe-area-inset-bottom));
    padding-left: 4px;
    padding-right: 4px;
  }
  .ms-overlay {
    padding: 0;
  }
  .ms-sheet {
    width: 100%;
    max-height: 92dvh;
    border-radius: 22px 22px 0 0;
  }
  .ms-head,
  .tm-head {
    padding: 4px 14px 8px;
  }
  .ms-head h2,
  .tm-head h2 {
    font-size: 20px;
  }
  .ms-body {
    padding: 6px 12px 12px;
  }
  .ms-foot {
    padding: 8px 12px calc(8px + env(safe-area-inset-bottom));
  }
  .tm-sheet {
    width: 100%;
    border-radius: 22px 22px 0 0;
  }
  .modal-overlay {
    padding: 10px;
    align-items: flex-end;
  }
  .modal {
    max-height: 92vh;
    border-radius: 18px;
  }
  .info-modal {
    height: 92vh;
  }
  .info-body {
    padding: 16px 14px 22px;
  }
  .info-head {
    padding: 8px 10px;
  }
  .info-tab {
    height: 30px;
    padding: 0 8px;
    font-size: 10px;
  }
  .modal-head {
    padding: 14px 14px 8px;
  }
  .modal-head h2 {
    font-size: 19px;
  }
  .cp-toolbar {
    padding: 0 14px 8px;
  }
  .cp-body {
    padding: 0 14px 6px;
  }
  .cp-grid {
    grid-template-columns: repeat(auto-fill, minmax(86px, 1fr));
  }
  .modal-foot,
  .cp-foot {
    padding: 9px 14px;
  }
  .research-grid,
  .research-two-col {
    grid-template-columns: 1fr;
  }
  .feature-table {
    font-size: 10px;
  }
  .feature-table th,
  .feature-table td {
    padding: 6px 7px;
  }
  .feature-table tr td:first-child {
    white-space: normal;
  }
  .info-hero h2 {
    font-size: 21px;
  }
  .board-summary {
    grid-template-columns: 1fr 1fr;
  }
  .board-summary > div:last-child {
    grid-column: 1 / -1;
  }
}

/* ---- 手机横屏：改为整页可滚动，给图纸足够高度，避免被压成一条 ---- */
@media (max-width: 1120px) and (max-height: 520px) {
  body {
    overflow: auto;
  }
  .app {
    height: auto;
    min-height: 100dvh;
    overflow: visible;
  }
  .topbar {
    position: sticky;
    top: 0;
    z-index: 40;
  }
  .workspace {
    overflow: visible;
  }
  .stage {
    height: 470px;
    min-height: 470px;
  }
  .mobile-dock {
    position: sticky;
    bottom: 0;
    z-index: 35;
  }
}

'''
s=s[:start]+new+s[end:]
p.write_text(s,encoding='utf-8')
print('replaced responsive block; lines:', len(s.splitlines()))
