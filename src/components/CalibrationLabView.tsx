import {
  ArrowCounterClockwise,
  Check,
  Copy,
  DownloadSimple,
  Lightning,
  Minus,
  Plus,
  Ruler,
  Sliders,
  Trash,
  UploadSimple,
  Warning,
} from '@phosphor-icons/react';
import { useEffect, useRef, useState } from 'react';
import { computeMagnificationFromRulerMm, estimatePixelPitchUm } from '../engine/optics';
import { quantizeGodoxPower } from '../engine/flash';
import { RIG_KEYS } from '../config/profileValidation';
import type {
  CalibrationProfile,
  FieldFeedbackEntry,
  FlashZoomMm,
  RigKey,
  SubjectReflectance,
} from '../types/calibration';

interface CalibrationLabViewProps {
  profile: CalibrationProfile;
  feedback: FieldFeedbackEntry[];
  onUpdateProfile: (updater: (prev: CalibrationProfile) => CalibrationProfile) => void;
  onResetProfile: () => void;
  onExportJson: () => string;
  onImportJson: (raw: string) => { ok: boolean; message: string };
  onClearFeedback: () => void;
  onApplyAverageFeedback: (rigKey: RigKey) => boolean;
}

const POWER_PICK_OPTIONS = [
  { label: '1/64', ev: -6.0 },
  { label: '1/64 +0.3', ev: -5.67 },
  { label: '1/64 +0.7', ev: -5.33 },
  { label: '1/32', ev: -5.0 },
  { label: '1/32 +0.3', ev: -4.67 },
  { label: '1/32 +0.7', ev: -4.33 },
  { label: '1/16', ev: -4.0 },
  { label: '1/16 +0.3', ev: -3.67 },
  { label: '1/16 +0.7', ev: -3.33 },
  { label: '1/8', ev: -3.0 },
  { label: '1/8 +0.3', ev: -2.67 },
  { label: '1/8 +0.7', ev: -2.33 },
  { label: '1/4', ev: -2.0 },
];

