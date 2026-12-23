import { Aperture, Faders, Lightning } from '@phosphor-icons/react';
import { recommendBird, recommendDcr, recommendMacro } from '../engine/recommend';
import type { CalibrationProfile } from '../types/calibration';

export function MemoryRecallView({ profile }: { profile: CalibrationProfile }) {
  const slot1 = recommendBird(
    { action: 'flight', focalBand: 'tele', light: 'overcast', priority: 'freeze' },
    profile,
  );
  const slot2 = recommendMacro(
    {
      magKey: 'macro_1_0x',
      ambientLight: 'shaded',
      reflectance: 'neutral',
      background: 'black',
      captureMode: 'single',
      flashMode: 'M',
      scoopOn: true,
      ledOn: false,
      apertureOffsetSteps: 0,
    },
    profile,
  );
  const slot3 = recommendDcr(
    {
      magKey: 'dcr_max',
      ambientLight: 'shaded',
      reflectance: 'neutral',
      background: 'black',
      captureMode: 'stack',
      flashMode: 'M',
      scoopOn: true,
      ledOn: false,
      apertureOffsetSteps: 0,
    },
    profile,
  );

  const slots = [
    {
      slot: '1',
      title: '手持打雀 · 飛版／動態起手',
      lens: 'FE 200-600mm F5.6-6.3 G OSS',
      rec: slot1,
      extras: [
        `驅動模式：電子快門 Hi+ ${profile.body.electronicBurstFps}fps + 預拍 Pre-Capture（開機 0.3–0.5s）`,
        '對焦：AF-C + 鳥眼辨識 + 追蹤擴展定點 M',
        '鏡身開關：OSS ON / Mode 3（飛版，橫向平飛切 Mode 2）；遠距鎖 10m–∞，近距切回 FULL',
        `ISO AUTO 最小快門：1/${Math.round(slot1.shutterDenom)}s · 上限 ${profile.body.birdEmergencyIso}`,
      ],
    },
    {
      slot: '2',
      title: '昆蟲微距 · 裸鏡 1:1 單張閃燈',
      lens: 'Tamron 90mm MACRO + TT685II-S + 馬蹄罩',
      rec: slot2,
      extras: [
        '快門類型：務必切為「機械快門」或「電子前簾」（禁用純電子快門）',
        '對焦：MF 手動對焦（鎖定最近 1:1），開啟峰值顯示（黃／紅、中）',
        `閃燈機身設定：手動 M 模式、Zoom 鎖定 ${profile.flash.recommendedZoomMm}mm`,
        'Live View 顯示效果：設為「設定效果關（OFF）」，避免 1/250s F/11 螢幕全黑',
      ],
    },
    {
      slot: '3',
      title: '超微距 DCR-250 · 手持連拍疊片',
      lens: 'Tamron 90mm + Raynox DCR-250 + TT685II-S',
      rec: slot3,
      extras: [
        `驅動模式：機械快門連拍 Mid（約 ${profile.flash.stackRecommendedFps}fps，配合 4 粒 AA 電回電）`,
        '對焦：MF + 峰值顯示，身體緩慢向前推進連拍 8–15 張',
        `閃燈重點：出力壓低至 ${slot3.flash?.powerLabel}，確保連拍回電零黑張`,
        'Live View 顯示效果：OFF · 10W LED 燈僅於暗處輔助合焦，慢快門請關暗',
      ],
    },
  ];

  return (
    <div className="space-y-3">
      <div className="hud-card p-3.5">
        <div className="flex items-center gap-2">
          <Faders
            size={20}
            weight="bold"
            style={{ color: 'var(--ss-accent)' }}
            aria-hidden="true"
          />
          <h2 className="text-[15px] font-bold">
            {profile.body.modelName} 轉盤 1 / 2 / 3 黃金記憶預設
          </h2>
        </div>
        <p className="mt-1 text-[12px] leading-relaxed" style={{ color: 'var(--ss-text-muted)' }}>
          下方數值會隨「校準微調」即時連動更新。先將這 3 組存進相機「記憶呼叫（Memory Recall 1 / 2 / 3）」，戶外開機就能秒拍，遇到極端光線或特殊反光再開 ShotSpec 查換算值。
        </p>
      </div>

      {slots.map(({ slot, title, lens, rec, extras }) => (
        <article key={slot} className="hud-card overflow-hidden">
          <div
            className="flex items-center gap-3 border-b px-3.5 py-2.5"
            style={{
              backgroundColor: 'var(--ss-surface-elev)',
              borderColor: 'var(--ss-border)',
            }}
          >
            <span
              className="font-readout flex h-9 w-9 shrink-0 items-center justify-center rounded-lg text-[18px] font-bold"
              style={{
                backgroundColor: 'var(--ss-accent)',
                color: 'var(--ss-on-accent)',
              }}
            >
              {slot}
            </span>
            <div className="min-w-0">
              <h3 className="truncate text-[14px] font-bold">{title}</h3>
              <p className="truncate text-[11px]" style={{ color: 'var(--ss-text-muted)' }}>
                {lens}
              </p>
            </div>
          </div>

          <div className="grid grid-cols-4 gap-2 px-3.5 py-3 text-center">
            <div className="rounded-lg border py-2" style={{ borderColor: 'var(--ss-border)' }}>
              <div className="text-[10px]" style={{ color: 'var(--ss-text-muted)' }}>
                模式
              </div>
              <div className="font-readout mt-0.5 text-[13px] font-bold">
                {rec.cameraMode.split(' ')[0]}
              </div>
            </div>
            <div className="rounded-lg border py-2" style={{ borderColor: 'var(--ss-border)' }}>
              <div className="text-[10px]" style={{ color: 'var(--ss-text-muted)' }}>
                光圈
              </div>
              <div className="font-readout mt-0.5 text-[14px] font-bold">
                {rec.apertureLabel}
              </div>
            </div>
            <div className="rounded-lg border py-2" style={{ borderColor: 'var(--ss-border)' }}>
              <div className="text-[10px]" style={{ color: 'var(--ss-text-muted)' }}>
                快門
              </div>
              <div className="font-readout mt-0.5 text-[14px] font-bold">
                {rec.shutterLabel}
              </div>
            </div>
            <div className="rounded-lg border py-2" style={{ borderColor: 'var(--ss-border)' }}>
              <div className="text-[10px]" style={{ color: 'var(--ss-text-muted)' }}>
                ISO
              </div>
              <div className="font-readout mt-0.5 text-[14px] font-bold">
                {rec.mode === 'bird' ? 'AUTO' : rec.isoNumeric}
              </div>
            </div>
          </div>

          {rec.flash && (
            <div
              className="mx-3.5 mb-2.5 flex items-center justify-between rounded-lg border px-3 py-1.5 text-[12px]"
              style={{
                backgroundColor: 'var(--ss-flash-soft)',
                borderColor: 'var(--ss-flash)',
                color: 'var(--ss-flash)',
              }}
            >
              <span className="inline-flex items-center gap-1.5 font-bold">
                <Lightning size={15} weight="fill" aria-hidden="true" />
                TT685II-S · M {rec.flash.powerLabel}
              </span>
              <span className="font-readout font-semibold">Zoom {rec.flash.zoomMm}mm</span>
            </div>
          )}

          <ul
            className="space-y-1.5 border-t px-3.5 py-2.5 text-[12px] leading-snug"
            style={{ borderColor: 'var(--ss-border)', color: 'var(--ss-text-muted)' }}
          >
            {extras.map((line) => (
              <li key={line} className="flex items-start gap-1.5">
                <Aperture
                  size={13}
                  weight="bold"
                  className="mt-0.5 shrink-0"
                  style={{ color: 'var(--ss-accent)' }}
                  aria-hidden="true"
                />
                <span style={{ color: 'var(--ss-text)' }}>{line}</span>
              </li>
            ))}
          </ul>
        </article>
      ))}
    </div>
  );
}
