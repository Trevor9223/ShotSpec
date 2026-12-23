import { describe, expect, it } from 'vitest';
import { cloneDefaultProfile } from '../../config/defaultCalibration';
import { parseAndSanitizeImport } from '../../config/profileValidation';
import {
  computeEffectiveAperture,
  computeMagnificationFromRulerMm,
  evaluateDiffraction,
  ISO_STOPS_THIRD,
  SHUTTER_DENOMS_THIRD,
} from '../optics';
import { evaluateLedLeakage, quantizeGodoxPower } from '../flash';
import { recommendBird, recommendDcr, recommendMacro, recommendTravel } from '../recommend';

describe('ShotSpec optics & diffraction physics', () => {
  const profile = cloneDefaultProfile();

  it('decouples Raynox DCR-250 front diopter from extension-tube diffraction', () => {
    const f8Eff = computeEffectiveAperture(8, 1.0, 1.85, profile.optics);
    const f11Eff = computeEffectiveAperture(11, 1.0, 1.85, profile.optics);
    const f16Eff = computeEffectiveAperture(16, 1.0, 1.85, profile.optics);

    expect(evaluateDiffraction(f8Eff, profile.body).status).toBe('optimal');
    expect(evaluateDiffraction(f11Eff, profile.body).status).toBe('caution');
    expect(evaluateDiffraction(f16Eff, profile.body).status).toBe('danger');
  });

  it('has complete Sony A7 V ISO and shutter 1/3 stops', () => {
    expect(ISO_STOPS_THIRD).toContain(20000);
    expect(ISO_STOPS_THIRD).toContain(32000);
    expect(ISO_STOPS_THIRD).toContain(40000);
    expect(SHUTTER_DENOMS_THIRD).toContain(12500);
    expect(SHUTTER_DENOMS_THIRD).not.toContain(12800);
  });

  it('uses physically consistent DCR-250 working distances', () => {
    const dcrMin = profile.flash.rigBaselines.dcr_min;
    const dcrMid = profile.flash.rigBaselines.dcr_mid;
    const dcrMax = profile.flash.rigBaselines.dcr_max;
    expect(dcrMin.workingDistMm).toBeGreaterThan(profile.flash.rigBaselines.macro_1_0x.workingDistMm);
    expect(dcrMin.workingDistMm).toBeGreaterThan(dcrMid.workingDistMm);
    expect(dcrMid.workingDistMm).toBeGreaterThan(dcrMax.workingDistMm);
  });

  it('computes real magnification accurately from ruler width', () => {
    const mag = computeMagnificationFromRulerMm(19.4, profile.body.sensorWidthMm);
    expect(mag).toBeCloseTo(1.8505, 3);
  });

  it('warns on DCR-250 wide open spherical aberration', () => {
    const rec = recommendDcr(
      {
        magKey: 'dcr_max',
        ambientLight: 'shaded',
        reflectance: 'neutral',
        background: 'black',
        captureMode: 'single',
        flashMode: 'M',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: -11,
      },
      profile,
    );
    expect(rec.aperture).toBe(2.8);
    expect(rec.alerts.some((a) => a.id === 'dcr-wide-aberration')).toBe(true);
  });
});

describe('Godox TT685II-S recycle tiers & LED off-axis leakage', () => {
  it('formats 1/3 EV power steps accurately and aligns AA recycle tiers', () => {
    expect(quantizeGodoxPower(-7, -7).label).toBe('1/128');
    expect(quantizeGodoxPower(-5.0, -7).recycleTier).toBe('stackSafe');
    expect(quantizeGodoxPower(-4.0, -7).recycleTier).toBe('aaShortBurst');
    expect(quantizeGodoxPower(-3.67, -7).label).toBe('1/16 +0.3');
    expect(quantizeGodoxPower(-3.67, -7).recycleTier).toBe('singleOnly');
    expect(quantizeGodoxPower(-2.0, -7).recycleTier).toBe('slow');
  });

  it('increases LED leakage risk monotonically as distance shrinks', () => {
    const far = evaluateLedLeakage({
      ledOn: true,
      workingDistMm: 118,
      effectiveF: 10.6,
      shutterDenom: 125,
      iso: 200,
      ledEvAt1to1Iso100: 11.0,
    });
    const near = evaluateLedLeakage({
      ledOn: true,
      workingDistMm: 45,
      effectiveF: 10.6,
      shutterDenom: 125,
      iso: 200,
      ledEvAt1to1Iso100: 11.0,
    });
    expect(near.ledEv100).toBeGreaterThan(far.ledEv100);
    expect(near.gapEv).toBeLessThan(far.gapEv);
  });
});