export function CalibrationLabView({
  profile,
  feedback,
  onUpdateProfile,
  onResetProfile,
  onExportJson,
  onImportJson,
  onClearFeedback,
  onApplyAverageFeedback,
}: CalibrationLabViewProps) {
  const [rulerMinWidth, setRulerMinWidth] = useState(
    (profile.body.sensorWidthMm / profile.optics.dcr250MinMag).toFixed(1),
  );
  const [rulerMaxWidth, setRulerMaxWidth] = useState(
    (profile.body.sensorWidthMm / profile.optics.dcr250MaxMag).toFixed(1),
  );
  const [quick1to1Ev, setQuick1to1Ev] = useState(-3.0); // 1/8 @ F/11 ISO 200 => ~1/16 @ F/8
  const [quickHalfEv, setQuickHalfEv] = useState(-3.67); // 1/16+0.3 @ F/8 ISO 200
  const [quickDcrEv, setQuickDcrEv] = useState(-4.67); // 1/32+0.3 @ F/8 ISO 200
  const [pasteText, setPasteText] = useState('');
  const [statusMsg, setStatusMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [confirmReset, setConfirmReset] = useState(false);
  const fileInputRef = useRef<HTMLInputElement>(null);

  // 當外部匯入或重設設定檔時，自動同步間尺輸入框顯示值
  useEffect(() => {
    setRulerMinWidth((profile.body.sensorWidthMm / profile.optics.dcr250MinMag).toFixed(1));
    setRulerMaxWidth((profile.body.sensorWidthMm / profile.optics.dcr250MaxMag).toFixed(1));
  }, [
    profile.body.sensorWidthMm,
    profile.optics.dcr250MinMag,
    profile.optics.dcr250MaxMag,
  ]);

  const calcMinMag = computeMagnificationFromRulerMm(
    Number(rulerMinWidth),
    profile.body.sensorWidthMm,
  );
  const calcMaxMag = computeMagnificationFromRulerMm(
    Number(rulerMaxWidth),
    profile.body.sensorWidthMm,
  );
  const theoreticalPitch = estimatePixelPitchUm(
    profile.body.sensorWidthMm,
    profile.body.sensorHeightMm,
    profile.body.megapixels,
  );

  const showStatus = (ok: boolean, text: string) => {
    setStatusMsg({ ok, text });
    window.setTimeout(() => setStatusMsg(null), 3500);
  };

  const handleApplyRulerMags = () => {
    if (calcMinMag <= 0.1 || calcMaxMag <= 0.1) {
      showStatus(false, '請輸入有效的正數毫米寬度（例如 47.9 與 19.4）');
      return;
    }
    const minM = Math.min(calcMinMag, calcMaxMag);
    const maxM = Math.max(calcMinMag, calcMaxMag);
    const midM = (minM + maxM) / 2;
    onUpdateProfile((prev) => ({
      ...prev,
      optics: {
        ...prev.optics,
        dcr250MinMag: Math.round(minM * 100) / 100,
        dcr250MidMag: Math.round(midM * 100) / 100,
        dcr250MaxMag: Math.round(maxM * 100) / 100,
      },
    }));
    showStatus(true, `已更新 DCR-250 實測倍率：${minM.toFixed(2)}x – ${maxM.toFixed(2)}x`);
  };

  const handleApplyQuickCalibration = () => {
    // 組 1 是 F/11 ISO 200，換算回基準 F/8 ISO 200 須扣除 2*log2(11/8) ≈ 0.92 EV
    const base1to1 = Math.max(-7, Math.min(0, quick1to1Ev - 2 * Math.log2(11 / 8)));
    const baseHalf = Math.max(-7, Math.min(0, quickHalfEv));
    const baseDcrMax = Math.max(-7, Math.min(0, quickDcrEv));
    const baseQuarter = Math.min(0, baseHalf + 0.67);
    const baseDcrMid = (baseDcrMax + baseHalf) / 2;
    const baseDcrMin = Math.min(0, baseDcrMid + 0.33);

    const round2 = (n: number) => Math.round(n * 100) / 100;
    onUpdateProfile((prev) => ({
      ...prev,
      notes: '已完成手機直覺選檔快速標定',
      flash: {
        ...prev.flash,
        rigBaselines: {
          ...prev.flash.rigBaselines,
          macro_0_25x: { ...prev.flash.rigBaselines.macro_0_25x, baseFlashEv: round2(baseQuarter), personalBiasEv: 0 },
          macro_0_5x: { ...prev.flash.rigBaselines.macro_0_5x, baseFlashEv: round2(baseHalf), personalBiasEv: 0 },
          macro_1_0x: { ...prev.flash.rigBaselines.macro_1_0x, baseFlashEv: round2(base1to1), personalBiasEv: 0 },
          dcr_min: { ...prev.flash.rigBaselines.dcr_min, baseFlashEv: round2(baseDcrMin), personalBiasEv: 0 },
          dcr_mid: { ...prev.flash.rigBaselines.dcr_mid, baseFlashEv: round2(baseDcrMid), personalBiasEv: 0 },
          dcr_max: { ...prev.flash.rigBaselines.dcr_max, baseFlashEv: round2(baseDcrMax), personalBiasEv: 0 },
        },
      },
    }));
    showStatus(true, '已換算套用 6 組微距閃燈基準並清零舊偏移');
  };

  const handleStepRigEv = (key: RigKey, delta: number) => {
    onUpdateProfile((prev) => {
      const curr = prev.flash.rigBaselines[key].baseFlashEv;
      const next = Math.min(0, Math.max(-7, Math.round((curr + delta) * 3) / 3));
      return {
        ...prev,
        flash: {
          ...prev.flash,
          rigBaselines: {
            ...prev.flash.rigBaselines,
            [key]: {
              ...prev.flash.rigBaselines[key],
              baseFlashEv: next,
            },
          },
        },
      };
    });
  };

  const handleZeroRigBias = (key: RigKey) => {
    onUpdateProfile((prev) => ({
      ...prev,
      flash: {
        ...prev.flash,
        rigBaselines: {
          ...prev.flash.rigBaselines,
          [key]: {
            ...prev.flash.rigBaselines[key],
            personalBiasEv: 0,
          },
        },
      },
    }));
  };

  const handleDownloadJson = () => {
    const json = onExportJson();
    const blob = new Blob([json], { type: 'application/json;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `shotspec-calibration-${new Date().toISOString().slice(0, 10)}.json`;
    document.body.appendChild(a);
    a.click();
    a.remove();
    URL.revokeObjectURL(url);
    showStatus(true, '已下載 JSON 備份檔');
  };

  const handleCopyJson = async () => {
    try {
      await navigator.clipboard.writeText(onExportJson());
      showStatus(true, '已複製 JSON 至剪貼簿，可貼到另一部手機匯入');
    } catch {
      showStatus(false, '剪貼簿複製失敗，請改用「下載 JSON 備份檔」');
    }
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const result = onImportJson(String(reader.result ?? ''));
      showStatus(result.ok, result.message);
    };
    reader.readAsText(file);
    e.target.value = '';
  };

  const handlePasteImport = () => {
    if (!pasteText.trim()) {
      showStatus(false, '請先貼上 JSON 文字內容');
      return;
    }
    const result = onImportJson(pasteText);
    showStatus(result.ok, result.message);
    if (result.ok) setPasteText('');
  };

  const pendingByRig = new Map<RigKey, { count: number; avg: number }>();
  for (const key of RIG_KEYS) {
    const list = feedback.filter((item) => item.rigKey === key && !item.applied);
    if (list.length > 0) {
      const avg = list.reduce((s, item) => s + item.biasEv, 0) / list.length;
      pendingByRig.set(key, { count: list.length, avg });
    }
  }

  return (
    <div className="space-y-3">
      {statusMsg && (
        <div
          role="status"
          aria-live="polite"
          className="flex items-center gap-2 rounded-lg border px-3 py-2 text-[12px] font-semibold"
          style={{
            backgroundColor: statusMsg.ok ? 'var(--ss-ok-soft)' : 'var(--ss-danger-soft)',
            borderColor: statusMsg.ok ? 'var(--ss-ok)' : 'var(--ss-danger)',
            color: statusMsg.ok ? 'var(--ss-ok)' : 'var(--ss-danger)',
          }}
        >
          {statusMsg.ok ? (
            <Check size={16} weight="bold" aria-hidden="true" />
          ) : (
            <Warning size={16} weight="bold" aria-hidden="true" />
          )}
          {statusMsg.text}
        </div>
      )}

      {/* A. 免開電腦：標定試拍直覺選檔 */}
      <section className="hud-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <Sliders size={18} weight="bold" style={{ color: 'var(--ss-flash)' }} aria-hidden="true" />
          <h2 className="text-[14px] font-bold">標定試拍直覺選檔（免開電腦 30 秒回填）</h2>
        </div>
        <p className="text-[12px] leading-snug" style={{ color: 'var(--ss-text-muted)' }}>
          在相機回放直方圖找出亮度最準的一檔（ISO 200、1/250s、反光兜 ON），系統自動換算回 F/8 基準並平滑插值中間檔位：
        </p>

        <div className="space-y-2 text-[12px]">
          <label className="flex items-center justify-between gap-2">
            <span className="font-semibold">組 1：裸鏡 1:1 @ F/11</span>
            <select
              value={quick1to1Ev}
              onChange={(e) => setQuick1to1Ev(Number(e.target.value))}
              className="font-readout min-h-[40px] rounded-lg border px-2.5 text-[13px] font-bold"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            >
              {POWER_PICK_OPTIONS.map((opt) => (
                <option key={`g1-${opt.label}`} value={opt.ev}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="font-semibold">組 2：裸鏡 0.5x @ F/8</span>
            <select
              value={quickHalfEv}
              onChange={(e) => setQuickHalfEv(Number(e.target.value))}
              className="font-readout min-h-[40px] rounded-lg border px-2.5 text-[13px] font-bold"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            >
              {POWER_PICK_OPTIONS.map((opt) => (
                <option key={`g2-${opt.label}`} value={opt.ev}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>

          <label className="flex items-center justify-between gap-2">
            <span className="font-semibold">組 3：DCR-250 極限 @ F/8</span>
            <select
              value={quickDcrEv}
              onChange={(e) => setQuickDcrEv(Number(e.target.value))}
              className="font-readout min-h-[40px] rounded-lg border px-2.5 text-[13px] font-bold"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            >
              {POWER_PICK_OPTIONS.map((opt) => (
                <option key={`g3-${opt.label}`} value={opt.ev}>
                  {opt.label}
                </option>
              ))}
            </select>
          </label>
        </div>

        <button
          type="button"
          onClick={handleApplyQuickCalibration}
          className="hud-btn w-full text-[13px] font-bold"
          style={{
            backgroundColor: 'var(--ss-flash)',
            borderColor: 'var(--ss-flash)',
            color: 'var(--ss-on-flash)',
          }}
        >
          一鍵套用實拍標定
        </button>
      </section>

      {/* B. 間尺實測倍率換算器 */}
      <section className="hud-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <Ruler size={18} weight="bold" style={{ color: 'var(--ss-accent)' }} aria-hidden="true" />
          <h2 className="text-[14px] font-bold">間尺實測倍率換算器（DCR-250）</h2>
        </div>
        <p className="text-[12px] leading-snug" style={{ color: 'var(--ss-text-muted)' }}>
          公式：真實倍率 = 感光元件寬度 ({profile.body.sensorWidthMm}mm) ÷ 畫面橫向拍到的間尺寬度 (mm)。
        </p>

        <div className="grid grid-cols-2 gap-2.5">
          <label className="block space-y-1">
            <span className="text-[12px] font-semibold" style={{ color: 'var(--ss-text-muted)' }}>
              無限遠對焦寬度 (mm)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={rulerMinWidth}
              onChange={(e) => setRulerMinWidth(e.target.value)}
              className="font-readout w-full rounded-lg border px-3 py-2 text-[15px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
            <span className="font-readout block text-[11px]" style={{ color: 'var(--ss-flash)' }}>
              ≈ {calcMinMag > 0 ? calcMinMag.toFixed(2) : '—'}x
            </span>
          </label>

          <label className="block space-y-1">
            <span className="text-[12px] font-semibold" style={{ color: 'var(--ss-text-muted)' }}>
              最近對焦寬度 (mm)
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={rulerMaxWidth}
              onChange={(e) => setRulerMaxWidth(e.target.value)}
              className="font-readout w-full rounded-lg border px-3 py-2 text-[15px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
            <span className="font-readout block text-[11px]" style={{ color: 'var(--ss-flash)' }}>
              ≈ {calcMaxMag > 0 ? calcMaxMag.toFixed(2) : '—'}x
            </span>
          </label>
        </div>

        <button
          type="button"
          onClick={handleApplyRulerMags}
          className="hud-btn w-full text-[13px] font-bold"
          style={{
            backgroundColor: 'var(--ss-accent)',
            borderColor: 'var(--ss-accent)',
            color: 'var(--ss-on-accent)',
          }}
        >
          寫入實測 DCR-250 倍率區間
        </button>
      </section>

      {/* C. 馬蹄罩基準 K_rig 與閃燈焦段／配件 */}
      <section className="hud-card space-y-3 p-3.5">
        <div className="flex items-center gap-2">
          <Lightning
            size={18}
            weight="fill"
            style={{ color: 'var(--ss-flash)' }}
            aria-hidden="true"
          />
          <h2 className="text-[14px] font-bold">馬蹄罩基準與 TT685II-S 配件參數</h2>
        </div>

        <div className="space-y-1.5">
          <span className="text-[12px] font-semibold" style={{ color: 'var(--ss-text-muted)' }}>
            燈頭固定焦段（預設推薦 35mm）
          </span>
          <div className="grid grid-cols-3 gap-2">
            {([28, 35, 50] as FlashZoomMm[]).map((mm) => (
              <button
                key={mm}
                type="button"
                aria-pressed={profile.flash.recommendedZoomMm === mm}
                onClick={() =>
                  onUpdateProfile((prev) => ({
                    ...prev,
                    flash: { ...prev.flash, recommendedZoomMm: mm },
                  }))
                }
                className="hud-btn hud-btn-flash font-readout text-[14px] font-bold"
              >
                {mm}mm
              </button>
            ))}
          </div>
        </div>

        <div className="grid grid-cols-3 gap-2 text-[12px]">
          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>疊片連拍 fps</span>
            <input
              type="number"
              inputMode="numeric"
              min={1}
              max={15}
              value={profile.flash.stackRecommendedFps}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  flash: {
                    ...prev.flash,
                    stackRecommendedFps: Number(e.target.value) || 5,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>反光兜增益 EV</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={profile.flash.reflectorScoopGainEv}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  flash: {
                    ...prev.flash,
                    reflectorScoopGainEv: Number(e.target.value),
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>
          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>10W LED EV</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={profile.flash.ledEvAt1to1Iso100}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  flash: {
                    ...prev.flash,
                    ledEvAt1to1Iso100: Number(e.target.value),
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>
        </div>

        <div className="space-y-1.5">
          <span className="text-[12px] font-semibold" style={{ color: 'var(--ss-text-muted)' }}>
            微距 TTL 補償 FEC（防暗背景拉爆高光）
          </span>
          <div className="grid grid-cols-3 gap-2 text-[12px]">
            {([
              { id: 'dark', label: '深色甲蟲' },
              { id: 'neutral', label: '一般昆蟲' },
              { id: 'bright', label: '亮白／反光' },
            ] as Array<{ id: SubjectReflectance; label: string }>).map((item) => (
              <label key={item.id} className="space-y-1">
                <span style={{ color: 'var(--ss-text-muted)' }}>{item.label}</span>
                <input
                  type="number"
                  inputMode="decimal"
                  step="0.3"
                  value={profile.flash.ttlFecByReflectance[item.id]}
                  onChange={(e) =>
                    onUpdateProfile((prev) => ({
                      ...prev,
                      flash: {
                        ...prev.flash,
                        ttlFecByReflectance: {
                          ...prev.flash.ttlFecByReflectance,
                          [item.id]: Number(e.target.value),
                        },
                      },
                    }))
                  }
                  className="font-readout w-full rounded-lg border px-2 py-2 text-[13px]"
                  style={{
                    backgroundColor: 'var(--ss-surface-elev)',
                    borderColor: 'var(--ss-border)',
                    color: 'var(--ss-text)',
                  }}
                />
              </label>
            ))}
          </div>
        </div>

        <p className="text-[12px]" style={{ color: 'var(--ss-text-muted)' }}>
          基準條件：ISO 200、標稱 F/8、反光兜 ON、中性主體。單位步進 1/3 EV：
        </p>

        <div className="space-y-2">
          {RIG_KEYS.map((key) => {
            const rig = profile.flash.rigBaselines[key];
            const q = quantizeGodoxPower(
              rig.baseFlashEv + rig.personalBiasEv,
              profile.flash.minPowerStop,
            );
            return (
              <div
                key={key}
                className="flex flex-wrap items-center justify-between gap-2 rounded-lg border px-3 py-2"
                style={{
                  backgroundColor: 'var(--ss-surface-elev)',
                  borderColor: 'var(--ss-border)',
                }}
              >
                <div className="min-w-0">
                  <div className="text-[12px] font-bold">{rig.label}</div>
                  <div className="font-readout text-[11px]" style={{ color: 'var(--ss-flash)' }}>
                    基準 {q.label} · 距 {rig.workingDistMm}mm
                    {Math.abs(rig.personalBiasEv) >= 0.01 && (
                      <span style={{ color: 'var(--ss-warn)' }}>
                        {' '}
                        (偏移 {rig.personalBiasEv > 0 ? '+' : ''}
                        {rig.personalBiasEv.toFixed(2)})
                      </span>
                    )}
                  </div>
                </div>

                <div className="flex items-center gap-1.5">
                  {Math.abs(rig.personalBiasEv) >= 0.01 && (
                    <button
                      type="button"
                      onClick={() => handleZeroRigBias(key)}
                      className="rounded-md border px-2 py-1 text-[11px] font-semibold"
                      style={{
                        borderColor: 'var(--ss-border)',
                        color: 'var(--ss-text-muted)',
                      }}
                    >
                      歸零
                    </button>
                  )}
                  <button
                    type="button"
                    aria-label={`${rig.label} 減少 1/3 檔`}
                    onClick={() => handleStepRigEv(key, -1 / 3)}
                    className="flex h-9 w-9 items-center justify-center rounded-md border"
                    style={{
                      backgroundColor: 'var(--ss-surface)',
                      borderColor: 'var(--ss-border)',
                    }}
                  >
                    <Minus size={14} weight="bold" aria-hidden="true" />
                  </button>
                  <button
                    type="button"
                    aria-label={`${rig.label} 增加 1/3 檔`}
                    onClick={() => handleStepRigEv(key, 1 / 3)}
                    className="flex h-9 w-9 items-center justify-center rounded-md border"
                    style={{
                      backgroundColor: 'var(--ss-surface)',
                      borderColor: 'var(--ss-border)',
                    }}
                  >
                    <Plus size={14} weight="bold" aria-hidden="true" />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      </section>

      {/* D. 機身硬體與近攝鏡光學係數 */}
      <section className="hud-card space-y-3 p-3.5">
        <div className="flex flex-wrap items-baseline justify-between gap-1">
          <h2 className="text-[14px] font-bold">
            {profile.body.modelName} 硬體邊界與光學係數
          </h2>
          <span className="font-readout text-[11px]" style={{ color: 'var(--ss-text-muted)' }}>
            {profile.body.sensorWidthMm}×{profile.body.sensorHeightMm}mm · {profile.body.megapixels}MP (理論 {theoreticalPitch.toFixed(2)}μm)
          </span>
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-[12px]">
          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>閃燈同步上限 (1/N s)</span>
            <input
              type="number"
              inputMode="numeric"
              value={profile.body.flashSyncSpeedDenom}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    flashSyncSpeedDenom: Number(e.target.value) || 250,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>像元間距 (μm)</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.01"
              value={profile.body.pixelPitchUm}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    pixelPitchUm: Number(e.target.value) || 5.12,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>打雀純淨 ISO 上限</span>
            <input
              type="number"
              inputMode="numeric"
              step="100"
              value={profile.body.birdMaxCleanIso}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    birdMaxCleanIso: Number(e.target.value) || 6400,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>打雀緊急 ISO 上限</span>
            <input
              type="number"
              inputMode="numeric"
              step="100"
              value={profile.body.birdEmergencyIso}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    birdEmergencyIso: Number(e.target.value) || 12800,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>微距 ISO 上限</span>
            <input
              type="number"
              inputMode="numeric"
              step="100"
              value={profile.body.macroMaxCleanIso}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    macroMaxCleanIso: Number(e.target.value) || 800,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>日常 ISO 上限</span>
            <input
              type="number"
              inputMode="numeric"
              step="100"
              value={profile.body.travelMaxCleanIso}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    travelMaxCleanIso: Number(e.target.value) || 6400,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>手持穩定度係數</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.1"
              value={profile.body.handheldStabilityFactor}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  body: {
                    ...prev.body,
                    handheldStabilityFactor: Number(e.target.value) || 1.0,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>母鏡係數 k_host</span>
            <input
              type="number"
              inputMode="decimal"
              step="0.05"
              value={profile.optics.hostBellowsFactor}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  optics: {
                    ...prev.optics,
                    hostBellowsFactor: Number(e.target.value) || 0.9,
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>

          <label className="col-span-2 space-y-1">
            <span style={{ color: 'var(--ss-text-muted)' }}>
              近攝鏡繞射耦合係數 k_diopter（預設 0.12，避免 F/11 誤亮紅燈）
            </span>
            <input
              type="number"
              inputMode="decimal"
              step="0.02"
              value={profile.optics.diopterDiffractionFactor}
              onChange={(e) =>
                onUpdateProfile((prev) => ({
                  ...prev,
                  optics: {
                    ...prev.optics,
                    diopterDiffractionFactor: Number(e.target.value),
                  },
                }))
              }
              className="font-readout w-full rounded-lg border px-2.5 py-2 text-[14px]"
              style={{
                backgroundColor: 'var(--ss-surface-elev)',
                borderColor: 'var(--ss-border)',
                color: 'var(--ss-text)',
              }}
            />
          </label>
        </div>
      </section>

      {/* E. 雙機 JSON 備份與同步 */}
      <section className="hud-card space-y-3 p-3.5">
        <h2 className="text-[14px] font-bold">跨雙機（iOS / Android）JSON 備份同步</h2>
        <p className="text-[12px] leading-snug" style={{ color: 'var(--ss-text-muted)' }}>
          同時相容完整備份檔、Python 分析腳本直出 JSON、以及局部更新檔（自動補齊缺欄與數值防呆）。
        </p>

        <div className="grid grid-cols-2 gap-2">
          <button
            type="button"
            onClick={handleDownloadJson}
            className="hud-btn flex items-center justify-center gap-1.5 text-[13px] font-bold"
          >
            <DownloadSimple size={17} weight="bold" aria-hidden="true" />
            下載 JSON
          </button>

          <button
            type="button"
            onClick={handleCopyJson}
            className="hud-btn flex items-center justify-center gap-1.5 text-[13px] font-bold"
          >
            <Copy size={17} weight="bold" aria-hidden="true" />
            複製 JSON
          </button>

          <button
            type="button"
            onClick={() => fileInputRef.current?.click()}
            className="hud-btn col-span-2 flex items-center justify-center gap-1.5 text-[13px] font-bold"
          >
            <UploadSimple size={17} weight="bold" aria-hidden="true" />
            從檔案匯入 JSON（備份檔／分析腳本輸出）
          </button>
          <input
            ref={fileInputRef}
            type="file"
            accept=".json,application/json"
            className="hidden"
            onChange={handleFileChange}
          />
        </div>

        <div className="space-y-1.5">
          <textarea
            rows={3}
            value={pasteText}
            onChange={(e) => setPasteText(e.target.value)}
            placeholder="或直接貼上 JSON 文字同步…"
            aria-label="貼上 JSON 備份內容"
            className="font-readout w-full rounded-lg border px-2.5 py-2 text-[12px]"
            style={{
              backgroundColor: 'var(--ss-surface-elev)',
              borderColor: 'var(--ss-border)',
              color: 'var(--ss-text)',
            }}
          />
          <button
            type="button"
            onClick={handlePasteImport}
            className="hud-btn w-full text-[13px] font-bold"
          >
            貼上並匯入
          </button>
        </div>

        {!confirmReset ? (
          <button
            type="button"
            onClick={() => setConfirmReset(true)}
            className="hud-btn flex w-full items-center justify-center gap-1.5 text-[12px] font-semibold"
            style={{ color: 'var(--ss-danger)' }}
          >
            <ArrowCounterClockwise size={15} weight="bold" aria-hidden="true" />
            重設回 v1.1 預設值
          </button>
        ) : (
          <div
            className="flex items-center justify-between gap-2 rounded-lg border px-3 py-2"
            style={{
              backgroundColor: 'var(--ss-danger-soft)',
              borderColor: 'var(--ss-danger)',
            }}
          >
            <span className="text-[12px] font-bold" style={{ color: 'var(--ss-danger)' }}>
              確定覆蓋所有自訂校準？
            </span>
            <div className="flex gap-1.5">
              <button
                type="button"
                onClick={() => setConfirmReset(false)}
                className="rounded-md border px-2.5 py-1.5 text-[12px] font-semibold"
                style={{ borderColor: 'var(--ss-border)', backgroundColor: 'var(--ss-surface)' }}
              >
                取消
              </button>
              <button
                type="button"
                onClick={() => {
                  onResetProfile();
                  setConfirmReset(false);
                  showStatus(true, '已重設回 ShotSpec v1.1 預設值');
                }}
                className="rounded-md px-2.5 py-1.5 text-[12px] font-bold text-white"
                style={{ backgroundColor: 'var(--ss-danger)' }}
              >
                確定重設
              </button>
            </div>
          </div>
        )}
      </section>

      {/* F. 戶外實拍回饋紀錄 */}
      <section className="hud-card space-y-2.5 p-3.5">
        <div className="flex items-center justify-between">
          <h2 className="text-[14px] font-bold">戶外回饋紀錄（{feedback.length}）</h2>
          {feedback.length > 0 && (
            <button
              type="button"
              onClick={onClearFeedback}
              className="inline-flex items-center gap-1 rounded-md border px-2 py-1 text-[11px] font-semibold"
              style={{ borderColor: 'var(--ss-border)', color: 'var(--ss-text-muted)' }}
            >
              <Trash size={13} weight="bold" aria-hidden="true" />
              清空
            </button>
          )}
        </div>

        {pendingByRig.size > 0 && (
          <div className="space-y-1.5">
            {Array.from(pendingByRig.entries()).map(([rigKey, info]) => (
              <div
                key={rigKey}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-2 text-[12px]"
                style={{
                  backgroundColor: 'var(--ss-warn-soft)',
                  borderColor: 'var(--ss-warn)',
                }}
              >
                <span>
                  {profile.flash.rigBaselines[rigKey].label} · 未套用平均{' '}
                  <strong className="font-readout">
                    {info.avg > 0 ? '+' : ''}
                    {info.avg.toFixed(2)} EV
                  </strong>{' '}
                  ({info.count} 筆)
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (onApplyAverageFeedback(rigKey)) {
                      showStatus(true, '已將平均偏差併入個人偏移');
                    }
                  }}
                  className="shrink-0 rounded-md px-2.5 py-1 text-[11px] font-bold"
                  style={{ backgroundColor: 'var(--ss-accent)', color: 'var(--ss-on-accent)' }}
                >
                  一鍵合併
                </button>
              </div>
            ))}
          </div>
        )}

        {feedback.length === 0 ? (
          <p className="text-[12px]" style={{ color: 'var(--ss-text-muted)' }}>
            尚未有實拍回饋。於「拍攝計算」頁面底部點選亮度回饋即可累積紀錄。
          </p>
        ) : (
          <ul className="max-h-52 space-y-1.5 overflow-y-auto">
            {feedback.slice(0, 15).map((item) => (
              <li
                key={item.id}
                className="flex items-center justify-between gap-2 rounded-lg border px-2.5 py-1.5 text-[12px]"
                style={{ borderColor: 'var(--ss-border)', backgroundColor: 'var(--ss-surface-elev)' }}
              >
                <span className="truncate">{item.conditionSummary}</span>
                <span className="font-readout shrink-0 font-bold">
                  {item.biasEv > 0 ? '+' : ''}
                  {item.biasEv.toFixed(1)} EV {item.applied ? '· 已套' : ''}
                </span>
              </li>
            ))}
          </ul>
        )}
      </section>
    </div>
  );
}
