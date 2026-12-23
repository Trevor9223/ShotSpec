import { Bird, Bug, Camera, MagnifyingGlassPlus } from '@phosphor-icons/react';
import type { ComponentType } from 'react';
import type { ShootMode } from '../types/calibration';

interface ModeSwitcherProps {
  mode: ShootMode;
  onChange: (mode: ShootMode) => void;
}

const MODES: Array<{
  id: ShootMode;
  label: string;
  sub: string;
  Icon: ComponentType<{ size?: number; weight?: 'regular' | 'bold' | 'fill'; 'aria-hidden'?: boolean }>;
}> = [
  { id: 'bird', label: '打雀生態', sub: '200-600mm', Icon: Bird },
  { id: 'macro', label: '昆蟲微距', sub: '90mm 1:1', Icon: Bug },
  { id: 'dcr250', label: '超微距', sub: '+ DCR-250', Icon: MagnifyingGlassPlus },
  { id: 'travel', label: '旅行日常', sub: '25-200mm', Icon: Camera },
];

export function ModeSwitcher({ mode, onChange }: ModeSwitcherProps) {
  return (
    <nav aria-label="拍攝題材切換" className="grid grid-cols-4 gap-2">
      {MODES.map(({ id, label, sub, Icon }) => {
        const active = mode === id;
        return (
          <button
            key={id}
            type="button"
            aria-pressed={active}
            onClick={() => onChange(id)}
            className="hud-btn flex flex-col items-center justify-center gap-0.5 px-1 py-2 text-center"
          >
            <Icon
              size={20}
              weight={active ? 'fill' : 'regular'}
              aria-hidden={true}
            />
            <span className="text-[12px] font-bold leading-tight whitespace-nowrap">
              {label}
            </span>
            <span
              className="text-[11px] leading-tight whitespace-nowrap opacity-85"
            >
              {sub}
            </span>
          </button>
        );
      })}
    </nav>
  );
}
