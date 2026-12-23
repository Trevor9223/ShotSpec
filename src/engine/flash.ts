import type { CalibrationProfile, SubjectReflectance } from '../types/calibration';
import { computeCameraEv100 } from './optics';

export interface QuantizedFlashPower {
  powerEv: number;
  label: string;
  clamped: 'none' | 'over' | 'under';
  recycleTier: 'stackSafe' | 'aaShortBurst' | 'singleOnly' | 'slow';
  recycleTag: string;
  flashDurationHint: string;
}

/** 10W LED 燈體相對鏡頭前組的典型偏軸高度（mm），用於修正極近距離下的平方反比飽和 */
const LED_OFF_AXIS_MM = 45;
const LED_REF_DIST_MM = 82;

/**
 * 將閃燈 EV（0 = 1/1、-1 = 1/2、...、-7 = 1/128）量化為神牛 TT685II-S 螢幕一致的 1/3 檔讀數，
 * 並以 TT685II-S（4 粒 AA 電池）真實連拍能力統一分級回電狀態。
 */
export function quantizeGodoxPower(
  targetEv: number,
  minPowerStop = -7,
): QuantizedFlashPower {
  let clamped: 'none' | 'over' | 'under' = 'none';
  let safeEv = targetEv;
  if (safeEv > 0.001) {
    safeEv = 0;
    clamped = 'over';
  } else if (safeEv < minPowerStop - 0.001) {
    safeEv = minPowerStop;
    clamped = 'under';
  }

  const roundedThirds = Math.round(safeEv * 3);
  const quantizedEv = roundedThirds / 3;

  const baseStop = Math.floor(roundedThirds / 3);
  const remainderThirds = roundedThirds - baseStop * 3;
  const denom = Math.round(Math.pow(2, -baseStop));

  let label = denom <= 1 ? '1/1' : `1/${denom}`;
  if (remainderThirds === 1) {
    label = `${label} +0.3`;
  } else if (remainderThirds === 2) {
    label = `${label} +0.7`;
  }

  // 全局統一回電分級（對齊 AA 電 TT685II-S 實測節奏）
  let recycleTier: QuantizedFlashPower['recycleTier'] = 'stackSafe';
  let recycleTag = '回電極快（AA 電穩打 10–15 張疊片）';
  let flashDurationHint = '閃光凝結 ≈ 1/10,000s+';

  if (quantizedEv > -2.33) {
    recycleTier = 'slow';
    recycleTag = '回電慢（約 1.0–2.6s，防過熱）';
    flashDurationHint = '閃光較長（約 1/300–1/1,200s）';
  } else if (quantizedEv > -4.0) {
    recycleTier = 'singleOnly';
    recycleTag = '回電中等（僅適合單張節奏）';
    flashDurationHint = '閃光凝結 ≈ 1/2,000–1/4,000s';
  } else if (quantizedEv > -5.0) {
    recycleTier = 'aaShortBurst';
    recycleTag = '回電快（AA 電短連拍 5–8 張）';
    flashDurationHint = '閃光凝結 ≈ 1/5,000–1/8,000s';
  }

  return {
    powerEv: quantizedEv,
    label,
    clamped,
    recycleTier,
    recycleTag,
    flashDurationHint,
  };
}

export function formatEvSigned(ev: number): string {
  const rounded = Math.round(ev * 10) / 10;
  if (Math.abs(rounded) < 0.05) return '0.0 EV';
  return rounded > 0 ? `+${rounded.toFixed(1)} EV` : `${rounded.toFixed(1)} EV`;
}

/**
 * 計算微距閃燈所需 EV（相對於參考基準：ISO 200、標稱 F/8、反光兜 ON、中性主體）
 */
export function computeMacroFlashTargetEv(params: {
  baseFlashEv: number;
  personalBiasEv: number;
  nominalF: number;
  iso: number;
  scoopOn: boolean;
  reflectance: SubjectReflectance;
  profile: CalibrationProfile;
}): number {
  const { baseFlashEv, personalBiasEv, nominalF, iso, scoopOn, reflectance, profile } =
    params;
  const apertureDeltaEv = 2 * Math.log2(nominalF / 8);
  const isoDeltaEv = Math.log2(iso / 200);
  const scoopDeltaEv = scoopOn ? 0 : profile.flash.reflectorScoopGainEv;
  const reflectanceDeltaEv = profile.flash.subjectReflectanceEv[reflectance];
  return (
    baseFlashEv +
    personalBiasEv +
    apertureDeltaEv -
    isoDeltaEv +
    scoopDeltaEv +
    reflectanceDeltaEv
  );
}

/**
 * 10W LED 輔助對焦燈滲光與鬼影檢測：
 * 採用偏軸幾何距離修正（燈珠位於馬蹄罩上方約 45mm 偏軸處，避免貼近時照度無限發散），
 * 並以實際工作距對比相機等效曝光 EV100，確保距離越近風險單調上升且符合實拍。
 */
export function evaluateLedLeakage(params: {
  ledOn: boolean;
  workingDistMm: number;
  effectiveF: number;
  shutterDenom: number;
  iso: number;
  ledEvAt1to1Iso100: number;
}): {
  ledEv100: number;
  cameraEv100: number;
  gapEv: number;
  risk: 'none' | 'mild' | 'high';
} {
  const { ledOn, workingDistMm, effectiveF, shutterDenom, iso, ledEvAt1to1Iso100 } =
    params;
  const safeDist = Math.max(20, workingDistMm);
  const refDistSq = LED_REF_DIST_MM * LED_REF_DIST_MM + LED_OFF_AXIS_MM * LED_OFF_AXIS_MM;
  const actualDistSq = safeDist * safeDist + LED_OFF_AXIS_MM * LED_OFF_AXIS_MM;
  const ledEv100 = ledEvAt1to1Iso100 + Math.log2(refDistSq / actualDistSq);
  const cameraEv100 = computeCameraEv100(effectiveF, shutterDenom, iso);
  const gapEv = cameraEv100 - ledEv100;

  if (!ledOn) {
    return { ledEv100, cameraEv100, gapEv, risk: 'none' };
  }
  if (gapEv < 1.3) {
    return { ledEv100, cameraEv100, gapEv, risk: 'high' };
  }
  if (gapEv < 2.5) {
    return { ledEv100, cameraEv100, gapEv, risk: 'mild' };
  }
  return { ledEv100, cameraEv100, gapEv, risk: 'none' };
}
