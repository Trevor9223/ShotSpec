import {
  Calculator,
  ClipboardText,
  Faders,
  SlidersHorizontal,
} from '@phosphor-icons/react';
import type { ComponentType } from 'react';
import type { AppTab } from '../types/calibration';

interface BottomNavProps {
  tab: AppTab;
  onChange: (tab: AppTab) => void;
}

const TABS: Array<{
  id: AppTab;
  label: string;
  Icon: ComponentType<{ size?: number; weight?: 'regular' | 'bold' | 'fill'; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'calc', label: '拍攝計算', Icon: Calculator },
  { id: 'recall', label: '機身預設', Icon: Faders },
  { id: 'calibrate', label: '校準微調', Icon: SlidersHorizontal },
  { id: 'guide', label: '標定指南', Icon: ClipboardText },
];

export function BottomNav({ tab, onChange }: BottomNavProps) {
  return (
    <nav
      aria-label="主要導覽"
      className="safe-bottom fixed right-0 bottom-0 left-0 z-30 border-t px-2 pt-1.5 backdrop-blur-sm"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--ss-bg) 94%, transparent)',
        borderColor: 'var(--ss-border)',
      }}
    >
      <div className="mx-auto grid max-w-xl grid-cols-4 gap-1">
        {TABS.map(({ id, label, Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              aria-current={active ? 'page' : undefined}
              onClick={() => onChange(id)}
              className="flex min-h-[50px] flex-col items-center justify-center gap-0.5 rounded-lg px-1 py-1"
              style={{
                color: active ? 'var(--ss-accent)' : 'var(--ss-text-muted)',
                backgroundColor: active ? 'var(--ss-surface)' : 'transparent',
              }}
            >
              <Icon size={21} weight={active ? 'fill' : 'regular'} aria-hidden={true} />
              <span className="text-[11px] font-bold leading-tight whitespace-nowrap">
                {label}
              </span>
            </button>
          );
        })}
      </div>
    </nav>
  );
}
