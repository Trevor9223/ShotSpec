import { Flashlight, ShieldCheck } from '@phosphor-icons/react';
import type {
  BackgroundMood,
  BirdAction,
  BirdFocalBand,
  BirdInputs,
  BirdLight,
  BirdPriority,
  DcrInputs,
  DcrMagKey,
  FlashMode,
  MacroAmbientLight,
  MacroCaptureMode,
  MacroInputs,
  MacroMagKey,
  SubjectReflectance,
  TravelFocalBand,
  TravelInputs,
  TravelLight,
  TravelScene,
} from '../types/calibration';

function OptionRow<T extends string>({
  label,
  options,
  value,
  onSelect,
  flashAccent = false,
}: {
  label: string;
  options: Array<{ id: T; text: string; sub?: string; disabled?: boolean }>;
  value: T;
  onSelect: (next: T) => void;
  flashAccent?: boolean;
}) {
  const colsClass =
    options.length === 2
      ? 'grid-cols-2'
      : options.length === 3
        ? 'grid-cols-3'
        : 'grid-cols-2 sm:grid-cols-4';

  return (
    <div className="space-y-1.5">
      <div
        className="text-[12px] font-semibold tracking-wide"
        style={{ color: 'var(--ss-text-muted)' }}
      >
        {label}
      </div>
      <div className={`grid gap-2 ${colsClass}`}>
        {options.map((opt) => {
          const active = value === opt.id;
          return (
            <button
              key={opt.id}
              type="button"
              disabled={opt.disabled}
              aria-pressed={active}
              onClick={() => onSelect(opt.id)}
              className={`hud-btn ${flashAccent ? 'hud-btn-flash' : ''} flex flex-col items-center justify-center px-2 py-1.5 text-center disabled:cursor-not-allowed disabled:opacity-35`}
            >
              <span className="text-[13px] font-bold leading-tight">{opt.text}</span>
              {opt.sub && (
                <span className="mt-0.5 text-[11px] leading-tight opacity-85">
                  {opt.sub}
                </span>
              )}
            </button>
          );
        })}
      </div>
    </div>
  );
}

export function BirdConditionMatrix({
  inputs,
  onChange,
}: {
  inputs: BirdInputs;
  onChange: (next: BirdInputs) => void;
}) {
  return (
    <section aria-label="打雀現場條件" className="hud-card space-y-3.5 p-3.5">
      <OptionRow<BirdAction>
        label="主體動態"
        value={inputs.action}
        onSelect={(action) => onChange({ ...inputs, action })}
        options={[
          { id: 'perched', text: '停棲靜止', sub: '安全快門' },
          { id: 'active', text: '跳動理毛', sub: '1/800s+' },
          { id: 'flight', text: '飛版振翅', sub: '1/2000s+' },
        ]}
      />
      <OptionRow<BirdFocalBand>
        label="常用焦段"
        value={inputs.focalBand}
        onSelect={(focalBand) => onChange({ ...inputs, focalBand })}
        options={[
          { id: 'mid', text: '200–350mm', sub: 'F/5.6' },
          { id: 'tele', text: '400–600mm', sub: 'F/6.3' },
        ]}
      />
      <OptionRow<BirdLight>
        label="環境光線"
        value={inputs.light}
        onSelect={(light) => onChange({ ...inputs, light })}
        options={[
          { id: 'sunny', text: '晴天直射' },
          { id: 'overcast', text: '陰天林緣' },
          { id: 'dim', text: '晨昏密林' },
        ]}
      />
      <OptionRow<BirdPriority>
        label="畫質取向"
        value={inputs.priority}
        onSelect={(priority) => onChange({ ...inputs, priority })}
        options={[
          { id: 'clean', text: '低噪畫質優先' },
          { id: 'freeze', text: '極致凝結優先' },
        ]}
      />
    </section>
  );
}

