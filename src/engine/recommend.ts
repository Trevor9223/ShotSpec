import type {
  BackgroundMood,
  BirdInputs,
  CalibrationProfile,
  CompassHint,
  DcrInputs,
  MacroAmbientLight,
  MacroCaptureMode,
  MacroInputs,
  RigKey,
  ShotRecommendation,
  SubjectReflectance,
  TelemetryAlert,
  TravelInputs,
} from '../types/calibration';
import {
  computeCameraEv100,
  computeEffectiveAperture,
  estimateMacroDofMm,
  evaluateDiffraction,
  formatAperture,
  formatShutter,
  snapAperture,
  snapIso,
  snapShutterDenom,
  stepAperture,
} from './optics';
import {
  computeMacroFlashTargetEv,
  evaluateLedLeakage,
  formatEvSigned,
  quantizeGodoxPower,
} from './flash';

const BIRD_AMBIENT_EV100 = {
  sunny: 14.5,
  overcast: 11.8,
  dim: 9.2,
} as const;

/** 微距現場環境光亮度（ISO 100 基準） */
const MACRO_SCENE_EV100: Record<MacroAmbientLight, number> = {
  sunny: 14.2,
  shaded: 10.8,
  dark: 6.5,
};

/** 相對於現場環境光的目標背景壓暗檔位 */
const BACKGROUND_UNDEREXPOSE_TARGET_EV: Record<BackgroundMood, number> = {
  black: 3.0,
  balanced: 1.2,
  ambient: 0.4,
};

const TRAVEL_AMBIENT_EV100 = {
  sunny: 14.2,
  indoor: 8.0,
  night: 5.5,
} as const;

