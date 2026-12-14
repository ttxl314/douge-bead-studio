// SPDX-License-Identifier: MIT
import { Download, Grid2x2, Images, ListChecks, Palette } from 'lucide-react';

export type MobileTab = 'image' | 'board' | 'palette' | 'bom';

const TABS: Array<{ id: MobileTab; label: string; icon: typeof Images }> = [
  { id: 'image', label: '图片', icon: Images },
  { id: 'board', label: '板型', icon: Grid2x2 },
  { id: 'palette', label: '色号', icon: Palette },
  { id: 'bom', label: '清单', icon: ListChecks },
];

interface MobileDockProps {
  active: MobileTab | null;
  onOpen: (tab: MobileTab) => void;
  onExport: () => void;
  canExport: boolean;
}

/** 手机/平板底部导航：四个设置面板 + 导出中心。 */
export function MobileDock({ active, onOpen, onExport, canExport }: MobileDockProps) {
  return (
    <nav className="mobile-dock" aria-label="手机端导航">
      {TABS.map(({ id, label, icon: Icon }) => (
        <button
          key={id}
          type="button"
          className={`dock-item${active === id ? ' on' : ''}`}
          aria-pressed={active === id}
          onClick={() => onOpen(id)}
        >
          <Icon size={20} strokeWidth={2} />
          <span>{label}</span>
        </button>
      ))}
      <button
        type="button"
        className="dock-item dock-export"
        onClick={onExport}
        disabled={!canExport}
        aria-label="打开导出中心"
      >
        <Download size={20} strokeWidth={2} />
        <span>导出</span>
      </button>
    </nav>
  );
}