describe('Decoupled ambient light, TTL highlight safety & travel Min. SS', () => {
  const profile = cloneDefaultProfile();

  it('decouples ambient light from background mood in macro mode', () => {
    const sunnyBalanced = recommendMacro(
      {
        magKey: 'macro_1_0x',
        ambientLight: 'sunny',
        reflectance: 'neutral',
        background: 'balanced',
        captureMode: 'single',
        flashMode: 'M',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: 0,
      },
      profile,
    );
    const darkBalanced = recommendMacro(
      {
        magKey: 'macro_1_0x',
        ambientLight: 'dark',
        reflectance: 'neutral',
        background: 'balanced',
        captureMode: 'single',
        flashMode: 'M',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: 0,
      },
      profile,
    );
    expect(sunnyBalanced.shutterDenom).toBeGreaterThan(darkBalanced.shutterDenom);
    expect(darkBalanced.alerts.some((a) => a.id === 'macro-ambient-too-dark')).toBe(true);
  });

  it('protects macro TTL highlights with negative FEC even on bright subjects', () => {
    const ttlDark = recommendMacro(
      {
        magKey: 'macro_1_0x',
        ambientLight: 'shaded',
        reflectance: 'dark',
        background: 'black',
        captureMode: 'single',
        flashMode: 'TTL',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: 0,
      },
      profile,
    );
    const ttlBright = recommendMacro(
      {
        magKey: 'macro_1_0x',
        ambientLight: 'shaded',
        reflectance: 'bright',
        background: 'black',
        captureMode: 'single',
        flashMode: 'TTL',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: 0,
      },
      profile,
    );
    expect(ttlDark.flash!.equivalentFec).toBe('-1.0 EV');
    expect(ttlBright.flash!.equivalentFec).toBe('-0.7 EV');
  });

  it('uses Mid 5fps and consistent AA recycle warnings for focus stacking', () => {
    const stackHeavy = recommendMacro(
      {
        magKey: 'macro_0_25x',
        ambientLight: 'shaded',
        reflectance: 'dark',
        background: 'black',
        captureMode: 'stack',
        flashMode: 'M',
        scoopOn: false,
        ledOn: false,
        apertureOffsetSteps: 6, // stop down to increase power demand
      },
      profile,
    );
    expect(stackHeavy.statusChips.some((c) => c.includes('Mid') && c.includes('5fps'))).toBe(true);
    expect(
      stackHeavy.alerts.some(
        (a) => a.id === 'stack-recycle-caution' || a.id === 'stack-recycle-danger',
      ),
    ).toBe(true);
  });

  it('prevents sunny M + Auto ISO overexposure and fixes active bird OSS mode', () => {
    const sunnyPerched = recommendBird(
      { action: 'perched', focalBand: 'mid', light: 'sunny', priority: 'clean' },
      profile,
    );
    expect(sunnyPerched.shutterDenom).toBeGreaterThanOrEqual(500);
    expect(sunnyPerched.statusChips).toContain('OSS Mode 1');

    const active = recommendBird(
      { action: 'active', focalBand: 'tele', light: 'overcast', priority: 'clean' },
      profile,
    );
    expect(active.statusChips.some((c) => c.includes('Mode 1 / 3'))).toBe(true);
  });

  it('distinguishes A + Auto ISO Min. SS from actual shutter in travel mode', () => {
    const sunnyStreet = recommendTravel(
      { scene: 'street', focalBand: 'wide', light: 'sunny' },
      profile,
    );
    expect(sunnyStreet.shutterRole).toBe('minAutoSs');
    expect(sunnyStreet.estimatedActualShutterLabel).toContain('實拍');

    const nightTele = recommendTravel(
      { scene: 'portrait', focalBand: 'tele', light: 'night' },
      profile,
    );
    expect(nightTele.shutterRole).toBe('minAutoSs');
    expect(nightTele.alerts.some((a) => a.id === 'travel-shutter-drop')).toBe(true);
  });
});