export function recommendBird(
  inputs: BirdInputs,
  profile: CalibrationProfile,
): ShotRecommendation {
  const { body, optics } = profile;
  const stability = Math.max(0.5, Math.min(2.0, body.handheldStabilityFactor));
  const minF =
    inputs.focalBand === 'mid' ? optics.birdMinFAtMid : optics.birdMinFAtTele;

  // 晴天且畫質優先時微縮 1/3 檔提升銳度，否則全開吃進最大光量
  const aperture =
    inputs.light === 'sunny' && inputs.priority === 'clean'
      ? snapAperture(minF * Math.pow(2, 1 / 6), minF, 11)
      : minF;

  let baseShutter = 500;
  if (inputs.action === 'perched') {
    baseShutter = inputs.focalBand === 'mid' ? 250 : 500;
  } else if (inputs.action === 'active') {
    baseShutter = inputs.focalBand === 'mid' ? 800 : 1250;
  } else {
    baseShutter = inputs.focalBand === 'mid' ? 2000 : 2500;
  }

  if (inputs.priority === 'freeze') {
    baseShutter *= inputs.action === 'flight' ? 1.25 : 1.5;
  } else if (inputs.light === 'dim' && inputs.action === 'perched') {
    baseShutter /= 1.3;
  }

  const adjustedShutter =
    inputs.action === 'flight' ? baseShutter : baseShutter / stability;
  let shutterDenom = snapShutterDenom(adjustedShutter, body.maxElectronicShutterDenom);

  const ambientEv = BIRD_AMBIENT_EV100[inputs.light];
  let rawIso = 100 * Math.pow(2, Math.log2(aperture * aperture * shutterDenom) - ambientEv);

  // M + Auto ISO 防過曝：若晴天大光圈下 ISO 100 仍過曝，自動拉快建議手動快門
  let bumpedForOverexposure = false;
  if (rawIso < 98) {
    const neededShutterDenom = Math.pow(2, ambientEv) / (aperture * aperture);
    const higherDenom = snapShutterDenom(neededShutterDenom, body.maxElectronicShutterDenom);
    if (higherDenom > shutterDenom) {
      shutterDenom = higherDenom;
      bumpedForOverexposure = true;
      rawIso = 100 * Math.pow(2, Math.log2(aperture * aperture * shutterDenom) - ambientEv);
    }
  }

  const isoNumeric = snapIso(rawIso, 100, 51200);
  const isoCap =
    inputs.light === 'dim' || inputs.priority === 'freeze'
      ? body.birdEmergencyIso
      : body.birdMaxCleanIso;

  const alerts: TelemetryAlert[] = [];
  if (bumpedForOverexposure) {
    alerts.push({
      id: 'bird-bright-shutter-bump',
      severity: 'info',
      title: `強光防過曝：已自動拉快快門至 ${formatShutter(shutterDenom)}`,
      detail: `原本安全快門在 ISO 100 下會過曝，提高快門同時帶來更銳利的羽毛凝結效果。`,
    });
  }
  if (isoNumeric > body.birdEmergencyIso) {
    alerts.push({
      id: 'bird-iso-extreme',
      severity: 'danger',
      title: `預估 ISO ${isoNumeric} 已超出緊急上限`,
      detail:
        inputs.action === 'perched'
          ? `建議將快門放慢至 1/${Math.round(shutterDenom / 2)}s 連拍多張挑銳利照，保留羽毛層次。`
          : '弱光高速飛版雜訊偏高，後製建議配合 AI 降噪；若雀鳥停棲請立即切回停棲檔。',
    });
  } else if (isoNumeric > body.birdMaxCleanIso) {
    alerts.push({
      id: 'bird-iso-high',
      severity: 'caution',
      title: `預估 ISO ${isoNumeric} 進入高感區`,
      detail: `已高於你設定的日常純淨上限 ISO ${body.birdMaxCleanIso}，曝光寧可向右貼一點（+0.3 EV）避免暗部提亮起噪。`,
    });
  }

  // FE 200-600mm G OSS 防震模式匹配：Mode 2 為單向橫搖追拍專用，枝頭跳動建議 Mode 1 / 3
  const ossMode =
    inputs.action === 'flight'
      ? 'OSS Mode 3（橫向追飛切 Mode 2）'
      : inputs.action === 'active'
        ? 'OSS Mode 1 / 3'
        : 'OSS Mode 1';
  const ecLabel = inputs.light === 'sunny' ? '-0.3 EV' : '+0.3 EV';

  const compass: CompassHint[] = [
    {
      trigger: '白色羽毛高光爆掉',
      action: '曝光補償調至 -0.7 至 -1.0 EV（逆光天空則 +0.7 至 +1.3 EV）',
    },
    {
      trigger: '飛鳥急起飛來不及轉盤',
      action: `維持電子快門 ${body.electronicBurstFps}fps + 預拍 Pre-Capture，直接切回轉盤 1`,
    },
    {
      trigger: '林下 ISO 飆高畫面發糊',
      action:
        inputs.focalBand === 'tele'
          ? `先退焦至 400mm 左右穩住呼吸，停棲時改用 ${formatShutter(Math.max(160, shutterDenom / 2))} 連拍挑張`
          : `確認光圈已全開至 ${formatAperture(minF)}，並將 Auto ISO 上限鎖在 ${body.birdEmergencyIso}`,
    },
  ];

  return {
    mode: 'bird',
    cameraMode: 'M + Auto ISO',
    aperture,
    apertureLabel: formatAperture(aperture),
    shutterDenom,
    shutterLabel: formatShutter(shutterDenom),
    shutterRole: 'manual',
    isoLabel: `≈ ${isoNumeric}`,
    isoNumeric,
    isoCapLabel: `Auto ISO 100–${isoCap}`,
    ecLabel,
    shutterType: 'electronic',
    shutterTypeLabel: `電子快門 ${body.electronicBurstFps}fps`,
    statusChips: [
      `電子快門 ${body.electronicBurstFps}fps`,
      '預拍 Pre-Capture',
      '鳥眼辨識 AF-C',
      ossMode,
    ],
    alerts,
    compass,
    conditionSummary: `200-600 · ${inputs.action} · ${inputs.focalBand} · ${inputs.light}`,
    canStepAperture: false,
  };
}

/**
 * 聯立求解微距「現場環境光 × 背景目標」最佳快門與 ISO：
 * 嚴格限制快門 ≤ flashSyncSpeedDenom 且 ISO ≤ body.macroMaxCleanIso，
 * 避免烈日留景過曝與暗林留景誤報。
 */
