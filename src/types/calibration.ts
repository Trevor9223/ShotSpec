export type ThemeMode = 'dark' | 'sunlight';
export type ShootMode = 'bird' | 'macro' | 'dcr250' | 'travel';
export type AppTab = 'calc' | 'recall' | 'calibrate' | 'guide';

export type BirdAction = 'perched' | 'active' | 'flight';
export type BirdFocalBand = 'mid' | 'tele';
export type BirdLight = 'sunny' | 'overcast' | 'dim';
export type BirdPriority = 'clean' | 'freeze';

export type MacroMagKey = 'macro_0_25x' | 'macro_0_5x' | 'macro_1_0x';
export type DcrMagKey = 'dcr_min' | 'dcr_mid' | 'dcr_max';
export type RigKey = MacroMagKey | DcrMagKey;

export type SubjectReflectance = 'dark' | 'neutral' | 'bright';
export type MacroAmbientLight = 'sunny' | 'shaded' | 'dark';
export type BackgroundMood = 'black' | 'balanced' | 'ambient';
export type MacroCaptureMode = 'single' | 'stack';
export type FlashMode = 'M' | 'TTL';
export type FlashZoomMm = 28 | 35 | 50;

export type TravelScene = 'street' | 'portrait' | 'action' | 'closeup25';
export type TravelFocalBand = 'wide' | 'normal' | 'tele';
export type TravelLight = 'sunny' | 'indoor' | 'night';

export interface BodyConfig {
  modelName: string;
  sensorWidthMm: number;
  sensorHeightMm: number;
  megapixels: number;
  pixelPitchUm: number;
  cocMm: number;
  flashSyncSpeedDenom: number;
  maxElectronicShutterDenom: number;
  maxMechanicalShutterDenom: number;
  electronicBurstFps: number;
  mechanicalBurstFps: number;
  diffractionCautionRatio: number;
  diffractionDangerRatio: number;
  birdMaxCleanIso: number;
  birdEmergencyIso: number;
  travelMaxCleanIso: number;
  macroMaxCleanIso: number;
  handheldStabilityFactor: number;
}

export interface OpticsConfig {
  tamron90MinNominalF: number;
  tamron90MaxNominalF: number;
  hostBellowsFactor: number;
  diopterDiffractionFactor: number;
  dcr250MinMag: number;
  dcr250MidMag: number;
  dcr250MaxMag: number;
  birdMinFAtMid: number;
  birdMinFAtTele: number;
  travelMinFAtWide: number;
  travelMinFAtNormal: number;
  travelMinFAtTele: number;
}

export interface RigBaseline {
  label: string;
  hostMag: number;
  totalMag: number;
  workingDistMm: number;
  /** Reference flash power EV (0 = 1/1, -4 = 1/16) at ISO 200, nominal F/8, scoop ON, neutral subject */
  baseFlashEv: number;
  /** Personal field offset EV added on top of baseFlashEv */
  personalBiasEv: number;
}

export interface FlashConfig {
  modelName: string;
  minPowerStop: number;
  recommendedZoomMm: FlashZoomMm;
  /** TT685II-S（4 粒 AA 電）疊片建議連拍速度，對應 Sony 機械快門 Mid */
  stackRecommendedFps: number;
  reflectorScoopGainEv: number;
  ledEvAt1to1Iso100: number;
  subjectReflectanceEv: Record<SubjectReflectance, number>;
  ttlFecByReflectance: Record<SubjectReflectance, number>;
  rigBaselines: Record<RigKey, RigBaseline>;
}

export interface CalibrationProfile {
  schemaVersion: 1;
  updatedAt: string;
  notes: string;
  body: BodyConfig;
  optics: OpticsConfig;
  flash: FlashConfig;
}

export interface FieldFeedbackEntry {
  id: string;
  timestamp: string;
  mode: ShootMode;
  rigKey?: RigKey;
  conditionSummary: string;
  /** Negative means photo was too dark (needs more light / +EV), positive means too bright */
  biasEv: number;
  applied: boolean;
}

export interface BirdInputs {
  action: BirdAction;
  focalBand: BirdFocalBand;
  light: BirdLight;
  priority: BirdPriority;
}

export interface MacroInputs {
  magKey: MacroMagKey;
  ambientLight: MacroAmbientLight;
  reflectance: SubjectReflectance;
  background: BackgroundMood;
  captureMode: MacroCaptureMode;
  flashMode: FlashMode;
  scoopOn: boolean;
  ledOn: boolean;
  /** Nominal aperture offset in 1/3 stops from engine's recommended aperture */
  apertureOffsetSteps: number;
}

export interface DcrInputs {
  magKey: DcrMagKey;
  ambientLight: MacroAmbientLight;
  reflectance: SubjectReflectance;
  background: BackgroundMood;
  captureMode: MacroCaptureMode;
  flashMode: FlashMode;
  scoopOn: boolean;
  ledOn: boolean;
  /** Nominal aperture offset in 1/3 stops from engine's recommended aperture */
  apertureOffsetSteps: number;
}

export interface TravelInputs {
  scene: TravelScene;
  focalBand: TravelFocalBand;
  light: TravelLight;
}

export type AlertSeverity = 'ok' | 'caution' | 'danger' | 'info';

export interface TelemetryAlert {
  id: string;
  severity: AlertSeverity;
  title: string;
  detail: string;
}

export interface CompassHint {
  trigger: string;
  action: string;
}

export type DiffractionStatus = 'optimal' | 'caution' | 'danger';

export interface FlashReadout {
  mode: FlashMode;
  zoomMm: FlashZoomMm;
  powerLabel: string;
  powerEv: number;
  clamped: 'none' | 'over' | 'under';
  equivalentFec: string;
  recycleTag: string;
  flashDurationHint: string;
  scoopOn: boolean;
  ledOn: boolean;
}

export interface MacroOpticalMetrics {
  rigKey: RigKey;
  hostMag: number;
  totalMag: number;
  workingDistMm: number;
  nominalF: number;
  effectiveF: number;
  airyDiskUm: number;
  airyToPitchRatio: number;
  diffractionStatus: DiffractionStatus;
  dofMm: number;
  sceneEv100: number;
  ambientUnderexposeEv: number;
}

export interface ShotRecommendation {
  mode: ShootMode;
  cameraMode: string;
  aperture: number;
  apertureLabel: string;
  shutterDenom: number;
  shutterLabel: string;
  shutterRole: 'manual' | 'minAutoSs';
  estimatedActualShutterLabel?: string;
  isoLabel: string;
  isoNumeric: number;
  isoCapLabel?: string;
  ecLabel?: string;
  shutterType: 'electronic' | 'mechanical';
  shutterTypeLabel: string;
  statusChips: string[];
  flash?: FlashReadout;
  macroMetrics?: MacroOpticalMetrics;
  alerts: TelemetryAlert[];
  compass: CompassHint[];
  conditionSummary: string;
  canStepAperture: boolean;
}
