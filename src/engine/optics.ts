import type { BodyConfig, DiffractionStatus, OpticsConfig } from '../types/calibration';

/** Sony A7 V 標準 1/3 檔光圈刻度 */
export const APERTURE_STOPS_THIRD = [
  2.8, 3.2, 3.5, 4, 4.5, 5, 5.6, 6.3, 7.1, 8, 9, 10, 11, 13, 14, 16, 18, 20, 22,
] as const;

/** Sony A7 V 標準 1/3 檔快門分母（對應 1/N 秒） */
export const SHUTTER_DENOMS_THIRD = [
  15, 20, 25, 30, 40, 50, 60, 80, 100, 125, 160, 200, 250, 320, 400, 500, 640, 800,
  1000, 1250, 1600, 2000, 2500, 3200, 4000, 5000, 6400, 8000, 10000, 12500, 16000,
] as const;

/** Sony A7 V 完整 1/3 檔原生 ISO（100–51200） */
export const ISO_STOPS_THIRD = [
  100, 125, 160, 200, 250, 320, 400, 500, 640, 800, 1000, 1250, 1600, 2000, 2500,
  3200, 4000, 5000, 6400, 8000, 10000, 12800, 16000, 20000, 25600, 32000, 40000, 51200,
] as const;

const AIRY_FACTOR_UM = 2.44 * 0.55; // 550nm 綠光基準 => 1.342 μm per F-number

export function snapAperture(value: number, minF = 2.8, maxF = 16): number {
  const clamped = Math.min(maxF, Math.max(minF, value));
  let best = minF;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const stop of APERTURE_STOPS_THIRD) {
    if (stop < minF - 0.01 || stop > maxF + 0.01) continue;
    const diff = Math.abs(Math.log2(stop / clamped));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = stop;
    }
  }
  return best;
}

export function stepAperture(
  current: number,
  deltaSteps: number,
  minF = 2.8,
  maxF = 16,
): number {
  const allowed = APERTURE_STOPS_THIRD.filter(
    (stop) => stop >= minF - 0.01 && stop <= maxF + 0.01,
  );
  if (allowed.length === 0) return current;
  let idx = 0;
  let bestDiff = Number.POSITIVE_INFINITY;
  allowed.forEach((stop, i) => {
    const diff = Math.abs(stop - current);
    if (diff < bestDiff) {
      bestDiff = diff;
      idx = i;
    }
  });
  const nextIdx = Math.min(allowed.length - 1, Math.max(0, idx + Math.round(deltaSteps)));
  return allowed[nextIdx] ?? current;
}

export function snapShutterDenom(denom: number, maxDenom = 16000): number {
  const capped = Math.min(maxDenom, Math.max(15, denom));
  let best: number = SHUTTER_DENOMS_THIRD[0];
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const d of SHUTTER_DENOMS_THIRD) {
    if (d > maxDenom) break;
    const diff = Math.abs(Math.log2(d / capped));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = d;
    }
  }
  return best;
}

export function snapIso(iso: number, minIso = 100, maxIso = 51200): number {
  const clamped = Math.min(maxIso, Math.max(minIso, iso));
  let best: number = minIso;
  let bestDiff = Number.POSITIVE_INFINITY;
  for (const s of ISO_STOPS_THIRD) {
    if (s < minIso || s > maxIso) continue;
    const diff = Math.abs(Math.log2(s / clamped));
    if (diff < bestDiff) {
      bestDiff = diff;
      best = s;
    }
  }
  return best;
}

export function formatAperture(f: number): string {
  return Number.isInteger(f) ? `F/${f}` : `F/${f.toFixed(1)}`;
}

export function formatShutter(denom: number): string {
  return `1/${Math.round(denom)}s`;
}

/**
 * 解耦式微距有效光圈計算：
 * - 母鏡對焦伸展（hostMag）決定實際皮腔／內對焦有效光圈變化（Tamron 90mm F072 係數約 0.90）
 * - Raynox DCR-250 裝於光圈葉片前方，不會造成額外鏡後光損，僅透過極小 diopterDiffractionFactor 反映鏡組像差耦合，
 *   避免把 90mm + DCR-250 @ F/11 誤算成延伸筒的 F/31 而過早亮紅燈。
 */
export function computeEffectiveAperture(
  nominalF: number,
  hostMag: number,
  totalMag: number,
  optics: Pick<OpticsConfig, 'hostBellowsFactor' | 'diopterDiffractionFactor'>,
): number {
  const diopterGainMag = Math.max(0, totalMag - hostMag);
  const multiplier =
    1 +
    optics.hostBellowsFactor * Math.max(0, hostMag) +
    optics.diopterDiffractionFactor * diopterGainMag;
  return nominalF * multiplier;
}

export function evaluateDiffraction(
  effectiveF: number,
  body: Pick<BodyConfig, 'pixelPitchUm' | 'diffractionCautionRatio' | 'diffractionDangerRatio'>,
): {
  airyDiskUm: number;
  airyToPitchRatio: number;
  status: DiffractionStatus;
} {
  const airyDiskUm = AIRY_FACTOR_UM * effectiveF;
  const airyToPitchRatio = airyDiskUm / body.pixelPitchUm;
  let status: DiffractionStatus = 'optimal';
  if (airyToPitchRatio >= body.diffractionDangerRatio) {
    status = 'danger';
  } else if (airyToPitchRatio >= body.diffractionCautionRatio) {
    status = 'caution';
  }
  return { airyDiskUm, airyToPitchRatio, status };
}

/**
 * 高倍率物方景深估算（mm）
 * DoF ≈ 2 * c * N_eff / M_total^2
 */
export function estimateMacroDofMm(
  effectiveF: number,
  totalMag: number,
  cocMm: number,
): number {
  const safeMag = Math.max(0.1, totalMag);
  return (2 * cocMm * effectiveF) / (safeMag * safeMag);
}

/**
 * 透過拍攝普通毫米間尺的橫向可視寬度，精準反算真實放大倍率：
 * M = sensorWidthMm / rulerWidthMm
 */
export function computeMagnificationFromRulerMm(
  rulerWidthMm: number,
  sensorWidthMm: number,
): number {
  if (!Number.isFinite(rulerWidthMm) || rulerWidthMm <= 0) return 0;
  return sensorWidthMm / rulerWidthMm;
}

/**
 * 依感光元件尺寸與像素數估算理論像元間距（μm），供設定頁對照參考
 */
export function estimatePixelPitchUm(
  sensorWidthMm: number,
  sensorHeightMm: number,
  megapixels: number,
): number {
  if (sensorWidthMm <= 0 || sensorHeightMm <= 0 || megapixels <= 0) return 0;
  const areaMm2 = sensorWidthMm * sensorHeightMm;
  return Math.sqrt((areaMm2 * 1_000_000) / (megapixels * 1_000_000));
}

/**
 * 計算相機當前光圈、快門、ISO 對應的等效環境曝光 EV（換算至 ISO 100 基準）
 */
export function computeCameraEv100(
  effectiveF: number,
  shutterDenom: number,
  iso: number,
): number {
  const ev = Math.log2(effectiveF * effectiveF * shutterDenom);
  return ev - Math.log2(Math.max(50, iso) / 100);
}
