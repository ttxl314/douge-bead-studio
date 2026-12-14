// SPDX-License-Identifier: MIT
/**
 * ExportModal 浏览器实测页（人工 / Playwright 验证用，不参与 vitest / 生产构建）。
 * 通过 Vite dev server 打开：/tests/export-verify/modal.html
 *
 * 支持 URL 参数：?scenario=fit29|multi2|free40|104&tab=pdf|png|vector|hardware
 * 页面提供按钮用于验证 open 由 false → true 时 initialTab 同步。
 */
import { useMemo, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { ExportModal, type ExportModalTab } from '../../src/components/ExportModal';
import type { ExportContext } from '../../src/types';
import '../../src/styles/tokens.css';
import '../../src/components/export-modal.css';
import sunsetUrl from '../../src/assets/samples/sunset.jpg';
import {
  ctx104,
  ctxFit29,
  ctxFree40,
  ctxMulti2,
} from '../export-fixtures';

type Scenario = 'fit29' | 'multi2' | 'free40' | '104';

function buildCtx(scenario: Scenario): ExportContext {
  const source = { sourceDataUrl: sunsetUrl, sourceName: 'sunset.jpg' };
  switch (scenario) {
    case 'multi2':
      return ctxMulti2({ title: '四板拼接 · 2×2', ...source });
    case 'free40':
      return ctxFree40({ title: '自由 40×40 溢出 29 板', ...source });
    case '104':
      return ctx104({ title: '2.6mm 104 板 · 1:1 回退分页', ...source });
    case 'fit29':
    default:
      return ctxFit29({
        title: '落日山丘 · 2026 新年拼豆贺图',
        owned: { A1: 18, C5: 30, F5: 6, B5: 20, A4: 8, E4: 2 },
        ...source,
      });
  }
}

const SCENARIOS: Array<{ id: Scenario; label: string }> = [
  { id: 'fit29', label: '29 板 · 落日山丘（25×19）' },
  { id: 'multi2', label: '2×2 多板（58×58）' },
  { id: 'free40', label: 'free 40×40 溢出' },
  { id: '104', label: '2.6mm 104 板' },
];

const TABS: Array<{ id: ExportModalTab; label: string }> = [
  { id: 'pdf', label: '打印 PDF' },
  { id: 'png', label: '高清 PNG' },
  { id: 'vector', label: '矢量与数据' },
  { id: 'hardware', label: '硬件与设备' },
];

function Harness() {
  const params = new URLSearchParams(window.location.search);
  const initialScenario = (params.get('scenario') as Scenario) || 'fit29';
  const initialTabParam = params.get('tab') as ExportModalTab | null;
  const [scenario, setScenario] = useState<Scenario>(
    SCENARIOS.some((s) => s.id === initialScenario) ? initialScenario : 'fit29',
  );
  const [open, setOpen] = useState(false);
  const [initialTab, setInitialTab] = useState<ExportModalTab>(initialTabParam || 'pdf');
  const [toasts, setToasts] = useState<Array<{ id: number; msg: string; tone: 'ok' | 'error' }>>([]);
  const ctx = useMemo(() => buildCtx(scenario), [scenario]);

  const openWith = (tab: ExportModalTab) => {
    setInitialTab(tab);
    setOpen(true);
  };

  const onNotify = (msg: string, tone: 'ok' | 'error' = 'ok') => {
    setToasts((list) => [{ id: Date.now() + Math.random(), msg, tone }, ...list].slice(0, 4));
    window.setTimeout(() => {
      setToasts((list) => list.slice(1));
    }, 6000);
  };

  return (
    <div
      style={{
        minHeight: '100vh',
        padding: '32px',
        background:
          'radial-gradient(80% 60% at 80% 0%, #fbe8e1 0%, transparent 55%), linear-gradient(180deg,#f6f1e7,#eee7da)',
        fontFamily:
          "'Noto Sans SC','PingFang SC','Microsoft YaHei','Segoe UI',sans-serif",
        color: '#231f1a',
      }}
    >
      <div style={{ maxWidth: 980, margin: '0 auto' }}>
        <p style={{ fontSize: 11, letterSpacing: '0.12em', color: '#857b6d', fontWeight: 700 }}>
          DOUGE · EXPORT MODAL HARNESS
        </p>
        <h1
          style={{
            fontFamily: "'Noto Serif SC','Songti SC','SimSun',serif",
            fontSize: 32,
            margin: '8px 0 6px',
          }}
        >
          导出弹窗实测
        </h1>
        <p style={{ color: '#857b6d', fontSize: 13, lineHeight: 1.7 }}>
          通过 Vite dev server 加载真实 ExportModal（与 App 同一组件）；点击按钮验证 open 从 false → true
          时 initialTab 同步。也可用 URL 参数 ?scenario=multi2&amp;tab=hardware 直达。
        </p>
        <div style={{ display: 'flex', gap: 12, flexWrap: 'wrap', margin: '22px 0 18px', alignItems: 'center' }}>
          <label style={{ fontSize: 12, fontWeight: 700, color: '#4d453b' }}>
            场景
            <select
              id="em-scenario"
              value={scenario}
              onChange={(e) => setScenario(e.target.value as Scenario)}
              style={{
                marginLeft: 8,
                height: 36,
                padding: '0 10px',
                borderRadius: 10,
                border: '1px solid #cec2ae',
                background: '#fff',
                font: 'inherit',
                fontWeight: 600,
              }}
            >
              {SCENARIOS.map((s) => (
                <option key={s.id} value={s.id}>
                  {s.label}
                </option>
              ))}
            </select>
          </label>
          {TABS.map((t) => (
            <button
              key={t.id}
              id={`em-open-${t.id}`}
              type="button"
              onClick={() => openWith(t.id)}
              style={{
                height: 40,
                padding: '0 16px',
                borderRadius: 12,
                border: '1px solid #e3dac9',
                background: t.id === 'pdf' ? '#e45a3b' : '#fff',
                color: t.id === 'pdf' ? '#fff' : '#231f1a',
                fontWeight: 700,
                fontSize: 13,
                cursor: 'pointer',
                boxShadow: '0 10px 22px -16px rgba(35,31,26,.5)',
              }}
            >
              {t.id === 'pdf' ? '打开导出弹窗（默认 PDF）' : `直达：${t.label}`}
            </button>
          ))}
        </div>
        <div
          style={{
            background: 'rgba(255,253,248,.8)',
            border: '1px solid #e3dac9',
            borderRadius: 18,
            padding: '16px 18px',
            fontSize: 12,
            color: '#4d453b',
            lineHeight: 1.8,
          }}
        >
          <strong>当前场景：</strong>
          {ctx.title} · {ctx.pattern.width}×{ctx.pattern.height} 格 · {ctx.palette.shortName} ·{' '}
          {ctx.placement.board.shortName} ×{ctx.placement.boardCount} 块
          <br />
          <strong>用于验证：</strong>initialTab 同步、PDF 页数预估与进度、PNG 尺寸预估、SVG 预览、BLE
          设备映射 / 许可 amber 提示 / 超设备禁用、真实下载文件名与内容。
        </div>
        <div style={{ marginTop: 18, fontSize: 11.5, color: '#857b6d' }}>
          提示：弹窗打开后可按 Esc、点击遮罩或右上角关闭；关闭后再次点击不同入口可验证 initialTab 切换。
        </div>
      </div>

      <ExportModal
        open={open}
        onClose={() => setOpen(false)}
        ctx={ctx}
        onNotify={onNotify}
        initialTab={initialTab}
      />

      <div
        aria-live="polite"
        style={{
          position: 'fixed',
          right: 18,
          top: 18,
          display: 'flex',
          flexDirection: 'column',
          gap: 8,
          zIndex: 200,
        }}
      >
        {toasts.map((t) => (
          <div
            key={t.id}
            style={{
              padding: '9px 14px',
              borderRadius: 12,
              background: t.tone === 'error' ? '#b93a2b' : '#235e50',
              color: '#fff',
              fontSize: 12,
              fontWeight: 600,
              boxShadow: '0 14px 30px -18px rgba(0,0,0,.6)',
              maxWidth: 360,
            }}
          >
            {t.msg}
          </div>
        ))}
      </div>
    </div>
  );
}

const el = document.getElementById('modal-harness');
if (el) createRoot(el).render(<Harness />);
