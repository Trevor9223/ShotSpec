import {
  CheckCircle,
  Info,
  Lightning,
  Minus,
  Plus,
  Timer,
  Warning,
  XCircle,
} from '@phosphor-icons/react';
import type { AlertSeverity, DiffractionStatus, ShotRecommendation } from '../types/calibration';

interface ReadoutDeckProps {
  rec: ShotRecommendation;
  onStepAperture?: (delta: number) => void;
  minF?: number;
  maxF?: number;
}

function alertStyle(severity: AlertSeverity) {
  switch (severity) {
    case 'ok':
      return { bg: 'var(--ss-ok-soft)', border: 'var(--ss-ok)', fg: 'var(--ss-ok)', Icon: CheckCircle };
    case 'caution':
      return { bg: 'var(--ss-warn-soft)', border: 'var(--ss-warn)', fg: 'var(--ss-warn)', Icon: Warning };
    case 'danger':
      return { bg: 'var(--ss-danger-soft)', border: 'var(--ss-danger)', fg: 'var(--ss-danger)', Icon: XCircle };
    default:
      return { bg: 'var(--ss-info-soft)', border: 'var(--ss-flash)', fg: 'var(--ss-flash)', Icon: Info };
  }
}

function diffractionMeta(status: DiffractionStatus) {
  if (status === 'optimal') {
    return { label: '甜蜜點', color: 'var(--ss-ok)', bg: 'var(--ss-ok-soft)', Icon: CheckCircle };
  }
  if (status === 'caution') {
    return { label: '臨界可用', color: 'var(--ss-warn)', bg: 'var(--ss-warn-soft)', Icon: Warning };
  }
  return { label: '繞射警戒', color: 'var(--ss-danger)', bg: 'var(--ss-danger-soft)', Icon: XCircle };
}

