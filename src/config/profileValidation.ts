import { cloneDefaultProfile } from './defaultCalibration';
import type {
  CalibrationProfile,
  FieldFeedbackEntry,
  FlashZoomMm,
  RigKey,
  SubjectReflectance,
} from '../types/calibration';

export const RIG_KEYS: RigKey[] = [
  'macro_0_25x',
  'macro_0_5x',
  'macro_1_0x',
  'dcr_min',
  'dcr_mid',
  'dcr_max',
];

const REFLECTANCE_KEYS: SubjectReflectance[] = ['dark', 'neutral', 'bright'];

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function clampNum(value: unknown, fallback: number, min: number, max: number): number {
  if (typeof value !== 'number' || !Number.isFinite(value)) return fallback;
  return Math.min(max, Math.max(min, value));
}

function pickZoom(value: unknown, fallback: FlashZoomMm): FlashZoomMm {
  if (value === 28 || value === 35 || value === 50) return value;
  return fallback;
}

function sanitizeString(value: unknown, fallback: string, maxLen = 240): string {
  if (typeof value !== 'string') return fallback;
  const trimmed = value.trim();
  return trimmed ? trimmed.slice(0, maxLen) : fallback;
}

/**
 * 將完整或局部設定檔物件安全地合併並夾限至合法的 CalibrationProfile（Schema v1），
 * 防止缺欄、NaN、Infinity 或負數／零分母污染物理引擎。
 */
