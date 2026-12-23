import type { CalibrationProfile } from '../types/calibration';

export const DEFAULT_CALIBRATION_PROFILE: CalibrationProfile = {
  schemaVersion: 1,
  updatedAt: '2026-12-23T19:55:00+08:00',
  notes: 'ShotSpec v1.1 預設推估基準（待實拍標定試相與舊相 EXIF 分析後更新）',
  body: {
    modelName: 'Sony A7 V',
    sensorWidthMm: 35.9,
    sensorHeightMm: 23.9,
    megapixels: 33.0,
    pixelPitchUm: 5.12,
    cocMm: 0.02,
    flashSyncSpeedDenom: 250,
    maxElectronicShutterDenom: 16000,
    maxMechanicalShutterDenom: 8000,
    electronicBurstFps: 30,
    mechanicalBurstFps: 10,
    diffractionCautionRatio: 5.75,
    diffractionDangerRatio: 6.85,
    birdMaxCleanIso: 6400,
    birdEmergencyIso: 12800,
    travelMaxCleanIso: 6400,
    macroMaxCleanIso: 800,
    handheldStabilityFactor: 1.0,
  },
  optics: {
    tamron90MinNominalF: 2.8,
    tamron90MaxNominalF: 16,
    hostBellowsFactor: 0.9,
    diopterDiffractionFactor: 0.12,
    dcr250MinMag: 0.75,
    dcr250MidMag: 1.28,
    dcr250MaxMag: 1.85,
    birdMinFAtMid: 5.6,
    birdMinFAtTele: 6.3,
    travelMinFAtWide: 2.8,
    travelMinFAtNormal: 4.5,
    travelMinFAtTele: 5.6,
  },
  flash: {
    modelName: 'Godox TT685II-S',
    minPowerStop: -7,
    recommendedZoomMm: 35,
    stackRecommendedFps: 5,
    reflectorScoopGainEv: 0.4,
    ledEvAt1to1Iso100: 11.0,
    // M 手動模式：深色吸光主體微加補光，亮白／強反光主體收斂防高光爆掉
    subjectReflectanceEv: {
      dark: 0.5,
      neutral: 0.0,
      bright: -0.5,
    },
    // 微距 TTL 補償：昆蟲微距四周常為暗空背景，TTL 預閃天生易拉亮過曝，故三檔皆採保守負補償保護高光
    ttlFecByReflectance: {
      dark: -1.0,
      neutral: -0.3,
      bright: -0.7,
    },
    rigBaselines: {
      macro_0_25x: {
        label: '90mm 遠距約 1:4',
        hostMag: 0.25,
        totalMag: 0.25,
        workingDistMm: 260,
        baseFlashEv: -3.0,
        personalBiasEv: 0,
      },
      macro_0_5x: {
        label: '90mm 半微距 1:2',
        hostMag: 0.5,
        totalMag: 0.5,
        workingDistMm: 155,
        baseFlashEv: -3.67,
        personalBiasEv: 0,
      },
      macro_1_0x: {
        label: '90mm 原生 1:1',
        hostMag: 1.0,
        totalMag: 1.0,
        workingDistMm: 82,
        baseFlashEv: -4.0,
        personalBiasEv: 0,
      },
      dcr_min: {
        // DCR-250 (+8D, f≈125mm) 接於無限遠對焦母鏡前端：實際物距約 118mm（遠於裸鏡 1:1 的 82mm）
        label: 'DCR-250 遠端（無限遠對焦）',
        hostMag: 0.0,
        totalMag: 0.75,
        workingDistMm: 118,
        baseFlashEv: -4.33,
        personalBiasEv: 0,
      },
      dcr_mid: {
        label: 'DCR-250 中段',
        hostMag: 0.5,
        totalMag: 1.28,
        workingDistMm: 67,
        baseFlashEv: -4.33,
        personalBiasEv: 0,
      },
      dcr_max: {
        label: 'DCR-250 極限（最近對焦）',
        hostMag: 1.0,
        totalMag: 1.85,
        workingDistMm: 45,
        baseFlashEv: -4.67,
        personalBiasEv: 0,
      },
    },
  },
};

export function cloneDefaultProfile(): CalibrationProfile {
  return JSON.parse(JSON.stringify(DEFAULT_CALIBRATION_PROFILE)) as CalibrationProfile;
}
