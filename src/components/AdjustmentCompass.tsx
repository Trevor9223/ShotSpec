import { Check, Compass, SlidersHorizontal } from '@phosphor-icons/react';
import { useState } from 'react';
import type { RigKey, ShotRecommendation } from '../types/calibration';

interface AdjustmentCompassProps {
  rec: ShotRecommendation;
  onRecordFeedback: (biasEv: number, applyToRig: boolean, rigKey?: RigKey) => void;
}

const BIAS_OPTIONS = [
  { val: -0.7, label: '偏暗', sub: '-0.7' },
  { val: -0.3, label: '微暗', sub: '-0.3' },
  { val: 0, label: '剛好', sub: '0.0' },
  { val: 0.3, label: '微亮', sub: '+0.3' },
  { val: 0.7, label: '偏亮', sub: '+0.7' },
];

export function AdjustmentCompass({ rec, onRecordFeedback }: AdjustmentCompassProps) {
  const [applyImmediate, setApplyImmediate] = useState(true);
  const [savedToast, setSavedToast] = useState<string | null>(null);

  const rigKey = rec.macroMetrics?.rigKey;

  const handleTapBias = (val: number, sub: string) => {
    const shouldApply = applyImmediate && Boolean(rigKey) && val !== 0;
    onRecordFeedback(val, shouldApply, rigKey);
    const msg = shouldApply
      ? `已記錄 (${sub} EV) 並同步修正 ${rigKey === 'dcr_max' || rigKey === 'dcr_mid' || rigKey === 'dcr_min' ? 'DCR-250' : '90mm'} 偏移`
      : `已記錄實拍回饋 (${sub} EV)`;
    setSavedToast(msg);
    window.setTimeout(() => setSavedToast(null), 2600);
  };

  return (
    <div className="space-y-3">
      {/* 實戰微調羅盤 */}
      <section aria-label="實戰微調方向" className="hud-card p-3.5">
        <div className="mb-2.5 flex items-center gap-1.5">
          <Compass
            size={18}
            weight="bold"
            style={{ color: 'var(--ss-accent)' }}
            aria-hidden="true"
          />
          <h2 className="text-[14px] font-bold">實戰微調羅盤（看直方圖後的下一步）</h2>
        </div>

        <ul className="space-y-2">
          {rec.compass.map((hint, idx) => (
            <li
              key={idx}
              className="rounded-lg border px-3 py-2"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
              }}
            >
              <div className="text-[12px] font-bold" style={{ color: 'var(--ss-accent)' }}>
                {hint.trigger}
              </div>
              <div className="mt-0.5 text-[13px] leading-snug">{hint.action}</div>
            </li>
          ))}
        </ul>
      </section>

      {/* 戶外一鍵回饋微調 */}
      <section aria-label="實拍校準回饋" className="hud-card p-3.5">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div className="flex items-center gap-1.5">
            <SlidersHorizontal
              size={18}
              weight="bold"
              style={{ color: 'var(--ss-flash)' }}
              aria-hidden="true"
            />
            <h2 className="text-[14px] font-bold">實拍偏差回饋</h2>
          </div>

          {rigKey && (
            <label className="inline-flex min-h-[32px] cursor-pointer items-center gap-1.5 text-[12px] font-medium">
              <input
                type="checkbox"
                checked={applyImmediate}
                onChange={(e) => setApplyImmediate(e.target.checked)}
                className="h-4 w-4 accent-[#f59e0b]"
              />
              <span style={{ color: 'var(--ss-text-muted)' }}>即時套用偏移</span>
            </label>
          )}
        </div>

        <p className="mt-1 text-[12px]" style={{ color: 'var(--ss-text-muted)' }}>
          {rigKey
            ? '照這組參數試拍第一張後點選亮度結果，累積紀錄可匯出 JSON 精準校準。'
            : '紀錄自然光拍攝體感偏差，供日後匯出分析使用。'}
        </p>

        <div className="mt-2.5 grid grid-cols-5 gap-1.5">
          {BIAS_OPTIONS.map((opt) => (
            <button
              key={opt.sub}
              type="button"
              onClick={() => handleTapBias(opt.val, opt.sub)}
              className="hud-btn flex flex-col items-center justify-center px-1 py-1.5 text-center"
            >
              <span className="text-[12px] font-bold leading-tight">{opt.label}</span>
              <span className="font-readout mt-0.5 text-[11px] opacity-85">{opt.sub}</span>
            </button>
          ))}
        </div>

        {savedToast && (
          <div
            role="status"
            aria-live="polite"
            className="mt-2.5 inline-flex w-full items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[12px] font-semibold"
            style={{
              backgroundColor: 'var(--ss-ok-soft)',
              borderColor: 'var(--ss-ok)',
              color: 'var(--ss-ok)',
            }}
          >
            <Check size={15} weight="bold" aria-hidden="true" />
            {savedToast}
          </div>
        )}
      </section>
    </div>
  );
}