function MacroSharedControls({
  ambientLight,
  reflectance,
  background,
  captureMode,
  flashMode,
  scoopOn,
  ledOn,
  onPatch,
}: {
  ambientLight: MacroAmbientLight;
  reflectance: SubjectReflectance;
  background: BackgroundMood;
  captureMode: MacroCaptureMode;
  flashMode: FlashMode;
  scoopOn: boolean;
  ledOn: boolean;
  onPatch: (
    patch: Partial<{
      ambientLight: MacroAmbientLight;
      reflectance: SubjectReflectance;
      background: BackgroundMood;
      captureMode: MacroCaptureMode;
      flashMode: FlashMode;
      scoopOn: boolean;
      ledOn: boolean;
    }>,
  ) => void;
}) {
  return (
    <>
      <OptionRow<MacroAmbientLight>
        label="現場環境光"
        value={ambientLight}
        onSelect={(val) => onPatch({ ambientLight: val })}
        options={[
          { id: 'sunny', text: '晴天強光', sub: 'EV ≈ 14' },
          { id: 'shaded', text: '陰天林蔭', sub: 'EV ≈ 11' },
          { id: 'dark', text: '暗林夜拍', sub: 'EV ≈ 6.5' },
        ]}
      />
      <OptionRow<SubjectReflectance>
        label="主體反光"
        value={reflectance}
        onSelect={(val) => onPatch({ reflectance: val })}
        options={[
          { id: 'dark', text: '深色甲蟲', sub: '低反光' },
          { id: 'neutral', text: '一般昆蟲', sub: '中性灰' },
          { id: 'bright', text: '白花／亮殼', sub: '防爆高光' },
        ]}
      />
      <OptionRow<BackgroundMood>
        label="背景目標"
        value={background}
        onSelect={(val) => onPatch({ background: val })}
        options={[
          { id: 'black', text: '純黑壓暗', sub: '-3 EV' },
          { id: 'balanced', text: '自然綠意', sub: '-1.2 EV' },
          { id: 'ambient', text: '明亮融合', sub: '-0.4 EV' },
        ]}
      />
      <OptionRow<MacroCaptureMode>
        label="拍攝方式"
        value={captureMode}
        onSelect={(val) => onPatch({ captureMode: val })}
        options={[
          { id: 'single', text: '單張精拍', sub: '畫質優先' },
          { id: 'stack', text: '手持疊片連拍', sub: 'AA 電 Mid 5fps' },
        ]}
      />
      <div className="space-y-1.5">
        <div
          className="text-[12px] font-semibold tracking-wide"
          style={{ color: 'var(--ss-text-muted)' }}
        >
          閃燈與補光配件
        </div>
        <div className="grid grid-cols-3 gap-2">
          <button
            type="button"
            aria-pressed={flashMode === 'M'}
            onClick={() => onPatch({ flashMode: flashMode === 'M' ? 'TTL' : 'M' })}
            className="hud-btn hud-btn-flash flex flex-col items-center justify-center px-2 py-1.5"
          >
            <span className="text-[13px] font-bold">
              {flashMode === 'M' ? '閃燈 M' : '閃燈 TTL'}
            </span>
            <span className="text-[11px] opacity-85">點按切換</span>
          </button>

          <button
            type="button"
            aria-pressed={scoopOn}
            onClick={() => onPatch({ scoopOn: !scoopOn })}
            className="hud-btn flex flex-col items-center justify-center gap-0.5 px-2 py-1.5"
          >
            <span className="inline-flex items-center gap-1 text-[13px] font-bold">
              <ShieldCheck size={15} weight="bold" aria-hidden="true" />
              反光兜
            </span>
            <span className="text-[11px] opacity-85">{scoopOn ? '已安裝' : '已拆除'}</span>
          </button>

          <button
            type="button"
            aria-pressed={ledOn}
            onClick={() => onPatch({ ledOn: !ledOn })}
            className="hud-btn flex flex-col items-center justify-center gap-0.5 px-2 py-1.5"
          >
            <span className="inline-flex items-center gap-1 text-[13px] font-bold">
              <Flashlight size={15} weight="bold" aria-hidden="true" />
              10W LED
            </span>
            <span className="text-[11px] opacity-85">{ledOn ? '開啟中' : '已關閉'}</span>
          </button>
        </div>
      </div>
    </>
  );
}