function solveMacroAmbientExposure(params: {
  effectiveF: number;
  sceneEv100: number;
  background: BackgroundMood;
  captureMode: MacroCaptureMode;
  syncDenom: number;
  macroMaxCleanIso: number;
  baseFlashEv: number;
  personalBiasEv: number;
  nominalF: number;
  scoopOn: boolean;
  reflectance: SubjectReflectance;
  profile: CalibrationProfile;
}): { shutterDenom: number; isoNumeric: number } {
  const {
    effectiveF,
    sceneEv100,
    background,
    captureMode,
    syncDenom,
    macroMaxCleanIso,
    baseFlashEv,
    personalBiasEv,
    nominalF,
    scoopOn,
    reflectance,
    profile,
  } = params;

  const targetUnderEv = BACKGROUND_UNDEREXPOSE_TARGET_EV[background];
  const desiredCamEv100 = sceneEv100 + targetUnderEv;

  if (captureMode === 'stack') {
    const shutterDenom = syncDenom;
    // 期望將閃燈壓在 <= 1/32 (-5.0 EV) 以保護 TT685II-S (4 粒 AA 電) 連拍回電
    const targetEvAtIso200 = computeMacroFlashTargetEv({
      baseFlashEv,
      personalBiasEv,
      nominalF,
      iso: 200,
      scoopOn,
      reflectance,
      profile,
    });
    const neededIsoForFlash = 200 * Math.pow(2, Math.max(0, targetEvAtIso200 - -5.0));
    const maxIso = Math.max(160, macroMaxCleanIso);

    // 同時避免強光下為壓閃燈而把 ISO 拉太高造成背景過曝（維持環境光至少略低 0.5 EV）
    const evAtIso100 = computeCameraEv100(effectiveF, shutterDenom, 100);
    const maxSafeIsoForAmbient = 100 * Math.pow(2, Math.max(0, evAtIso100 - (sceneEv100 + 0.5)));

    let isoCandidate = Math.max(160, neededIsoForFlash);
    if (background === 'black') {
      isoCandidate = Math.max(isoCandidate, Math.min(400, maxSafeIsoForAmbient));
    }
    isoCandidate = Math.min(isoCandidate, maxIso, Math.max(100, maxSafeIsoForAmbient));
    return { shutterDenom, isoNumeric: snapIso(isoCandidate, 100, maxIso) };
  }

  // 單張純黑背景：快門鎖定同步上限，烈日自動降 ISO 100 多壓一檔環境光
  if (background === 'black') {
    const evAtIso200 = computeCameraEv100(effectiveF, syncDenom, 200);
    const isoNumeric = evAtIso200 - sceneEv100 < 2.2 ? 100 : 200;
    return { shutterDenom: syncDenom, isoNumeric: Math.min(isoNumeric, macroMaxCleanIso) };
  }

  // 單張自然留景／明亮融合：先以 ISO 100–200 調整安全快門 [1/60s, 1/syncDenom]，不夠才提 ISO
  const minSafeShutterDenom = 60;
  const isoChoices = [100, 125, 160, 200];
  for (const iso of isoChoices) {
    if (iso > macroMaxCleanIso) break;
    const rawShutter = Math.pow(2, desiredCamEv100 + Math.log2(iso / 100)) / (effectiveF * effectiveF);
    if (rawShutter >= minSafeShutterDenom && rawShutter <= syncDenom) {
      return { shutterDenom: snapShutterDenom(rawShutter, syncDenom), isoNumeric: iso };
    }
  }

  // 強光即使 ISO 100 仍高於同步快門：鎖同步上限 + ISO 100
  const evAtIso100Sync = computeCameraEv100(effectiveF, syncDenom, 100);
  if (evAtIso100Sync < desiredCamEv100) {
    return { shutterDenom: syncDenom, isoNumeric: 100 };
  }

  // 弱光：快門降至安全下限 1/60s，依需求拉升 ISO（上限為 macroMaxCleanIso）
  const neededIso =
    100 * Math.pow(2, Math.log2(effectiveF * effectiveF * minSafeShutterDenom) - desiredCamEv100);
  return {
    shutterDenom: snapShutterDenom(minSafeShutterDenom, syncDenom),
    isoNumeric: snapIso(neededIso, 100, macroMaxCleanIso),
  };
}

