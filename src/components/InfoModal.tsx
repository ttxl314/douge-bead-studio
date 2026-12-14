// SPDX-License-Identifier: MIT
import { useEffect } from 'react';
import {
  AlertTriangle,
  BookOpen,
  CircleHelp,
  Cpu,
  Database,
  ExternalLink,
  Lightbulb,
  ShieldCheck,
  Smartphone,
  X,
} from 'lucide-react';
import { ATTRIBUTIONS, DATA_SOURCES_TEXT } from '../data/attribution';
import { SAMPLE_CREDITS } from '../data/samples';

export type InfoTab = 'research' | 'sources' | 'help';

interface InfoModalProps {
  open: boolean;
  tab: InfoTab;
  onTabChange: (tab: InfoTab) => void;
  onClose: () => void;
}

const TABS: Array<{ id: InfoTab; label: string; icon: typeof BookOpen }> = [
  { id: 'research', label: '调研笔记', icon: BookOpen },
  { id: 'sources', label: '数据来源与许可', icon: Database },
  { id: 'help', label: '使用指南与快捷键', icon: CircleHelp },
];

const SOURCE_LINKS: Array<{ label: string; url: string; note: string }> = [
  {
    label: 'HansBug/pindou-color-data',
    url: 'https://github.com/HansBug/pindou-color-data',
    note: '国内色卡数据（MARD 221/291、COCO、漫漫、盼盼、咪小窝、Artkal C/M/418）；MIT。',
  },
  {
    label: 'makebead/craft-color-codes',
    url: 'https://github.com/makebead/craft-color-codes',
    note: 'Perler 103、Hama 92、Artkal S 199 与 MARD 英文名；数据 CC BY 4.0，部分色值来自 maxcleme/beadcolors（MIT）。',
  },
  {
    label: 'makebead.com — 拼豆板规格与兼容性',
    url: 'https://makebead.com/zh-Hans/perler-bead-pegboard/',
    note: '板型、钉数、成品尺寸与品牌兼容性参考。',
  },
  {
    label: 'mypindou — 底板怎么选',
    url: 'https://mypindou.com/zh-tw/guides/baseboard/',
    note: '2.6mm 50/52/57/78/104 钉规格与 MARD 小豆板参考。',
  },
  {
    label: 'pindouai — 尺寸与模板换算指南',
    url: 'https://pindouai.app/blog/pegboard-size-and-bead-count-guide',
    note: '5mm / 2.6mm 网格与成品厘米换算、备豆余量参考。',
  },
  {
    label: 'tumao7/pindouban — 智能拼豆板协议文档',
    url: 'https://github.com/tumao7/pindouban',
    note: 'BLE 开放协议 V1.3.0（0x01/0x02/0x03、0xA1、0xA2 等）；注意许可是个人免费、商用需授权，非开源许可。',
  },
  {
    label: 'pomodiary/bitbead.app — 跨品牌色差数据',
    url: 'https://github.com/pomodiary/bitbead.app/tree/main/data',
    note: 'CIEDE2000 跨品牌对照方法；其 COCO 数据与 HansBug 的 COCO 不同，本项目不采用其 COCO 编号。',
  },
  {
    label: 'X-Pixel 自动化拼豆系统',
    url: 'https://www.xjtlu.edu.cn/zh/study/departments/entrepreneurship-and-enterprise-hub/innovation-factory/student-project/innovation-factory-projects/x-pixel',
    note: '图像处理→颜色匹配→坐标生成→三轴机械臂自动排豆的软硬件协同案例。',
  },
  {
    label: 'Zippland/perler-beads',
    url: 'https://github.com/Zippland/perler-beads',
    note: '开源拼豆图纸生成器（AGPL-3.0）；主导色采样、区域颜色合并、背景洪水填充等思路参考。',
  },
  {
    label: '蓝色弹珠原图（NASA / Apollo 17）',
    url: 'https://commons.wikimedia.org/wiki/File:The_Earth_seen_from_Apollo_17.jpg',
    note: '公有领域（NASA）；仅作示例图。',
  },
];

