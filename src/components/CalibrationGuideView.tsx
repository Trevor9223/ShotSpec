import { CheckSquare, ClipboardText, Square } from '@phosphor-icons/react';

interface CalibrationGuideViewProps {
  checks: Record<string, boolean>;
  onToggle: (id: string) => void;
  onReset: () => void;
}

const GUIDE_SECTIONS: Array<{
  title: string;
  desc: string;
  items: Array<{ id: string; text: string }>;
}> = [
  {
    title: '1. 拍攝前鎖定固定常數（必做）',
    desc: '所有微距標定都在一般室內光下進行，確保關閃燈時拍出來幾乎全黑。',
    items: [
      { id: 'prep-body', text: 'Sony A7 V：M 模式、機械快門 1/250s、ISO 200、白平衡 5500K、關閉 DRO' },
      { id: 'prep-flash', text: 'TT685II-S：切至手動 M 模式、裝上瓜哥馬蹄罩 3 代與專用反光兜' },
      { id: 'prep-target', text: '準備固定無強烈反光目標（18% 灰卡、霧面牛皮紙或深綠葉片），先關閉 10W LED' },
    ],
  },
  {
    title: '2. 間尺實測 DCR-250 真實倍率（2 張）',
    desc: '取代理論推估，直接量出你的實際最高與最低放大倍率。',
    items: [
      { id: 'ruler-inf', text: '裝上 DCR-250，90mm 對焦轉至無限遠，平拍毫米間尺 1 張，讀橫向總寬度 (mm)' },
      { id: 'ruler-min', text: '裝上 DCR-250，90mm 對焦轉至最近對焦，平拍毫米間尺 1 張，將兩個數字填入「校準微調 → 間尺換算器」' },
    ],
  },
  {
    title: '3. 燈頭焦段 28mm vs 35mm 對照（2 張，20 秒）',
    desc: '確認你手上大號馬蹄罩 3 代在哪個固定燈頭焦段散光最均勻且省電。',
    items: [
      { id: 'zoom-28', text: '90mm 裸鏡 1:1、F/11、1/16，TT685II-S Zoom 設 28mm 拍 1 張' },
      { id: 'zoom-35', text: '完全同距離同設定，Zoom 改設 35mm 再拍 1 張（對比邊緣均勻度與亮度，預設推薦 35mm）' },
    ],
  },
  {
    title: '4. 三組閃燈階梯標定（11 張）',
    desc: '固定距離與光圈，只依序調整神牛手動出力。每換組前可拍一張手寫代號分隔照。',
    items: [
      { id: 'grp-1', text: '組 1（90mm 裸鏡 1:1，F/11）：依序拍 1/32、1/16、1/8、1/4（共 4 張）' },
      { id: 'grp-2', text: '組 2（90mm 裸鏡 0.5x 半微距，F/8）：依序拍 1/32、1/16、1/8（共 3 張）' },
      { id: 'grp-3', text: '組 3（90mm + DCR-250 最近對焦，F/8）：依序拍 1/32、1/16、1/8、1/4（共 4 張）' },
    ],
  },
  {
    title: '5. 反光兜與 10W LED 滲光對照（3 張）',
    desc: '量化配件光損與連續光滲入鬼影臨界點。',
    items: [
      { id: 'scoop-off', text: '拆掉專用反光兜（只留馬蹄罩），用組 1 設定拍 1/16 對照 1 張' },
      { id: 'led-fast', text: '關閃燈、開 10W LED 最亮，用組 1 距離與 F/11、ISO 200、1/250s 拍 1 張' },
      { id: 'led-slow', text: '同上條件將快門放慢至 1/60s 再拍 1 張，檢查亮度與白平衡色偏' },
    ],
  },
  {
    title: '6. 匯入結果（雙軌任選，免手填 CSV）',
    desc: '方式 A（最快）：在相機回看直方圖挑出最準出力，直接去「校準微調 → 標定試拍直覺選檔」30 秒搞定。方式 B（精準自動測光）：將照片丟進 macro_1_0x / macro_0_5x / dcr_max（可另放 scoop_off、led_only）資料夾，並把舊相丟進自然光資料夾（失敗照放 rejects 子資料夾），執行腳本直出可匯入的 calibrated.json。',
    items: [
      { id: 'old-bird', text: '自然光資料夾：FE 200-600mm 與 Tamron 25-200mm 原圖或 JPG 混放即可（腳本依鏡頭 EXIF 自動分鏡並剔除閃燈相）' },
      { id: 'old-rejects', text: '反面樣本（選用）：把「糊掉／高噪不能接受」的照片放到 rejects/ 子資料夾供腳本對照安全邊界' },
      { id: 'run-import', text: '執行：python tools/calibrate_analyzer.py --macro-dir ./cal_macro --natural-dir ./cal_natural --out-json calibrated.json，再由手機「校準微調 → 從檔案匯入 JSON」' },
    ],
  },
];