describe('Import validation & sanitization', () => {
  const base = cloneDefaultProfile();

  it('accepts partial calibration patches and clamps invalid numbers safely', () => {
    const patchJson = JSON.stringify({
      schemaVersion: 1,
      body: { birdMaxCleanIso: 4800, sensorWidthMm: -10 },
      flash: { rigBaselines: { macro_1_0x: { baseFlashEv: -3.5 } } },
    });
    const res = parseAndSanitizeImport(patchJson, base);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.mode).toBe('patch');
      expect(res.profile.body.birdMaxCleanIso).toBe(4800);
      expect(res.profile.body.sensorWidthMm).toBe(10); // clamped to safe minimum
      expect(res.profile.flash.rigBaselines.macro_1_0x.baseFlashEv).toBe(-3.5);
      // untouched fields preserved from base
      expect(res.profile.flash.rigBaselines.macro_0_5x.baseFlashEv).toBe(
        base.flash.rigBaselines.macro_0_5x.baseFlashEv,
      );
    }
  });

  it('accepts legacy suggested_base_flash_ev JSON directly', () => {
    const legacy = JSON.stringify({
      suggested_base_flash_ev: { macro_1_0x: -3.8, dcr_max: -4.4 },
    });
    const res = parseAndSanitizeImport(legacy, base);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.isAnalyzerOutput).toBe(true);
      expect(res.profile.flash.rigBaselines.macro_1_0x.baseFlashEv).toBe(-3.8);
      expect(res.profile.flash.rigBaselines.dcr_max.baseFlashEv).toBe(-4.4);
    }
  });

  it('enforces diffraction caution/danger ordering and detects analyzer output', () => {
    const inverted = JSON.stringify({
      schemaVersion: 1,
      body: { diffractionCautionRatio: 7.0, diffractionDangerRatio: 5.5 },
      optics: { birdMinFAtMid: 6.3, birdMinFAtTele: 5.6 },
      analysisSummary: { natural: null },
      feedback: [],
    });
    const res = parseAndSanitizeImport(inverted, base);
    expect(res.ok).toBe(true);
    if (res.ok) {
      expect(res.isAnalyzerOutput).toBe(true);
      expect(res.profile.body.diffractionDangerRatio).toBeGreaterThan(
        res.profile.body.diffractionCautionRatio,
      );
      expect(res.profile.optics.birdMinFAtTele).toBeGreaterThanOrEqual(
        res.profile.optics.birdMinFAtMid,
      );
    }
  });
});

describe('Macro ambient overexposure & travel closeup summary', () => {
  const profile = cloneDefaultProfile();

  it('flags danger alert when sunny macro ambient light overexposes even at 1/250s ISO 100', () => {
    const rec = recommendMacro(
      {
        magKey: 'macro_0_25x',
        ambientLight: 'sunny',
        reflectance: 'neutral',
        background: 'black',
        captureMode: 'single',
        flashMode: 'M',
        scoopOn: true,
        ledOn: false,
        apertureOffsetSteps: -6, // open wide to force ambient overexposure
      },
      profile,
    );
    expect(rec.macroMetrics!.ambientUnderexposeEv).toBeLessThan(-0.1);
    expect(rec.alerts.some((a) => a.id === 'macro-ambient-overexposed')).toBe(true);
  });

  it('locks closeup25 condition summary to 25mm regardless of stale focalBand', () => {
    const rec = recommendTravel(
      { scene: 'closeup25', focalBand: 'tele', light: 'indoor' },
      profile,
    );
    expect(rec.conditionSummary).toContain('25mm');
    expect(rec.conditionSummary).not.toContain('tele');
  });
});