export function sanitizeProfile(
  candidate: unknown,
  base: CalibrationProfile = cloneDefaultProfile(),
): CalibrationProfile {
  const safeBase = cloneDefaultProfile();
  const seed = isRecord(base) ? base : safeBase;
  if (!isRecord(candidate)) {
    return JSON.parse(JSON.stringify(seed)) as CalibrationProfile;
  }

  const cBody = isRecord(candidate.body) ? candidate.body : {};
  const cOptics = isRecord(candidate.optics) ? candidate.optics : {};
  const cFlash = isRecord(candidate.flash) ? candidate.flash : {};
  const cSubjectEv = isRecord(cFlash.subjectReflectanceEv) ? cFlash.subjectReflectanceEv : {};
  const cTtlFec = isRecord(cFlash.ttlFecByReflectance) ? cFlash.ttlFecByReflectance : {};
  const cRigs = isRecord(cFlash.rigBaselines) ? cFlash.rigBaselines : {};

  const sensorWidthMm = clampNum(cBody.sensorWidthMm, seed.body.sensorWidthMm, 10, 80);
  const sensorHeightMm = clampNum(cBody.sensorHeightMm, seed.body.sensorHeightMm, 8, 60);
  const diffractionCautionRatio = clampNum(
    cBody.diffractionCautionRatio,
    seed.body.diffractionCautionRatio,
    2.5,
    12,
  );
  const diffractionDangerRatio = Math.max(
    Math.round((diffractionCautionRatio + 0.3) * 100) / 100,
    clampNum(cBody.diffractionDangerRatio, seed.body.diffractionDangerRatio, 3.5, 16),
  );
  const birdMaxCleanIso = clampNum(cBody.birdMaxCleanIso, seed.body.birdMaxCleanIso, 400, 51200);
  const birdEmergencyIso = Math.max(
    birdMaxCleanIso,
    clampNum(cBody.birdEmergencyIso, seed.body.birdEmergencyIso, 800, 51200),
  );

  const birdMinFAtMid = clampNum(cOptics.birdMinFAtMid, seed.optics.birdMinFAtMid, 2.8, 11);
  const birdMinFAtTele = Math.max(
    birdMinFAtMid,
    clampNum(cOptics.birdMinFAtTele, seed.optics.birdMinFAtTele, 2.8, 11),
  );
  const travelMinFAtWide = clampNum(
    cOptics.travelMinFAtWide,
    seed.optics.travelMinFAtWide,
    1.4,
    11,
  );
  const travelMinFAtNormal = Math.max(
    travelMinFAtWide,
    clampNum(cOptics.travelMinFAtNormal, seed.optics.travelMinFAtNormal, 1.4, 11),
  );
  const travelMinFAtTele = Math.max(
    travelMinFAtNormal,
    clampNum(cOptics.travelMinFAtTele, seed.optics.travelMinFAtTele, 1.4, 11),
  );

  const dcrMinRaw = clampNum(cOptics.dcr250MinMag, seed.optics.dcr250MinMag, 0.3, 4.0);
  const dcrMaxRaw = clampNum(cOptics.dcr250MaxMag, seed.optics.dcr250MaxMag, 0.5, 6.0);
  const dcr250MinMag = Math.min(dcrMinRaw, dcrMaxRaw);
  const dcr250MaxMag = Math.max(dcrMinRaw, dcrMaxRaw);
  const dcr250MidMag = clampNum(
    cOptics.dcr250MidMag,
    Math.round(((dcr250MinMag + dcr250MaxMag) / 2) * 100) / 100,
    dcr250MinMag,
    dcr250MaxMag,
  );

  const tamron90MinNominalF = clampNum(
    cOptics.tamron90MinNominalF,
    seed.optics.tamron90MinNominalF,
    1.4,
    8,
  );
  const tamron90MaxNominalF = clampNum(
    cOptics.tamron90MaxNominalF,
    seed.optics.tamron90MaxNominalF,
    Math.max(tamron90MinNominalF, 8),
    32,
  );

  const subjectReflectanceEv = { ...seed.flash.subjectReflectanceEv };
  const ttlFecByReflectance = { ...seed.flash.ttlFecByReflectance };
  for (const rk of REFLECTANCE_KEYS) {
    subjectReflectanceEv[rk] = clampNum(
      cSubjectEv[rk],
      seed.flash.subjectReflectanceEv[rk],
      -3.0,
      3.0,
    );
    ttlFecByReflectance[rk] = clampNum(
      cTtlFec[rk],
      seed.flash.ttlFecByReflectance[rk],
      -3.0,
      3.0,
    );
  }

  const rigBaselines = { ...seed.flash.rigBaselines };
  for (const key of RIG_KEYS) {
    const baseRig = seed.flash.rigBaselines[key];
    const cRig = isRecord(cRigs[key]) ? cRigs[key] : {};
    rigBaselines[key] = {
      label: sanitizeString(cRig.label, baseRig.label, 60),
      hostMag: clampNum(cRig.hostMag, baseRig.hostMag, 0, 2.0),
      totalMag: clampNum(cRig.totalMag, baseRig.totalMag, 0.1, 6.0),
      workingDistMm: clampNum(cRig.workingDistMm, baseRig.workingDistMm, 15, 600),
      baseFlashEv: clampNum(cRig.baseFlashEv, baseRig.baseFlashEv, -7.0, 0.0),
      personalBiasEv: clampNum(cRig.personalBiasEv, baseRig.personalBiasEv, -4.0, 4.0),
    };
  }

  // 強制同步 DCR-250 光學倍率與 rigBaselines.totalMag，避免兩處數值分叉
  rigBaselines.dcr_min.totalMag = dcr250MinMag;
  rigBaselines.dcr_mid.totalMag = dcr250MidMag;
  rigBaselines.dcr_max.totalMag = dcr250MaxMag;

  return {
    schemaVersion: 1,
    updatedAt: sanitizeString(candidate.updatedAt, new Date().toISOString(), 64),
    notes: sanitizeString(candidate.notes, seed.notes, 320),
    body: {
      modelName: sanitizeString(cBody.modelName, seed.body.modelName, 40),
      sensorWidthMm,
      sensorHeightMm,
      megapixels: clampNum(cBody.megapixels, seed.body.megapixels, 4, 200),
      pixelPitchUm: clampNum(cBody.pixelPitchUm, seed.body.pixelPitchUm, 1.0, 15.0),
      cocMm: clampNum(cBody.cocMm, seed.body.cocMm, 0.005, 0.05),
      flashSyncSpeedDenom: Math.round(
        clampNum(cBody.flashSyncSpeedDenom, seed.body.flashSyncSpeedDenom, 60, 8000),
      ),
      maxElectronicShutterDenom: Math.round(
        clampNum(cBody.maxElectronicShutterDenom, seed.body.maxElectronicShutterDenom, 1000, 64000),
      ),
      maxMechanicalShutterDenom: Math.round(
        clampNum(cBody.maxMechanicalShutterDenom, seed.body.maxMechanicalShutterDenom, 1000, 16000),
      ),
      electronicBurstFps: Math.round(
        clampNum(cBody.electronicBurstFps, seed.body.electronicBurstFps, 1, 120),
      ),
      mechanicalBurstFps: Math.round(
        clampNum(cBody.mechanicalBurstFps, seed.body.mechanicalBurstFps, 1, 30),
      ),
      diffractionCautionRatio,
      diffractionDangerRatio,
      birdMaxCleanIso: Math.round(birdMaxCleanIso),
      birdEmergencyIso: Math.round(birdEmergencyIso),
      travelMaxCleanIso: Math.round(
        clampNum(cBody.travelMaxCleanIso, seed.body.travelMaxCleanIso, 400, 51200),
      ),
      macroMaxCleanIso: Math.round(
        clampNum(cBody.macroMaxCleanIso, seed.body.macroMaxCleanIso, 100, 6400),
      ),
      handheldStabilityFactor:
        Math.round(
          clampNum(cBody.handheldStabilityFactor, seed.body.handheldStabilityFactor, 0.5, 2.0) *
            100,
        ) / 100,
    },
    optics: {
      tamron90MinNominalF,
      tamron90MaxNominalF,
      hostBellowsFactor: clampNum(
        cOptics.hostBellowsFactor,
        seed.optics.hostBellowsFactor,
        0.1,
        1.5,
      ),
      diopterDiffractionFactor: clampNum(
        cOptics.diopterDiffractionFactor,
        seed.optics.diopterDiffractionFactor,
        0,
        1.0,
      ),
      dcr250MinMag,
      dcr250MidMag,
      dcr250MaxMag,
      birdMinFAtMid,
      birdMinFAtTele,
      travelMinFAtWide,
      travelMinFAtNormal,
      travelMinFAtTele,
    },
    flash: {
      modelName: sanitizeString(cFlash.modelName, seed.flash.modelName, 40),
      minPowerStop: Math.round(clampNum(cFlash.minPowerStop, seed.flash.minPowerStop, -9, -3)),
      recommendedZoomMm: pickZoom(cFlash.recommendedZoomMm, seed.flash.recommendedZoomMm),
      stackRecommendedFps: Math.round(
        clampNum(cFlash.stackRecommendedFps, seed.flash.stackRecommendedFps, 1, 15),
      ),
      reflectorScoopGainEv:
        Math.round(
          clampNum(cFlash.reflectorScoopGainEv, seed.flash.reflectorScoopGainEv, -1.0, 2.0) * 100,
        ) / 100,
      ledEvAt1to1Iso100:
        Math.round(
          clampNum(cFlash.ledEvAt1to1Iso100, seed.flash.ledEvAt1to1Iso100, 4.0, 16.0) * 100,
        ) / 100,
      subjectReflectanceEv,
      ttlFecByReflectance,
      rigBaselines,
    },
  };
}