export function ReadoutDeck({
  rec,
  onStepAperture,
  minF = 2.8,
  maxF = 16,
}: ReadoutDeckProps) {
  const diffMeta = rec.macroMetrics
    ? diffractionMeta(rec.macroMetrics.diffractionStatus)
    : null;

  return (
    <section
      aria-label="建議起手參數"
      aria-live="polite"
      className="hud-card overflow-hidden"
    >
      {/* 頂部機身模式列 */}
      <div
        className="flex flex-wrap items-center justify-between gap-2 border-b px-3.5 py-2"
        style={{
          backgroundColor: 'var(--ss-surface-elev)',
          borderColor: 'var(--ss-border)',
        }}
      >
        <div className="flex items-center gap-2">
          <span
            className="inline-flex items-center rounded-md px-2 py-0.5 text-[12px] font-bold tracking-wide"
            style={{
              backgroundColor: 'var(--ss-accent)',
              color: 'var(--ss-on-accent)',
            }}
          >
            {rec.cameraMode}
          </span>
          {rec.ecLabel && (
            <span
              className="font-readout text-[12px] font-semibold"
              style={{ color: 'var(--ss-text-muted)' }}
            >
              EC {rec.ecLabel}
            </span>
          )}
        </div>

        <span
          className="inline-flex items-center gap-1 text-[12px] font-semibold whitespace-nowrap"
          style={{
            color:
              rec.shutterType === 'mechanical'
                ? 'var(--ss-warn)'
                : 'var(--ss-text-muted)',
          }}
        >
          <Timer size={15} weight="bold" aria-hidden="true" />
          {rec.shutterTypeLabel}
        </span>
      </div>

      {/* 核心曝光三要素 */}
      <div className="grid grid-cols-3 divide-x" style={{ borderColor: 'var(--ss-border)' }}>
        <div
          className="flex flex-col items-center justify-center px-2 py-3 text-center"
          style={{ borderColor: 'var(--ss-border)' }}
        >
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--ss-text-muted)' }}
          >
            {rec.macroMetrics ? '標稱光圈' : '光圈'}
          </span>
          <span className="font-readout mt-0.5 text-[24px] font-bold leading-none sm:text-[28px]">
            {rec.apertureLabel}
          </span>
          {rec.canStepAperture && onStepAperture ? (
            <div className="mt-2 flex items-center gap-1.5">
              <button
                type="button"
                aria-label="開大光圈 1/3 檔"
                disabled={rec.aperture <= minF + 0.01}
                onClick={() => onStepAperture(-1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border disabled:opacity-35"
                style={{
                  backgroundColor: 'var(--ss-surface-elev)',
                  borderColor: 'var(--ss-border)',
                  color: 'var(--ss-text)',
                }}
              >
                <Minus size={14} weight="bold" aria-hidden="true" />
              </button>
              <button
                type="button"
                aria-label="縮小光圈 1/3 檔"
                disabled={rec.aperture >= maxF - 0.01}
                onClick={() => onStepAperture(1)}
                className="flex h-8 w-8 items-center justify-center rounded-md border disabled:opacity-35"
                style={{
                  backgroundColor: 'var(--ss-surface-elev)',
                  borderColor: 'var(--ss-border)',
                  color: 'var(--ss-text)',
                }}
              >
                <Plus size={14} weight="bold" aria-hidden="true" />
              </button>
            </div>
          ) : (
            <span className="mt-1.5 text-[11px]" style={{ color: 'var(--ss-text-muted)' }}>
              起手建議
            </span>
          )}
        </div>

        <div
          className="flex flex-col items-center justify-center px-2 py-3 text-center"
          style={{ borderColor: 'var(--ss-border)' }}
        >
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--ss-text-muted)' }}
          >
            {rec.shutterRole === 'minAutoSs' ? '最小快門 (Min. SS)' : '快門速度'}
          </span>
          <span className="font-readout mt-0.5 text-[24px] font-bold leading-none sm:text-[28px]">
            {rec.shutterRole === 'minAutoSs' ? `≥${rec.shutterLabel.replace('s', '')}` : rec.shutterLabel}
          </span>
          <span
            className="mt-2 text-[11px] font-medium"
            style={{ color: 'var(--ss-text-muted)' }}
          >
            {rec.shutterRole === 'minAutoSs'
              ? (rec.estimatedActualShutterLabel ?? '設於選單 Min. SS')
              : rec.macroMetrics
                ? rec.macroMetrics.ambientUnderexposeEv < -0.05
                  ? `環境過曝 +${Math.abs(rec.macroMetrics.ambientUnderexposeEv).toFixed(1)} EV`
                  : rec.macroMetrics.ambientUnderexposeEv >= 2.2
                    ? `壓暗 ${rec.macroMetrics.ambientUnderexposeEv.toFixed(1)} EV`
                    : `留景 (-${Math.max(0, rec.macroMetrics.ambientUnderexposeEv).toFixed(1)} EV)`
                : '手動／凝結'}
          </span>
        </div>

        <div className="flex flex-col items-center justify-center px-2 py-3 text-center">
          <span
            className="text-[11px] font-semibold tracking-wider uppercase"
            style={{ color: 'var(--ss-text-muted)' }}
          >
            感光度
          </span>
          <span className="font-readout mt-0.5 text-[23px] font-bold leading-none sm:text-[27px]">
            {rec.isoLabel.replace('ISO ', '')}
          </span>
          <span
            className="mt-2 text-[11px] font-medium"
            style={{ color: 'var(--ss-text-muted)' }}
          >
            {rec.isoCapLabel ?? '固定 ISO'}
          </span>
        </div>
      </div>

      {/* 微距光學指標列（有效光圈、繞射燈號、景深、工作距離） */}
      {rec.macroMetrics && diffMeta && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-2 text-[12px]"
          style={{ borderColor: 'var(--ss-border)' }}
        >
          <div className="flex flex-wrap items-center gap-x-3 gap-y-1 font-readout font-semibold">
            <span>
              <span style={{ color: 'var(--ss-text-muted)' }}>有效 </span>
              F/{rec.macroMetrics.effectiveF.toFixed(1)}
            </span>
            <span>
              <span style={{ color: 'var(--ss-text-muted)' }}>景深 </span>
              {rec.macroMetrics.dofMm.toFixed(2)}mm
            </span>
            <span>
              <span style={{ color: 'var(--ss-text-muted)' }}>倍率 </span>
              {rec.macroMetrics.totalMag.toFixed(2)}x
            </span>
            <span>
              <span style={{ color: 'var(--ss-text-muted)' }}>距 </span>
              {rec.macroMetrics.workingDistMm}mm
            </span>
          </div>

          <span
            className="inline-flex items-center gap-1 rounded-full border px-2 py-0.5 text-[11px] font-bold whitespace-nowrap"
            style={{
              backgroundColor: diffMeta.bg,
              borderColor: diffMeta.color,
              color: diffMeta.color,
            }}
          >
            <diffMeta.Icon size={13} weight="bold" aria-hidden={true} />
            {diffMeta.label}
          </span>
        </div>
      )}

      {/* 閃燈專屬讀數列 */}
      {rec.flash && (
        <div
          className="flex flex-wrap items-center justify-between gap-2 border-t px-3.5 py-3"
          style={{
            backgroundColor: 'var(--ss-flash-soft)',
            borderColor: 'var(--ss-border)',
          }}
        >
          <div className="flex items-center gap-2.5">
            <Lightning
              size={22}
              weight="fill"
              style={{ color: 'var(--ss-flash)' }}
              aria-hidden="true"
            />
            <div>
              <div
                className="text-[11px] font-semibold"
                style={{ color: 'var(--ss-text-muted)' }}
              >
                Godox TT685II-S · {rec.flash.mode} · Zoom {rec.flash.zoomMm}mm
              </div>
              <div
                className="font-readout text-[22px] font-bold leading-tight"
                style={{ color: 'var(--ss-flash)' }}
              >
                {rec.flash.powerLabel}
              </div>
            </div>
          </div>

          <div className="text-right">
            <div className="text-[12px] font-semibold">{rec.flash.recycleTag}</div>
            <div
              className="font-readout text-[11px]"
              style={{ color: 'var(--ss-text-muted)' }}
            >
              {rec.flash.mode === 'M'
                ? `參考 TTL FEC ${rec.flash.equivalentFec}`
                : rec.flash.flashDurationHint}
            </div>
          </div>
        </div>
      )}

      {/* 機身狀態必檢膠囊 */}
      <div
        className="flex flex-wrap gap-1.5 border-t px-3.5 py-2.5"
        style={{ borderColor: 'var(--ss-border)' }}
      >
        {rec.statusChips.map((chip) => (
          <span
            key={chip}
            className="rounded-md border px-2 py-1 text-[11px] font-semibold whitespace-nowrap"
            style={{
              backgroundColor: 'var(--ss-surface-elev)',
              borderColor: 'var(--ss-border)',
              color: 'var(--ss-text)',
            }}
          >
            {chip}
          </span>
        ))}
      </div>

      {/* 物理與硬體警示 */}
      {rec.alerts.length > 0 && (
        <div
          className="space-y-2 border-t px-3.5 py-2.5"
          style={{ borderColor: 'var(--ss-border)' }}
        >
          {rec.alerts.map((alert) => {
            const st = alertStyle(alert.severity);
            return (
              <div
                key={alert.id}
                className="flex items-start gap-2 rounded-lg border px-2.5 py-2"
                style={{
                  backgroundColor: st.bg,
                  borderColor: st.border,
                }}
              >
                <st.Icon
                  size={17}
                  weight="bold"
                  className="mt-0.5 shrink-0"
                  style={{ color: st.fg }}
                  aria-hidden={true}
                />
                <div className="min-w-0">
                  <div className="text-[12px] font-bold" style={{ color: st.fg }}>
                    {alert.title}
                  </div>
                  <div
                    className="mt-0.5 text-[12px] leading-snug"
                    style={{ color: 'var(--ss-text)' }}
                  >
                    {alert.detail}
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      )}
    </section>
  );
}
