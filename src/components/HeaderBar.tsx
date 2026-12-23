import { Aperture, Moon, Sun, WifiHigh, WifiSlash } from '@phosphor-icons/react';
import { useEffect, useState } from 'react';
import type { ThemeMode } from '../types/calibration';

interface HeaderBarProps {
  theme: ThemeMode;
  onToggleTheme: () => void;
  bodyName: string;
}

export function HeaderBar({ theme, onToggleTheme, bodyName }: HeaderBarProps) {
  const [online, setOnline] = useState(() =>
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );

  useEffect(() => {
    const handleOnline = () => setOnline(true);
    const handleOffline = () => setOnline(false);
    window.addEventListener('online', handleOnline);
    window.addEventListener('offline', handleOffline);
    return () => {
      window.removeEventListener('online', handleOnline);
      window.removeEventListener('offline', handleOffline);
    };
  }, []);

  return (
    <header
      className="safe-top sticky top-0 z-30 border-b px-3 pb-2.5 backdrop-blur-sm"
      style={{
        backgroundColor: 'color-mix(in srgb, var(--ss-bg) 92%, transparent)',
        borderColor: 'var(--ss-border)',
      }}
    >
      <div className="mx-auto flex max-w-xl items-center justify-between gap-2">
        <div className="flex min-w-0 items-center gap-2">
          <div
            className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg border"
            style={{
              backgroundColor: 'var(--ss-surface)',
              borderColor: 'var(--ss-border)',
              color: 'var(--ss-accent)',
            }}
          >
            <Aperture size={22} weight="bold" aria-hidden="true" />
          </div>
          <div className="min-w-0">
            <h1 className="truncate text-[16px] font-bold leading-tight tracking-tight">
              ShotSpec
            </h1>
            <p
              className="truncate text-[11px] font-medium"
              style={{ color: 'var(--ss-text-muted)' }}
            >
              {bodyName} · 全片幅
            </p>
          </div>
        </div>

        <div className="flex shrink-0 items-center gap-2">
          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
            style={{
              backgroundColor: online ? 'var(--ss-ok-soft)' : 'var(--ss-warn-soft)',
              borderColor: online ? 'var(--ss-ok)' : 'var(--ss-warn)',
              color: online ? 'var(--ss-ok)' : 'var(--ss-warn)',
            }}
            role="status"
            aria-label={online ? '目前連線中，已可離線使用' : '目前離線模式'}
          >
            {online ? (
              <WifiHigh size={13} weight="bold" aria-hidden="true" />
            ) : (
              <WifiSlash size={13} weight="bold" aria-hidden="true" />
            )}
            {online ? '已就緒' : '離線中'}
          </span>

          <button
            type="button"
            onClick={onToggleTheme}
            className="hud-btn inline-flex items-center gap-1.5 px-3 text-[12px] font-semibold whitespace-nowrap"
            style={{ minHeight: '40px' }}
            aria-label={
              theme === 'dark' ? '切換至戶外強光高對比模式' : '切換至夜間微距 OLED 模式'
            }
          >
            {theme === 'dark' ? (
              <>
                <Sun size={16} weight="bold" aria-hidden="true" />
                強光
              </>
            ) : (
              <>
                <Moon size={16} weight="bold" aria-hidden="true" />
                夜間
              </>
            )}
          </button>
        </div>
      </div>
    </header>
  );
}