export function CalibrationGuideView({
  checks,
  onToggle,
  onReset,
}: CalibrationGuideViewProps) {
  const total = GUIDE_SECTIONS.reduce((sum, s) => sum + s.items.length, 0);
  const done = GUIDE_SECTIONS.reduce(
    (sum, s) => sum + s.items.filter((item) => checks[item.id]).length,
    0,
  );

  return (
    <div className="space-y-3">
      <div className="hud-card p-3.5">
        <div className="flex items-center justify-between gap-2">
          <div className="flex items-center gap-2">
            <ClipboardText
              size={20}
              weight="bold"
              style={{ color: 'var(--ss-accent)' }}
              aria-hidden="true"
            />
            <h2 className="text-[15px] font-bold">15 分鐘標定試拍 SOP 清單</h2>
          </div>
          <span
            className="font-readout rounded-full border px-2.5 py-0.5 text-[12px] font-bold"
            style={{
              backgroundColor: 'var(--ss-surface-elev)',
              borderColor: 'var(--ss-border)',
              color: done === total ? 'var(--ss-ok)' : 'var(--ss-accent)',
            }}
          >
            {done} / {total}
          </span>
        </div>
        <p className="mt-1.5 text-[12px] leading-snug" style={{ color: 'var(--ss-text-muted)' }}>
          勾選進度會自動保存在本機。拍完後搭配專案內建的{' '}
          <code className="font-readout">tools/calibrate_analyzer.py</code>{' '}
          腳本分析，即可精準回填真實光量常數。
        </p>
        {done > 0 && (
          <button
            type="button"
            onClick={onReset}
            className="mt-2 rounded-md border px-2.5 py-1 text-[11px] font-semibold"
            style={{ borderColor: 'var(--ss-border)', color: 'var(--ss-text-muted)' }}
          >
            重設所有勾選
          </button>
        )}
      </div>

      {GUIDE_SECTIONS.map((sec) => (
        <section key={sec.title} className="hud-card space-y-2 p-3.5">
          <div>
            <h3 className="text-[14px] font-bold">{sec.title}</h3>
            <p className="mt-0.5 text-[12px]" style={{ color: 'var(--ss-text-muted)' }}>
              {sec.desc}
            </p>
          </div>
          <ul className="space-y-1.5">
            {sec.items.map((item) => {
              const checked = Boolean(checks[item.id]);
              return (
                <li key={item.id}>
                  <button
                    type="button"
                    aria-pressed={checked}
                    onClick={() => onToggle(item.id)}
                    className="flex min-h-[44px] w-full items-start gap-2.5 rounded-lg border px-2.5 py-2 text-left text-[13px] leading-snug"
                    style={{
                      backgroundColor: checked ? 'var(--ss-ok-soft)' : 'var(--ss-surface-elev)',
                      borderColor: checked ? 'var(--ss-ok)' : 'var(--ss-border)',
                    }}
                  >
                    {checked ? (
                      <CheckSquare
                        size={19}
                        weight="fill"
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--ss-ok)' }}
                        aria-hidden="true"
                      />
                    ) : (
                      <Square
                        size={19}
                        weight="regular"
                        className="mt-0.5 shrink-0"
                        style={{ color: 'var(--ss-text-muted)' }}
                        aria-hidden="true"
                      />
                    )}
                    <span
                      style={{
                        opacity: checked ? 0.78 : 1,
                        textDecoration: checked ? 'line-through' : 'none',
                      }}
                    >
                      {item.text}
                    </span>
                  </button>
                </li>
              );
            })}
          </ul>
        </section>
      ))}
    </div>
  );
}