function isValidFeedbackEntry(value: unknown): value is FieldFeedbackEntry {
  if (!isRecord(value)) return false;
  return (
    typeof value.id === 'string' &&
    typeof value.timestamp === 'string' &&
    typeof value.conditionSummary === 'string' &&
    typeof value.biasEv === 'number' &&
    Number.isFinite(value.biasEv)
  );
}

export type ImportParseResult =
  | {
      ok: true;
      mode: 'full' | 'patch';
      isAnalyzerOutput: boolean;
      profile: CalibrationProfile;
      feedback?: FieldFeedbackEntry[];
      message: string;
    }
  | {
      ok: false;
      message: string;
    };

/**
 * 解析並淨化匯入文字，支援三種格式：
 * 1. 完整手機備份 JSON（ShotSpecBackupPayload，含 profile + feedback）
 * 2. 純 CalibrationProfile JSON（Python 腳本或手動精簡版）
 * 3. 局部更新 Patch JSON（含 body / optics / flash 或 suggested_base_flash_ev）
 */
export function parseAndSanitizeImport(
  rawText: string,
  baseProfile: CalibrationProfile,
): ImportParseResult {
  let parsed: unknown;
  try {
    parsed = JSON.parse(rawText);
  } catch {
    return { ok: false, message: 'JSON 解析失敗，請確認內容完整未截斷' };
  }
  if (!isRecord(parsed)) {
    return { ok: false, message: 'JSON 格式不正確（根層必須是物件）' };
  }

  // 若為舊版 Python 分析腳本的 suggested_base_flash_ev 簡報格式，仍兼容自動轉譯套用
  if (isRecord(parsed.suggested_base_flash_ev) && !isRecord(parsed.profile)) {
    const mergedRigs: Record<string, { baseFlashEv: number }> = {};
    let count = 0;
    for (const key of RIG_KEYS) {
      const val = parsed.suggested_base_flash_ev[key];
      if (typeof val === 'number' && Number.isFinite(val)) {
        mergedRigs[key] = { baseFlashEv: val };
        count += 1;
      }
    }
    if (count === 0) {
      return { ok: false, message: '找不到可用的校準數值欄位' };
    }
    const profile = sanitizeProfile(
      {
        schemaVersion: 1,
        notes: '已由 suggested_base_flash_ev 簡報檔匯入更新',
        flash: { rigBaselines: mergedRigs },
      },
      baseProfile,
    );
    return {
      ok: true,
      mode: 'patch',
      isAnalyzerOutput: true,
      profile,
      message: `已局部匯入 ${count} 組微距閃燈基準`,
    };
  }

  const candidateProfile = isRecord(parsed.profile) ? parsed.profile : parsed;
  if (
    candidateProfile.schemaVersion !== undefined &&
    candidateProfile.schemaVersion !== 1
  ) {
    return {
      ok: false,
      message: `不支援的校準檔版本 schemaVersion: ${String(candidateProfile.schemaVersion)}（僅支援 v1）`,
    };
  }

  const hasRecognizedSection =
    isRecord(candidateProfile.body) ||
    isRecord(candidateProfile.optics) ||
    isRecord(candidateProfile.flash);

  if (!hasRecognizedSection) {
    return {
      ok: false,
      message: '找不到有效的 ShotSpec 校準區塊（需要 body / optics / flash 至少其一）',
    };
  }

  const isFull =
    isRecord(candidateProfile.body) &&
    isRecord(candidateProfile.optics) &&
    isRecord(candidateProfile.flash) &&
    isRecord(candidateProfile.flash.rigBaselines);

  const sanitized = sanitizeProfile(candidateProfile, baseProfile);
  const isAnalyzerOutput = isRecord(parsed.analysisSummary);
  const feedback = Array.isArray(parsed.feedback)
    ? parsed.feedback.filter(isValidFeedbackEntry)
    : undefined;

  return {
    ok: true,
    mode: isFull ? 'full' : 'patch',
    isAnalyzerOutput,
    profile: sanitized,
    feedback,
    message: isFull
      ? `已完整匯入校準檔（${sanitized.body.modelName} · Zoom ${sanitized.flash.recommendedZoomMm}mm）`
      : '已安全合併局部校準更新（缺漏欄位已保留原設定）',
  };
}