const FEATURE_ROWS: Array<[string, string, string]> = [
  ['多格式导入与构图', '相册/拖拽、裁剪旋转、背景去除、亮度/对比度/饱和度', '拖拽/粘贴导入；旋转翻转、完整/裁切/拉伸构图；边缘洪水抠图 + 画面微调'],
  ['真实色号库', 'MARD/COCO/漫漫/盼盼/咪小窝/Artkal/Perler/Hama 等，部分 App 支持 20+ 色板', '12 套带来源色卡 + 自定义 CSV/JSON，共约 2900 色；可勾选「我有的色号」'],
  ['感知配色', 'CIEDE2000 / 主导色采样 / 减色', 'CIEDE2000 + Lab 加权 k-means 限色；平滑平均/主导色/最近邻三种采样'],
  ['渐变处理', 'Floyd–Steinberg、Atkinson、Bayer 等抖动', 'Floyd–Steinberg 误差扩散 + Bayer 4×4 有序抖动，强度可调'],
  ['可拼性优化', '合并相近色、清理孤立豆、限制用色数', '用色上限（8–64/不限）、合并极少量色、清理孤立单颗（后两者默认关闭）'],
  ['逐格编辑', '画笔/橡皮/填充/取色/撤销重做/批量替换', '画笔、橡皮、填充（连通区域）、吸管、右键取色、撤销/重做（40 步）；点击色号聚焦；每行可全图替换色号'],
  ['备料清单', '按色号统计颗数/占比，部分支持已有/还差与豆仓', 'BOM 按用量或色号排序；备料模式填写已有颗数，自动算缺口并写入导出'],
  ['打印图纸', '带坐标/色号的 PNG，按真实物理尺寸或分板 PDF', '300 DPI PDF：封面、BOM、1:1 校准尺、按板分页、放大读码版、分色施工图'],
  ['硬件/机器对接', 'LED 引导板、拍照识图、自动拼豆机；部分支持蓝牙上屏', '纯色硬件底图+定位标记、坐标 CSV/JSON、按色分组 SVG、ZIP 硬件包、BLE 数据帧（未实机验证）'],
  ['工程与隐私', '本地优先/离线；部分支持工程保存与云端同步', '单文件离线运行；.douge.json 工程保存/打开；无账号、不上传'],
  ['手机 / 平板适配', '多为移动 App 或响应式网页；触屏绘制与面板操作', '≤1120px 应用式布局：底部导航 + 底部设置面板；触屏绘制、浏览平移、缩放；桌面三栏不变'],
];

