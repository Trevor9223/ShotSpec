import { useMemo, useState } from 'react';
import { AdjustmentCompass } from './components/AdjustmentCompass';
import { BottomNav } from './components/BottomNav';
import { CalibrationGuideView } from './components/CalibrationGuideView';
import { CalibrationLabView } from './components/CalibrationLabView';
import {
  BirdConditionMatrix,
  DcrConditionMatrix,
  MacroConditionMatrix,
  TravelConditionMatrix,
} from './components/ConditionMatrix';
import { HeaderBar } from './components/HeaderBar';
import { MemoryRecallView } from './components/MemoryRecallView';
import { ModeSwitcher } from './components/ModeSwitcher';
import { ReadoutDeck } from './components/ReadoutDeck';
import {
  recommendBird,
  recommendDcr,
  recommendMacro,
  recommendTravel,
} from './engine/recommend';
import { useCalibrationStore } from './hooks/useCalibrationStore';
import type {
  AppTab,
  BirdInputs,
  DcrInputs,
  MacroInputs,
  RigKey,
  ShootMode,
  TravelInputs,
} from './types/calibration';

export default function App() {
  const store = useCalibrationStore();
  const [tab, setTab] = useState<AppTab>('calc');
  const [mode, setMode] = useState<ShootMode>('macro');

  const [birdInputs, setBirdInputs] = useState<BirdInputs>({
    action: 'perched',
    focalBand: 'tele',
    light: 'overcast',
    priority: 'clean',
  });

  const [macroInputs, setMacroInputs] = useState<MacroInputs>({
    magKey: 'macro_1_0x',
    ambientLight: 'shaded',
    reflectance: 'neutral',
    background: 'black',
    captureMode: 'single',
    flashMode: 'M',
    scoopOn: true,
    ledOn: false,
    apertureOffsetSteps: 0,
  });

  const [dcrInputs, setDcrInputs] = useState<DcrInputs>({
    magKey: 'dcr_max',
    ambientLight: 'shaded',
    reflectance: 'neutral',
    background: 'black',
    captureMode: 'single',
    flashMode: 'M',
    scoopOn: true,
    ledOn: false,
    apertureOffsetSteps: 0,
  });

  const [travelInputs, setTravelInputs] = useState<TravelInputs>({
    scene: 'street',
    focalBand: 'normal',
    light: 'sunny',
  });

  const recommendation = useMemo(() => {
    switch (mode) {
      case 'bird':
        return recommendBird(birdInputs, store.profile);
      case 'macro':
        return recommendMacro(macroInputs, store.profile);
      case 'dcr250':
        return recommendDcr(dcrInputs, store.profile);
      case 'travel':
        return recommendTravel(travelInputs, store.profile);
    }
  }, [mode, birdInputs, macroInputs, dcrInputs, travelInputs, store.profile]);

  const handleStepAperture = (delta: number) => {
    if (mode === 'macro') {
      setMacroInputs((prev) => ({
        ...prev,
        apertureOffsetSteps: Math.max(-12, Math.min(12, prev.apertureOffsetSteps + delta)),
      }));
    } else if (mode === 'dcr250') {
      setDcrInputs((prev) => ({
        ...prev,
        apertureOffsetSteps: Math.max(-12, Math.min(12, prev.apertureOffsetSteps + delta)),
      }));
    }
  };

  const handleRecordFeedback = (
    biasEv: number,
    applyToRig: boolean,
    rigKey?: RigKey,
  ) => {
    store.addFeedback(
      {
        mode,
        rigKey,
        conditionSummary: recommendation.conditionSummary,
        biasEv,
        applied: applyToRig && Boolean(rigKey),
      },
      applyToRig,
    );
  };

  return (
    <div className="app-shell">
      <HeaderBar
        theme={store.theme}
        onToggleTheme={store.toggleTheme}
        bodyName={store.profile.body.modelName}
      />

      <main className="mx-auto max-w-xl space-y-3 px-3 pt-3 pb-24">
        {tab === 'calc' && (
          <>
            <ModeSwitcher mode={mode} onChange={setMode} />
            <ReadoutDeck
              rec={recommendation}
              onStepAperture={handleStepAperture}
              minF={store.profile.optics.tamron90MinNominalF}
              maxF={store.profile.optics.tamron90MaxNominalF}
            />
            {mode === 'bird' && (
              <BirdConditionMatrix inputs={birdInputs} onChange={setBirdInputs} />
            )}
            {mode === 'macro' && (
              <MacroConditionMatrix inputs={macroInputs} onChange={setMacroInputs} />
            )}
            {mode === 'dcr250' && (
              <DcrConditionMatrix
                inputs={dcrInputs}
                mags={{
                  min: store.profile.optics.dcr250MinMag,
                  mid: store.profile.optics.dcr250MidMag,
                  max: store.profile.optics.dcr250MaxMag,
                }}
                onChange={setDcrInputs}
              />
            )}
            {mode === 'travel' && (
              <TravelConditionMatrix inputs={travelInputs} onChange={setTravelInputs} />
            )}
            <AdjustmentCompass
              rec={recommendation}
              onRecordFeedback={handleRecordFeedback}
            />
          </>
        )}

        {tab === 'recall' && <MemoryRecallView profile={store.profile} />}

        {tab === 'calibrate' && (
          <CalibrationLabView
            profile={store.profile}
            feedback={store.feedback}
            onUpdateProfile={store.updateProfile}
            onResetProfile={store.resetProfileToDefault}
            onExportJson={store.exportBackupJson}
            onImportJson={store.importBackupJson}
            onClearFeedback={store.clearFeedback}
            onApplyAverageFeedback={store.applyAverageRigFeedback}
          />
        )}

        {tab === 'guide' && (
          <CalibrationGuideView
            checks={store.guideChecks}
            onToggle={store.toggleGuideCheck}
            onReset={store.resetGuideChecks}
          />
        )}
      </main>

      <BottomNav tab={tab} onChange={setTab} />
    </div>
  );
}