export function MacroConditionMatrix({
  inputs,
  onChange,
}: {
  inputs: MacroInputs;
  onChange: (next: MacroInputs) => void;
}) {
  return (
    <section aria-label="昆蟲微距現場條件" className="hud-card space-y-3.5 p-3.5">
      <OptionRow<MacroMagKey>
        label="放大倍率（90mm 裸鏡）"
        value={inputs.magKey}
        onSelect={(magKey) => onChange({ ...inputs, magKey, apertureOffsetSteps: 0 })}
        options={[
          { id: 'macro_0_25x', text: '約 1:4', sub: '0.25x' },
          { id: 'macro_0_5x', text: '約 1:2', sub: '0.5x' },
          { id: 'macro_1_0x', text: '原生 1:1', sub: '最近對焦' },
        ]}
      />
      <MacroSharedControls
        ambientLight={inputs.ambientLight}
        reflectance={inputs.reflectance}
        background={inputs.background}
        captureMode={inputs.captureMode}
        flashMode={inputs.flashMode}
        scoopOn={inputs.scoopOn}
        ledOn={inputs.ledOn}
        onPatch={(patch) => onChange({ ...inputs, ...patch })}
      />
    </section>
  );
}

export function DcrConditionMatrix({
  inputs,
  mags,
  onChange,
}: {
  inputs: DcrInputs;
  mags: { min: number; mid: number; max: number };
  onChange: (next: DcrInputs) => void;
}) {
  return (
    <section aria-label="DCR-250 超微距現場條件" className="hud-card space-y-3.5 p-3.5">
      <OptionRow<DcrMagKey>
        label="放大倍率（90mm + DCR-250）"
        value={inputs.magKey}
        onSelect={(magKey) => onChange({ ...inputs, magKey, apertureOffsetSteps: 0 })}
        options={[
          { id: 'dcr_min', text: '遠端無限遠', sub: `≈ ${mags.min.toFixed(2)}x` },
          { id: 'dcr_mid', text: '中段對焦', sub: `≈ ${mags.mid.toFixed(2)}x` },
          { id: 'dcr_max', text: '極限最近', sub: `≈ ${mags.max.toFixed(2)}x` },
        ]}
      />
      <MacroSharedControls
        ambientLight={inputs.ambientLight}
        reflectance={inputs.reflectance}
        background={inputs.background}
        captureMode={inputs.captureMode}
        flashMode={inputs.flashMode}
        scoopOn={inputs.scoopOn}
        ledOn={inputs.ledOn}
        onPatch={(patch) => onChange({ ...inputs, ...patch })}
      />
    </section>
  );
}

export function TravelConditionMatrix({
  inputs,
  onChange,
}: {
  inputs: TravelInputs;
  onChange: (next: TravelInputs) => void;
}) {
  return (
    <section aria-label="旅行日常現場條件" className="hud-card space-y-3.5 p-3.5">
      <OptionRow<TravelScene>
        label="拍攝場景"
        value={inputs.scene}
        onSelect={(scene) =>
          onChange({
            ...inputs,
            scene,
            focalBand: scene === 'closeup25' ? 'wide' : inputs.focalBand,
          })
        }
        options={[
          { id: 'street', text: '風景街拍' },
          { id: 'portrait', text: '人像同行' },
          { id: 'action', text: '動態抓拍' },
          { id: 'closeup25', text: '25mm 近拍', sub: '0.16m' },
        ]}
      />
      <OptionRow<TravelFocalBand>
        label={inputs.scene === 'closeup25' ? '主要焦段（近拍鎖定 25mm）' : '主要焦段'}
        value={inputs.scene === 'closeup25' ? 'wide' : inputs.focalBand}
        onSelect={(focalBand) => onChange({ ...inputs, focalBand })}
        options={[
          { id: 'wide', text: '25–50mm', sub: 'F/2.8–4' },
          {
            id: 'normal',
            text: '50–120mm',
            sub: 'F/4.5',
            disabled: inputs.scene === 'closeup25',
          },
          {
            id: 'tele',
            text: '120–200mm',
            sub: 'F/5.6',
            disabled: inputs.scene === 'closeup25',
          },
        ]}
      />
      <OptionRow<TravelLight>
        label="光線環境"
        value={inputs.light}
        onSelect={(light) => onChange({ ...inputs, light })}
        options={[
          { id: 'sunny', text: '戶外晴天' },
          { id: 'indoor', text: '室內陰天' },
          { id: 'night', text: '夜間弱光' },
        ]}
      />
    </section>
  );
}
