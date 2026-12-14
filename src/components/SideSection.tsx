// SPDX-License-Identifier: MIT
import { useState, type ReactNode } from 'react';
import { ChevronDown } from 'lucide-react';

interface SideSectionProps {
  step: string;
  title: string;
  subtitle?: string;
  icon?: ReactNode;
  defaultOpen?: boolean;
  badge?: ReactNode;
  children: ReactNode;
}

export function SideSection({
  step,
  title,
  subtitle,
  icon,
  defaultOpen = true,
  badge,
  children,
}: SideSectionProps) {
  const [open, setOpen] = useState(defaultOpen);
  return (
    <section className={`side-card ${open ? 'is-open' : 'is-closed'}`}>
      <button
        type="button"
        className="side-card-head"
        onClick={() => setOpen((v) => !v)}
        aria-expanded={open}
      >
        <span className="step-badge">{step}</span>
        <span className="side-card-title">
          <span className="side-title-row">
            {icon}
            <span>{title}</span>
            {badge}
          </span>
          {subtitle && <span className="side-card-sub">{subtitle}</span>}
        </span>
        <ChevronDown size={17} className="side-chevron" aria-hidden="true" />
      </button>
      {open && <div className="side-card-body">{children}</div>}
    </section>
  );
}