export function InfoModal({ open, tab, onTabChange, onClose }: InfoModalProps) {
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

  if (!open) return null;

  return (
    <div
      className="modal-overlay"
      role="presentation"
      onMouseDown={(e) => {
        if (e.target === e.currentTarget) onClose();
      }}
    >
      <div
        className="modal info-modal"
        role="dialog"
        aria-modal="true"
        aria-labelledby="info-title"
        onMouseDown={(e) => e.stopPropagation()}
      >
        <div className="info-head">
          <div className="info-tabs" role="tablist" aria-label="信息">
            {TABS.map((t) => {
              const Icon = t.icon;
              return (
                <button
                  key={t.id}
                  type="button"
                  role="tab"
                  aria-selected={tab === t.id}
                  className={`info-tab ${tab === t.id ? 'on' : ''}`}
                  onClick={() => onTabChange(t.id)}
                >
                  <Icon size={15} /> {t.label}
                </button>
              );
            })}
          </div>
          <button type="button" className="modal-close" onClick={onClose} aria-label="关闭">
            <X size={18} />
          </button>
        </div>

        <div className="info-body">
          {tab === 'research' && (
            <div className="info-content research-content">
              <div className="info-hero">
                <span className="eyebrow">调研 · 2026.12</span>
                <h2 id="info-title">先看成熟产品怎么做，再决定豆格怎么做</h2>
                <p>
                  我们调研了 10+ 款拼豆图纸工具/App、4 类拼豆板规格、12 套真实色卡与 3 类硬件形态。
                  完整版见随交付包附带的《调研报告.md》；这里保留最影响产品设计的结论。
                </p>
              </div>

              <div className="research-grid">
                <div className="research-card">
                  <span className="rc-num">01</span>
                  <h3>成熟软件的共同链路</h3>
                  <p>
                    图片 → 抠图/构图 → 真实色号映射 → 限色与抖动 → 逐格编辑 → 备料清单 →
                    可打印图纸 → 分色/进度指导。爱拼豆、像素工坊、小鸡拼豆、爱拼豆会赢、Beadify
                    与拼豆家都把「色号 + 用量 + 打印」作为核心，而不是只做一个滤镜。
                  </p>
                </div>
                <div className="research-card">
                  <span className="rc-num">02</span>
                  <h3>板型不是只有 29×29</h3>
                  <p>
                    5mm 常见 14×14、29×29 与 Perler 49×69 超大板；2.6mm 常见 28×28、50×50、52×52、
                    57×57、78×78、104×104。同豆径不同品牌的钉距也可能不通（例如 50/52/57），
                    所以豆格让板型、钉距、豆径都可以改，并按板对齐输出。
                  </p>
                </div>
                <div className="research-card">
                  <span className="rc-num">03</span>
                  <h3>色号数据是近似值</h3>
                  <p>
                    RGB 来自色卡图/实物采样，不是分光测色；屏幕、批次、材质都会影响观感。
                    MARD 221 有至少两套公开 HEX（77 色不同），COCO 更不是 MARD 291 的“换号版”。
                    因此豆格把色卡来源、许可与版本固定在界面上，不确定处明确说明。
                  </p>
                </div>
                <div className="research-card">
                  <span className="rc-num">04</span>
                  <h3>硬件要的是“干净的数据”</h3>
                  <p>
                    智能拼豆板/LED 矩阵、拍照识图、自动拼豆机与 X-Pixel 这类项目，需要的是无抗锯齿的
                    纯色格、固定格距、板内偏移、静区与定位标记、坐标数据与按色分组。标注文字反而会干扰识别，
                    所以豆格把「打印图纸」与「硬件底图/数据包」分成两套输出。
                  </p>
                </div>
              </div>

              <h3 className="info-h3">成熟功能 → 豆格的做法</h3>
              <div className="feature-table-wrap">
                <table className="feature-table">
                  <thead>
                    <tr>
                      <th>能力</th>
                      <th>成熟产品常见做法</th>
                      <th>豆格这一版</th>
                    </tr>
                  </thead>
                  <tbody>
                    {FEATURE_ROWS.map(([a, b, c]) => (
                      <tr key={a}>
                        <td>{a}</td>
                        <td>{b}</td>
                        <td>{c}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>

              <div className="research-two-col">
                <div className="research-note">
                  <h3>
                    <Lightbulb size={16} /> 这一版刻意没做
                  </h3>
                  <ul>
                    <li>AI 生图 / 文本生成图纸：需要外部模型与 API Key，无法保证纯离线与隐私。</li>
                    <li>拍照识别已有图纸：九宫格对齐 + 颜色识别是另一个独立产品链路，本版先做好正向转换。</li>
                    <li>Web Bluetooth 直连硬件 / 云端豆仓：缺少实机与账号体系，先用标准导出解决通用性。</li>
                    <li>跨品牌自动换码：数据版本差异大，自动平移色号会误导采购；已提供色卡来源与选色，后续可做带版本声明的对照工具。</li>
                  </ul>
                </div>
                <div className="research-note warn-note">
                  <h3>
                    <AlertTriangle size={16} /> 硬件与协议提醒
                  </h3>
                  <ul>
                    <li>BLE 数据帧依据 tumao7/pindouban 的公开协议文档 V1.3.0 实现，未在真实硬件上验证；不同固件可能要求额外握手/鉴权。</li>
                    <li>该协议文档的许可是「个人免费 + 商用需授权」，不是开源许可；商用/收费集成前请阅读原仓库许可，或改用 Apache-2.0 的 pixdot-protocol 等方案。</li>
                    <li>1:1 打印务必在打印对话框选择「实际大小 / 100%」并关闭「适合页面」，用纸上的 50mm 校准尺复核。</li>
                    <li>2.6mm 图案在 1:1 时格内文字约 1mm；建议另印放大 200% 读码版，或使用高清 PNG 对照。</li>
                  </ul>
                </div>
              </div>

              <div className="source-mini">
                <strong>主要调研来源</strong>
                <div className="source-mini-links">
                  {SOURCE_LINKS.slice(0, 8).map((s) => (
                    <a key={s.url} href={s.url} target="_blank" rel="noreferrer noopener">
                      {s.label} <ExternalLink size={11} />
                    </a>
                  ))}
                </div>
                <p>完整来源、功能矩阵与风险分析见《调研报告.md》与「数据来源与许可」页。</p>
              </div>
            </div>
          )}

          {tab === 'sources' && (
            <div className="info-content">
              <div className="info-hero">
                <span className="eyebrow">开放数据 · 请保留署名</span>
                <h2 id="info-title">数据来源与许可</h2>
                <p>
                  豆格的色卡、板型与示例图来自公开资料与原创绘制。色值只是屏幕参考，不替代实物色卡；
                  采购与商业使用前请核对品牌官方信息与素材授权。
                </p>
              </div>

              <div className="attribution-list">
                {ATTRIBUTIONS.map((a) => (
                  <div className="attribution-card" key={`${a.name}-${a.url}`}>
                    <div className="attr-head">
                      <strong>{a.name}</strong>
                      <span className="attr-license">{a.license}</span>
                    </div>
                    {a.note && <p>{a.note}</p>}
                    {a.url && (
                      <a href={a.url} target="_blank" rel="noreferrer noopener">
                        {a.url} <ExternalLink size={11} />
                      </a>
                    )}
                  </div>
                ))}
              </div>

              <div className="info-callout">
                <ShieldCheck size={16} />
                <div>
                  <strong>数据署名文本</strong>
                  <p className="pre-line">
                    {Array.isArray(DATA_SOURCES_TEXT)
                      ? DATA_SOURCES_TEXT.join('\n')
                      : String(DATA_SOURCES_TEXT)}
                  </p>
                </div>
              </div>

              <h3 className="info-h3">看板与硬件参考</h3>
              <div className="source-list">
                {SOURCE_LINKS.map((s) => (
                  <div className="source-row" key={s.url}>
                    <a href={s.url} target="_blank" rel="noreferrer noopener">
                      {s.label} <ExternalLink size={11} />
                    </a>
                    <span>{s.note}</span>
                  </div>
                ))}
              </div>

              <h3 className="info-h3">示例图许可</h3>
              <ul className="plain-list">
                {SAMPLE_CREDITS.map((c) => (
                  <li key={c}>{c}</li>
                ))}
              </ul>

              <div className="info-callout">
                <BookOpen size={16} />
                <div>
                  <strong>豆格的开源许可（2026-12）</strong>
                  <p>
                    原创代码、测试、脚本与文档：MIT License（Copyright © 2026 ttxl314，见仓库 LICENSE）。
                    第三方内容保留各自许可、不重新许可：色卡数据来自 HansBug（MIT）、MakeBead craft-color-codes（CC BY 4.0，需署名并注明修改）、maxcleme/beadcolors（MIT）；
                    字体 Noto Serif SC 子集（SIL OFL 1.1）；示例图为原创 CC0 与 NASA 公有领域；npm 依赖（React、jsPDF、JSZip、lucide-react、Vite 等）见 licenses/npm/。
                  </p>
                  <p>
                    <strong>例外：</strong>BLE 模块（src/lib/export/ble.ts、tests/export-ble.test.ts 及 BLE .bin/manifest 输出）沿用 pindouban 的“个人免费 + 商用授权”许可，<strong>不适用 MIT</strong>；商用 BLE 需取得授权，本版未实机验证。
                    逐文件标注见仓库 LICENSING.md，第三方摘要见 THIRD_PARTY_NOTICES.md，许可全文见 licenses/。dist/ 与交付/ 为混合许可构建产物，再分发时请随附上述文件。
                  </p>
                </div>
              </div>

              <div className="info-callout amber">
                <Cpu size={16} />
                <div>
                  <strong>关于 BLE 协议与商标</strong>
                  <p>
                    BLE 帧格式参考 tumao7/pindouban 的公开文档（V1.3.0），仅作为通用导出能力提供，未经实机验证。
                    该文档许可为个人免费、商用需授权，并非开源许可；如用于商业产品，请先取得授权或替换为合适的协议实现。
                    本项目与 Perler、Hama、Artkal、MARD、COCO、漫漫、盼盼、咪小窝等品牌无隶属或官方合作关系，品牌名称与色号归各自权利人所有。
                  </p>
                </div>
              </div>
            </div>
          )}

          {tab === 'help' && (
            <div className="info-content help-content">
              <div className="info-hero">
                <span className="eyebrow">四步开工</span>
                <h2 id="info-title">从一张图，到一张拼得完的图纸</h2>
                <p>豆格把「转换 → 调整 → 精修 → 导出」放在同一个工作台；所有处理都在本机完成。</p>
              </div>

              <div className="help-steps">
                <div className="help-step">
                  <span>1</span>
                  <div>
                    <strong>导入图片，定好构图</strong>
                    <p>
                      拖入/选择/粘贴图片，或点示例图。选「完整显示 / 铺满裁切 / 拉伸铺满」，
                      需要时用背景去除和画面微调。透明 PNG 的透明区会直接变成空白格。
                    </p>
                  </div>
                </div>
                <div className="help-step">
                  <span>2</span>
                  <div>
                    <strong>选板型，定尺寸</strong>
                    <p>
                      「单板适配」会按比例把图缩进板内（可选留边）；「多板拼接」按 N×M 块板给画布；
                      「自由尺寸」直接填格数，超出单板会自动按整板拼接。右侧会实时显示所需板数与成品厘米数。
                    </p>
                  </div>
                </div>
                <div className="help-step">
                  <span>3</span>
                  <div>
                    <strong>选色卡，控用色</strong>
                    <p>
                      挑你手头的品牌色卡，必要时点「选择我有的色号」只保留已有颜色。
                      用色上限 8–64/不限；照片可试 Floyd 抖动，像素画建议关闭。用色上限越小越好拼、备料越省。
                    </p>
                  </div>
                </div>
                <div className="help-step">
                  <span>4</span>
                  <div>
                    <strong>精修、备料、导出</strong>
                    <p>
                      点右侧色号可聚焦；切到「画笔 / 橡皮 / 填充 / 吸管」逐格修，色号行的替换按钮可全图换色。
                      备料模式填已有颗数自动算缺口。
                      最后打开「导出中心」打印 PDF、保存 PNG/SVG/数据，或生成硬件包。
                    </p>
                  </div>
                </div>
              </div>

              <div className="research-note mobile-help-note">
                <h3>
                  <Smartphone size={16} /> 手机 / 平板怎么用
                </h3>
                <ul>
                  <li>
                    底部导航是「图片 / 板型 / 色号 / 清单 / 导出」；点前四项会从下方弹出设置面板，改完点「完成，返回图纸」。
                    右上角「更多」里是打开/保存工程、调研笔记与使用指南。
                  </li>
                  <li>
                    触屏编辑：切到「浏览」后单指拖动可平移放大后的画布；「画笔 / 橡皮 / 填充 / 吸管」下单指操作。
                    用画布上方的 <kbd>＋</kbd> / <kbd>−</kbd> 缩放；建议竖屏精修。
                  </li>
                  <li>
                    手机横屏时页面可上下滚动，图纸区域会保持足够高度；导出、工程文件与桌面版完全一致，仍全部在本机生成。
                  </li>
                </ul>
              </div>

              <div className="research-two-col">
                <div className="research-note">
                  <h3>
                    <CircleHelp size={16} /> 快捷键与操作
                  </h3>
                  <table className="shortcut-table">
                    <tbody>
                      <tr>
                        <td><kbd>V</kbd></td>
                        <td>浏览模式</td>
                      </tr>
                      <tr>
                        <td><kbd>B</kbd></td>
                        <td>画笔（按住拖动上色）</td>
                      </tr>
                      <tr>
                        <td><kbd>E</kbd></td>
                        <td>橡皮（按住拖动擦除）</td>
                      </tr>
                      <tr>
                        <td><kbd>F</kbd></td>
                        <td>填充（点击连通同色 / 空白区域）</td>
                      </tr>
                      <tr>
                        <td><kbd>I</kbd></td>
                        <td>吸管（点击格子取色）</td>
                      </tr>
                      <tr>
                        <td><kbd>右键</kbd></td>
                        <td>在画布任意位置取色</td>
                      </tr>
                      <tr>
                        <td><kbd>Ctrl</kbd>+<kbd>Z</kbd></td>
                        <td>撤销</td>
                      </tr>
                      <tr>
                        <td><kbd>Ctrl</kbd>+<kbd>Shift</kbd>+<kbd>Z</kbd> / <kbd>Ctrl</kbd>+<kbd>Y</kbd></td>
                        <td>重做</td>
                      </tr>
                      <tr>
                        <td><kbd>Ctrl</kbd>+<kbd>S</kbd></td>
                        <td>保存工程（.douge.json）</td>
                      </tr>
                      <tr>
                        <td><kbd>←</kbd> / <kbd>→</kbd></td>
                        <td>聚焦时切换上一个 / 下一个色号</td>
                      </tr>
                      <tr>
                        <td><kbd>Esc</kbd></td>
                        <td>关闭弹窗 / 退出聚焦（部分弹窗内）</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
                <div className="research-note">
                  <h3>
                    <Lightbulb size={16} /> 打印与硬件小贴士
                  </h3>
                  <ul>
                    <li>打印 PDF 时选「实际大小 / 100%」，关闭「适合页面」，并量一下纸上的 50mm 校准尺。</li>
                    <li>2.6mm 图案 1:1 时格内色号很小：可另印 200% 放大读码版，或看高清 PNG。</li>
                    <li>5mm 29×29 图案用 A4 即可；78×78 的 2.6mm 图案在 A3 可一张 1:1；104×104 在 A4/A3 的 1:1 都放不下，会自动按可打印区域分页，或改用「适应页面」。</li>
                    <li>「硬件识别包」里的纯色底图按整板对齐、无文字无抗锯齿，适合相机/机器视觉与自动排豆；坐标用 JSON/CSV 提供。</li>
                    <li>BLE 数据帧是实验性导出，协议未经实机验证；商用需注意原协议许可。</li>
                    <li>把图纸垫在透明板下照拼时，请用「1:1 实际尺寸」打印并确认格距与你的板一致。</li>
                  </ul>
                </div>
              </div>

              <div className="faq-list">
                <h3 className="info-h3">常见问题</h3>
                <details>
                  <summary>为什么图纸的宽高比和原图不完全一样？</summary>
                  <p>
                    图纸只能按整格计算，宽高会四舍五入到最接近的格数；极端长宽比或很小的图会更明显。
                    可以在「自由尺寸」里锁定图片比例，或换更大的板型增加细节。
                  </p>
                </details>
                <details>
                  <summary>为什么颜色和屏幕/实物有差别？</summary>
                  <p>
                    色卡 HEX 来自色卡图或实物采样，不是分光测色；屏幕、灯光、批次、材质与熨烫都会改变观感。
                    请把色号当作采购与备料依据，颜色只作屏幕参考。
                  </p>
                </details>
                <details>
                  <summary>如何让背景不摆豆？</summary>
                  <p>
                    用透明 PNG，或把「背景去除」设为自动/白/黑/指定颜色，并调整容差。复杂背景建议先在外部工具抠成透明 PNG 再导入。
                  </p>
                </details>
                <details>
                  <summary>单板适配、多板拼接、自由尺寸怎么选？</summary>
                  <p>
                    想刚好放进一块板：用「单板适配」；想做大幅作品并一次规划多块板：用「多板拼接」；想精确指定格数：用「自由尺寸」。
                  </p>
                </details>
                <details>
                  <summary>能用我自己的色卡吗？</summary>
                  <p>
                    可以。在「色号库与配色」底部导入 CSV（色号,名称,HEX）或 JSON；最多 1000 色。导入后可在色卡下拉里选择，并像内置色卡一样限色、统计和导出。
                  </p>
                </details>
                <details>
                  <summary>为什么 HEIC / TIFF 导入失败？</summary>
                  <p>
                    浏览器原生解码不支持 HEIC/TIFF。请先在手机相册或系统里转成 JPG/PNG/WebP，再拖进豆格。
                  </p>
                </details>
                <details>
                  <summary>图片会被上传吗？</summary>
                  <p>
                    不会。豆格是纯本地单文件应用，图片读取、采样、配色、编辑、PDF/PNG 生成都在浏览器里完成，不需要联网。打开外部来源链接时才需要网络。
                  </p>
                </details>
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