function buildMacroRecommendation(params: {
  mode: 'macro' | 'dcr250';
  rigKey: RigKey;
  ambientLight: MacroAmbientLight;
  reflectance: SubjectReflectance;
  background: BackgroundMood;
  captureMode: MacroCaptureMode;
  flashMode: 'M' | 'TTL';
  scoopOn: boolean;
  ledOn: boolean;
  apertureOffsetSteps: number;
  profile: CalibrationProfile;
}): ShotRecommendation {
  const {
    mode,
    rigKey,
    ambientLight,
    reflectance,
    background,
    captureMode,
    flashMode,
    scoopOn,
    ledOn,
    apertureOffsetSteps,
    profile,
  } = params;
  const { body, optics, flash } = profile;
  const baseline = flash.rigBaselines[rigKey];

  let totalMag = baseline.totalMag;
  if (rigKey === 'dcr_min') totalMag = optics.dcr250MinMag;
  if (rigKey === 'dcr_mid') totalMag = optics.dcr250MidMag;
  if (rigKey === 'dcr_max') totalMag = optics.dcr250MaxMag;

  let baseNominalF = 10;
  if (captureMode === 'stack') {
    baseNominalF = mode === 'dcr250' ? 7.1 : 8;
  } else {
    switch (rigKey) {
      case 'macro_0_25x':
        baseNominalF = 8;
        break;
      case 'macro_0_5x':
        baseNominalF = 10;
        break;
      case 'macro_1_0x':
        baseNominalF = 11;
        break;
      case 'dcr_min':
        baseNominalF = 9;
        break;
      case 'dcr_mid':
        baseNominalF = 10;
        break;
      case 'dcr_max':
        baseNominalF = 10;
        break;
    }
  }

  const nominalF = stepAperture(
    baseNominalF,
    apertureOffsetSteps,
    optics.tamron90MinNominalF,
    optics.tamron90MaxNominalF,
  );

  const effectiveF = computeEffectiveAperture(
    nominalF,
    baseline.hostMag,
    totalMag,
    optics,
  );
  const diff = evaluateDiffraction(effectiveF, body);
  const dofMm = estimateMacroDofMm(effectiveF, totalMag, body.cocMm);

  const syncDenom = body.flashSyncSpeedDenom;
  const sceneEv100 = MACRO_SCENE_EV100[ambientLight];
  const { shutterDenom, isoNumeric } = solveMacroAmbientExposure({
    effectiveF,
    sceneEv100,
    background,
    captureMode,
    syncDenom,
    macroMaxCleanIso: body.macroMaxCleanIso,
    baseFlashEv: baseline.baseFlashEv,
    personalBiasEv: baseline.personalBiasEv,
    nominalF,
    scoopOn,
    reflectance,
    profile,
  });

  const rawFlashEv = computeMacroFlashTargetEv({
    baseFlashEv: baseline.baseFlashEv,
    personalBiasEv: baseline.personalBiasEv,
    nominalF,
    iso: isoNumeric,
    scoopOn,
    reflectance,
    profile,
  });
  const qFlash = quantizeGodoxPower(rawFlashEv, flash.minPowerStop);
  const ttlFec = flash.ttlFecByReflectance[reflectance];
  const equivalentFec = formatEvSigned(ttlFec);

  const ledCheck = evaluateLedLeakage({
    ledOn,
    workingDistMm: baseline.workingDistMm,
    effectiveF,
    shutterDenom,
    iso: isoNumeric,
    ledEvAt1to1Iso100: flash.ledEvAt1to1Iso100,
  });

  const camEv100 = computeCameraEv100(effectiveF, shutterDenom, isoNumeric);
  const ambientUnderexposeEv = camEv100 - sceneEv100;

  const alerts: TelemetryAlert[] = [];

  // 1. 繞射警戒（區分 DCR-250 前端近攝鏡與母鏡伸展）
  if (diff.status === 'danger') {
    alerts.push({
      id: 'macro-diffraction-danger',
      severity: 'danger',
      title: `繞射警戒：有效光圈 ≈ F/${effectiveF.toFixed(1)}`,
      detail: `艾里斑 ${diff.airyDiskUm.toFixed(1)}μm（達像元 ${diff.airyToPitchRatio.toFixed(1)}x），細節會明顯發軟；建議開大至 F/8–F/11，必要時改用景深疊片。`,
    });
  } else if (diff.status === 'caution') {
    alerts.push({
      id: 'macro-diffraction-caution',
      severity: 'caution',
      title: `臨界可用區：有效光圈 ≈ F/${effectiveF.toFixed(1)}`,
      detail:
        mode === 'dcr250'
          ? 'DCR-250 屬前端近攝鏡無額外皮腔損耗，單張追求景深仍可用；若要極致複眼銳度請切至 F/8。'
          : `已逼近 ${body.modelName} 甜蜜點邊界，再縮光圈會開始損失細毛質感。`,
    });
  }

  // 2. DCR-250 大光圈邊緣球差防呆
  if (mode === 'dcr250' && nominalF <= 4.0) {
    alerts.push({
      id: 'dcr-wide-aberration',
      severity: 'caution',
      title: '近攝鏡大光圈景深極淺且球差明顯',
      detail: `當前物方景深僅約 ${dofMm.toFixed(2)} mm，建議縮至 F/5.6–F/11 以換取穩定銳度。`,
    });
  }

  // 3. 環境光過曝與背景目標實算差距提醒（最優先檢查烈日開大光圈或 0.25x 破表過曝）
  if (ambientUnderexposeEv < -0.1) {
    alerts.push({
      id: 'macro-ambient-overexposed',
      severity: 'danger',
      title: `環境光已過曝 +${Math.abs(ambientUnderexposeEv).toFixed(1)} EV（加閃燈必爆白）`,
      detail: `已鎖定同步上限 1/${syncDenom}s 與最低 ISO，自然光本身仍過曝；請縮光圈至 F/11 以上、以身體遮陰，或關閃燈改用電子快門高速自然光拍。`,
    });
  } else if (background === 'black' && ambientUnderexposeEv < 2.2) {
    alerts.push({
      id: 'macro-sun-too-bright-for-black',
      severity: 'caution',
      title:
        ambientUnderexposeEv <= 0.05
          ? '烈日下背景未壓暗（約 0.0 EV）'
          : `烈日下背景僅壓暗 ${ambientUnderexposeEv.toFixed(1)} EV`,
      detail: `全片幅同步上限 1/${syncDenom}s，晴天建議以身體或黑卡遮擋背景陰影，或縮小光圈至 F/11 才能拍出純黑背景。`,
    });
  } else if (
    background === 'balanced' &&
    ambientUnderexposeEv < 0.6
  ) {
    alerts.push({
      id: 'macro-ambient-bright-limit',
      severity: 'caution',
      title: `強光觸及同步上限，背景偏亮（-${ambientUnderexposeEv.toFixed(1)} EV）`,
      detail: `閃燈立體感與層次會被強環境光沖淡；若想加深背景可縮光圈或移到陰影角度拍攝。`,
    });
  } else if (
    captureMode === 'single' &&
    background !== 'black' &&
    ambientUnderexposeEv > 2.6
  ) {
    alerts.push({
      id: 'macro-ambient-too-dark',
      severity: 'info',
      title: `現場光偏暗，安全快門下背景仍暗 ${ambientUnderexposeEv.toFixed(1)} EV`,
      detail: `已觸及 1/60s 與微距 ISO 上限 ${body.macroMaxCleanIso}，如想保留背景層次建議在主體後方補一盞弱小燈，或適度再提 ISO。`,
    });
  }

  // 4. 慢快門環境光鬼影警報
  if (shutterDenom <= 100 && ambientUnderexposeEv < 1.0) {
    alerts.push({
      id: 'macro-ambient-ghost',
      severity: 'caution',
      title: '慢快門環境光接近主曝光，留意雙影鬼影',
      detail: `當前快門 ${formatShutter(shutterDenom)} 與環境光差距僅 ${ambientUnderexposeEv.toFixed(1)} EV，微風或手震易出現半透明重影，建議把背景目標退回「自然綠意」。`,
    });
  }

  // 5. 閃燈出力超界
  if (qFlash.clamped === 'over') {
    alerts.push({
      id: 'flash-over',
      severity: 'danger',
      title: '閃燈已達 1/1 全出力仍可能欠曝',
      detail: '請提高 ISO 一檔（如 200 → 400）或開大光圈 1/3–1 檔，避免回電過慢與欠曝。',
    });
  } else if (qFlash.clamped === 'under') {
    alerts.push({
      id: 'flash-under',
      severity: 'caution',
      title: `已觸及神牛最低檔位 1/${Math.round(Math.pow(2, -flash.minPowerStop))}`,
      detail: '若主體仍偏亮，請降至 ISO 100 或將標稱光圈再縮 1/3–2/3 檔。',
    });
  }

  // 6. 10W LED 滲光／鬼影檢測
  if (ledCheck.risk === 'high') {
    alerts.push({
      id: 'led-leak-high',
      severity: 'danger',
      title: '10W LED 滲光鬼影高風險',
      detail: `近距離工作距 ${baseline.workingDistMm}mm 下 LED 亮度已逼近閃燈曝光（差值 ${ledCheck.gapEv.toFixed(1)} EV），請關暗 LED 或加快快門至 ${formatShutter(syncDenom)}。`,
    });
  } else if (ledCheck.risk === 'mild') {
    alerts.push({
      id: 'led-leak-mild',
      severity: 'caution',
      title: '留意 10W LED 輕微滲光與色偏',
      detail: `LED 與相機曝光差距僅 ${ledCheck.gapEv.toFixed(1)} EV，慢快門保留環境光時易出現微震雙影，建議把 LED 調至 20% 以下。`,
    });
  }

  // 7. TTL 預閃與微距空景高光保護提醒
  if (flashMode === 'TTL') {
    alerts.push({
      id: 'ttl-note',
      severity: 'info',
      title: `TTL 建議補償 FEC ${equivalentFec}（防微距空景拉亮）`,
      detail:
        reflectance === 'bright'
          ? '已採負補償保護反光鞘翅與白花細節；若淺色主體填滿畫面超過 70% 導致偏暗，再回調至 0.0 至 +0.3 EV。'
          : captureMode === 'stack'
            ? '連拍疊片建議切回 M 手動閃燈，避免每張亮度浮動與 TTL 預閃拉長回電時間。'
            : 'TTL 預閃容易驚嚇敏感昆蟲（如跳蛛／蜻蜓），穩定光比後建議照等效檔位轉回 M 模式。',
    });
  }

  // 8. 疊片連拍與 TT685II-S（4 粒 AA 電）回電一致性警戒
  if (captureMode === 'stack') {
    if (qFlash.recycleTier === 'singleOnly' || qFlash.recycleTier === 'slow') {
      alerts.push({
        id: 'stack-recycle-danger',
        severity: 'danger',
        title: `連拍必漏閃警戒（當前 ${qFlash.label}）`,
        detail: `TT685II-S 使用 4 粒 AA 電池，在此出力下連拍會大量出現黑張；請提高 ISO 或開大光圈壓至 1/32 以下。`,
      });
    } else if (qFlash.recycleTier === 'aaShortBurst') {
      alerts.push({
        id: 'stack-recycle-caution',
        severity: 'caution',
        title: `AA 電短連拍提醒（當前 ${qFlash.label}）`,
        detail: `建議改用機械連拍 Mid（約 ${flash.stackRecommendedFps}fps）並控制在 5–8 張內；若要連打 10+ 張請再提 ISO 壓至 1/32 以下。`,
      });
    }
  }

  const stackChips =
    captureMode === 'stack'
      ? [
          `機械連拍 Mid（約 ${flash.stackRecommendedFps}fps）`,
          mode === 'dcr250' ? '建議 8–15 張慢移' : '建議 6–10 張慢移',
        ]
      : ['機械快門（禁電子快門）', 'MF 峰值對焦＋前後平移'];

  const statusChips = [
    ...stackChips,
    `燈頭鎖定 ${flash.recommendedZoomMm}mm`,
    scoopOn ? '反光兜 ON' : '反光兜 OFF',
    ledOn ? '10W LED ON' : '10W LED OFF',
  ];

  const compass: CompassHint[] = [
    {
      trigger: '主體過亮或反光炸高光',
      action:
        flashMode === 'M'
          ? '優先把閃燈減 0.3–0.7 EV，切勿盲目縮超過 F/11（會損失銳度）'
          : '將 TTL 閃燈補償 FEC 往下再減 0.3–0.7 EV（若大片白花偏暗則回調至 0.0）',
    },
    {
      trigger: '背景亮度不如預期',
      action:
        background === 'black'
          ? '壓不黑就縮光圈或找陰影背景；想帶一點綠意請切「自然綠意」'
          : ambientUnderexposeEv > 2.0
            ? '現場環境光不足，快門降至 1/60s 後仍偏暗時建議提 ISO 1 檔（閃燈同步減 1 檔）'
            : '環境光過亮請加快快門至 1/250s 或降回 ISO 100',
    },
    {
      trigger: captureMode === 'stack' ? '疊片連拍出現黑張漏閃' : '想再增加一點景深',
      action:
        captureMode === 'stack'
          ? `確認機身設為連拍 Mid（約 ${flash.stackRecommendedFps}fps），並將 ISO 提 1 檔、閃燈壓至 1/32–1/64`
          : mode === 'dcr250'
            ? '先用 F/11 單張拍；還不夠深請切到「連拍疊片」模式並開大回 F/8'
            : '切到「連拍疊片」以 F/8 拍 6–10 張，銳度遠勝硬縮 F/16',
    },
  ];

  return {
    mode,
    cameraMode: 'M 全手動',
    aperture: nominalF,
    apertureLabel: formatAperture(nominalF),
    shutterDenom,
    shutterLabel: formatShutter(shutterDenom),
    shutterRole: 'manual',
    isoLabel: `ISO ${isoNumeric}`,
    isoNumeric,
    shutterType: 'mechanical',
    shutterTypeLabel: `機械快門 (上限 1/${syncDenom}s)`,
    statusChips,
    flash: {
      mode: flashMode,
      zoomMm: flash.recommendedZoomMm,
      powerLabel: flashMode === 'M' ? qFlash.label : `TTL ${equivalentFec}`,
      powerEv: qFlash.powerEv,
      clamped: qFlash.clamped,
      equivalentFec,
      recycleTag: qFlash.recycleTag,
      flashDurationHint: qFlash.flashDurationHint,
      scoopOn,
      ledOn,
    },
    macroMetrics: {
      rigKey,
      hostMag: baseline.hostMag,
      totalMag,
      workingDistMm: baseline.workingDistMm,
      nominalF,
      effectiveF,
      airyDiskUm: diff.airyDiskUm,
      airyToPitchRatio: diff.airyToPitchRatio,
      diffractionStatus: diff.status,
      dofMm,
      sceneEv100,
      ambientUnderexposeEv,
    },
    alerts,
    compass,
    conditionSummary: `${baseline.label} · ${ambientLight} · ${reflectance} · ${background} · ${captureMode} · ${flashMode}`,
    canStepAperture: true,
  };
}

export function recommendMacro(
  inputs: MacroInputs,
  profile: CalibrationProfile,
): ShotRecommendation {
  return buildMacroRecommendation({
    mode: 'macro',
    rigKey: inputs.magKey,
    ambientLight: inputs.ambientLight,
    reflectance: inputs.reflectance,
    background: inputs.background,
    captureMode: inputs.captureMode,
    flashMode: inputs.flashMode,
    scoopOn: inputs.scoopOn,
    ledOn: inputs.ledOn,
    apertureOffsetSteps: inputs.apertureOffsetSteps,
    profile,
  });
}

export function recommendDcr(
  inputs: DcrInputs,
  profile: CalibrationProfile,
): ShotRecommendation {
  return buildMacroRecommendation({
    mode: 'dcr250',
    rigKey: inputs.magKey,
    ambientLight: inputs.ambientLight,
    reflectance: inputs.reflectance,
    background: inputs.background,
    captureMode: inputs.captureMode,
    flashMode: inputs.flashMode,
    scoopOn: inputs.scoopOn,
    ledOn: inputs.ledOn,
    apertureOffsetSteps: inputs.apertureOffsetSteps,
    profile,
  });
}

export function recommendTravel(
  inputs: TravelInputs,
  profile: CalibrationProfile,
): ShotRecommendation {
  const { body, optics } = profile;
  const stability = Math.max(0.5, Math.min(2.0, body.handheldStabilityFactor));
  const minF =
    inputs.focalBand === 'wide' || inputs.scene === 'closeup25'
      ? optics.travelMinFAtWide
      : inputs.focalBand === 'normal'
        ? optics.travelMinFAtNormal
        : optics.travelMinFAtTele;

  let aperture = minF;
  let cameraMode = 'A + Auto ISO';
  let minShutterDenom = 125;

  switch (inputs.scene) {
    case 'street':
      aperture = inputs.light === 'sunny' ? 8 : Math.max(minF, 4);
      minShutterDenom = inputs.focalBand === 'tele' ? 250 : 125;
      break;
    case 'portrait':
      aperture = minF;
      minShutterDenom = inputs.focalBand === 'tele' ? 250 : 160;
      break;
    case 'action':
      aperture = inputs.light === 'sunny' ? Math.max(minF, 5.6) : minF;
      cameraMode = 'M + Auto ISO';
      minShutterDenom = 640;
      break;
    case 'closeup25':
      aperture = inputs.light === 'sunny' ? 5.6 : 4;
      minShutterDenom = 160;
      break;
  }

  const isAperturePriority = cameraMode.startsWith('A ');
  let shutterDenom = snapShutterDenom(
    inputs.scene === 'action' ? minShutterDenom : minShutterDenom / stability,
    body.maxMechanicalShutterDenom,
  );

  const ambientEv = TRAVEL_AMBIENT_EV100[inputs.light];
  let rawIso = 100 * Math.pow(2, Math.log2(aperture * aperture * shutterDenom) - ambientEv);
  let estimatedActualShutterLabel: string | undefined;
  const alerts: TelemetryAlert[] = [];

  if (isAperturePriority) {
    // A + Auto ISO：主欄位顯示「選單最小快門下限 (Min. SS)」，副標顯示實算相機實際會選用的快門
    if (rawIso < 100) {
      const actualDenom = snapShutterDenom(
        Math.pow(2, ambientEv) / (aperture * aperture),
        body.maxElectronicShutterDenom,
      );
      estimatedActualShutterLabel = `實拍 ≈ ${formatShutter(actualDenom)}`;
      rawIso = 100;
    } else if (rawIso > body.travelMaxCleanIso) {
      const slowedDenom = Math.max(
        15,
        Math.round(
          (Math.pow(2, ambientEv) * (body.travelMaxCleanIso / 100)) / (aperture * aperture),
        ),
      );
      estimatedActualShutterLabel = `觸頂降速 ≈ 1/${slowedDenom}s`;
      alerts.push({
        id: 'travel-shutter-drop',
        severity: 'caution',
        title: `ISO 已達上限 ${body.travelMaxCleanIso}，快門將跌破安全下限`,
        detail: `25-200mm G2 無鏡身防震，相機可能放慢至約 1/${slowedDenom}s，請靠穩手肘或改用手動 M 提上限 ISO。`,
      });
    } else {
      estimatedActualShutterLabel = `設於選單 Min. SS`;
    }
  } else if (rawIso < 98) {
    // M + Auto ISO 動態抓拍晴天防過曝
    const higherDenom = snapShutterDenom(
      Math.pow(2, ambientEv) / (aperture * aperture),
      body.maxElectronicShutterDenom,
    );
    if (higherDenom > shutterDenom) {
      shutterDenom = higherDenom;
      rawIso = 100 * Math.pow(2, Math.log2(aperture * aperture * shutterDenom) - ambientEv);
    }
  }

  const isoNumeric = snapIso(rawIso, 100, 51200);

  if (isoNumeric > body.travelMaxCleanIso && !isAperturePriority) {
    alerts.push({
      id: 'travel-iso-high',
      severity: 'caution',
      title: `預估 ISO ${isoNumeric} 偏高`,
      detail: '25-200mm G2 無鏡身防震，弱光靜物可先靠穩手肘，利用 A7 V 機身 IBIS 降至 1/60s 壓低 ISO。',
    });
  }
  if (inputs.scene === 'closeup25') {
    alerts.push({
      id: 'travel-closeup',
      severity: 'info',
      title: '已鎖定 25mm 半微距模式（0.16m / 1:1.9）',
      detail: '記得拆除遮光罩避免鏡頭陰影擋到主體，貼近後輕點螢幕切換 AF 區域對焦。',
    });
  }

  return {
    mode: 'travel',
    cameraMode,
    aperture,
    apertureLabel: formatAperture(aperture),
    shutterDenom,
    shutterLabel: formatShutter(shutterDenom),
    shutterRole: isAperturePriority ? 'minAutoSs' : 'manual',
    estimatedActualShutterLabel,
    isoLabel: `≈ ${Math.min(isoNumeric, isAperturePriority ? body.travelMaxCleanIso : isoNumeric)}`,
    isoNumeric: Math.min(isoNumeric, isAperturePriority ? body.travelMaxCleanIso : isoNumeric),
    isoCapLabel: `Auto ISO 100–${body.travelMaxCleanIso}`,
    ecLabel: inputs.light === 'sunny' ? '0.0 EV' : '-0.3 EV',
    shutterType: 'electronic',
    shutterTypeLabel: '靜音電子／前簾皆可',
    statusChips: [
      'A7 V 機身 IBIS ON',
      isAperturePriority
        ? `ISO AUTO 最小快門 ${formatShutter(shutterDenom)}`
        : `手動快門 ${formatShutter(shutterDenom)}`,
      inputs.scene === 'closeup25' ? '25mm 端 0.16m 近拍' : '無鏡身 OSS 留意快門',
    ],
    alerts,
    compass: [
      {
        trigger: '拍夜間室內手振模糊',
        action: '該鏡無鏡身防震，長焦端（150–200mm）請確保快門不低於 1/200s',
      },
      {
        trigger: '25mm 近拍背景太亂',
        action: '盡量貼近主體並開回 F/2.8–F/4，放大倍率逼近 0.52x 虛化會明顯增加',
      },
      {
        trigger: '逆光人像臉部偏暗',
        action: '開啟人眼辨識 AF-C 並將曝光補償設 +0.7 EV（保留天空可後製拉暗部）',
      },
    ],
    conditionSummary:
      inputs.scene === 'closeup25'
        ? `25-200 · closeup25 (25mm) · ${inputs.light}`
        : `25-200 · ${inputs.scene} · ${inputs.focalBand} · ${inputs.light}`,
    canStepAperture: false,
  };
}
