# ShotSpec Design System — Tactical Viewfinder HUD

本文件依 `ui-ux-pro-max` 設計規範制定，專為 **戶外強光打雀、夜間林下微距、單手手機快操作** 之固定器材輔助工具設計。

## 1. 風格定位

- **視覺隱喻**：Sony Alpha 機頂觀景窗儀表（Tactical Viewfinder HUD），借鑒 `Dark Mode (OLED)` 與 `Data-Dense Dashboard` 的高辨識秩序感。
- **反模版原則**：無花俏漸層背景、無裝飾性浮動動畫、無多餘卡片陰影、不使用 Emoji 作為功能或狀態圖示。
- **資訊層級**：數字永遠優先於文字；讀數採等寬對齊字體（`tabular-nums`），條件切換時版面零位移。

## 2. 雙環境高對比語意色票（Semantic Tokens）

| Token | 夜間／林下微距（`dark`，預設） | 戶外烈日強光（`sunlight`） | 用途與對比說明 |
|---|---|---|---|
| `--ss-bg` | `#090A0D` | `#F4F5F7` | 主背景（OLED 省電／戶外白底抗反光） |
| `--ss-surface` | `#12151B` | `#FFFFFF` | 主要儀表卡片表面 |
| `--ss-surface-elev` | `#1A1E27` | `#E8ECF1` | 次級按鍵／資訊膠囊表面 |
| `--ss-border` | `#2A3140` | `#CBD5E1` | 1px 清晰結構分隔線 |
| `--ss-text` | `#F8FAFC` | `#090D16` | 主讀數與標題（對比度 ≥ 16:1） |
| `--ss-text-muted` | `#B8C2D1` | `#334155` | 欄位標籤與次要說明（對比度 ≥ 8:1） |
| `--ss-accent` | `#F59E0B` | `#C2410C` | Sony Alpha 琥珀橘（作用中狀態／核心強調） |
| `--ss-on-accent` | `#090A0D` | `#FFFFFF` | 強調色按鈕內文字 |
| `--ss-flash` | `#38BDF8` | `#0369A1` | 閃燈出力與 TTL 讀數專用色（氙氣青） |
| `--ss-ok` | `#22C55E` | `#15803D` | 甜蜜點綠燈 |
| `--ss-warn` | `#F59E0B` | `#B45309` | 臨界可用／注意黃燈 |
| `--ss-danger` | `#EF4444` | `#B91C1C` | 繞射警戒／硬體衝突紅燈 |

## 3. 字體與排版階層

- **數值讀數**：`ui-monospace, 'SF Mono', 'JetBrains Mono', Menlo, Consolas, monospace`，強制 `font-variant-numeric: tabular-nums`。
- **介面繁體中文**：`system-ui, -apple-system, 'PingFang TC', 'Noto Sans TC', 'Microsoft JhengHei', sans-serif`。
- **字級節奏**：
  - 核心曝光數值（光圈／快門／ISO）：`26px–30px` Bold
  - 閃燈核心出力：`22px–26px` Bold
  - 區塊標題：`14px–16px` SemiBold
  - 按鍵與內文：`14px–15px` Medium（避免戶外看不清的微小字）
  - 標籤與輔助單位：`12px` Medium（絕不低於 `11px`）

## 4. 單手觸控與無障礙規範

- **觸控最小尺寸**：所有條件按鈕、底部導覽與微調步進鍵均 ≥ `48px` 高（符合 Android 48dp 與 iOS 44pt 雙標準）。
- **間距節奏**：相鄰可點擊元素間距 ≥ `8px`（`gap-2`），頁面採 `4/8px` 網格。
- **圖示規範**：統一使用 `@phosphor-icons/react`（線性/填滿階層清晰）；純裝飾圖示必加 `aria-hidden="true"`，獨立圖示按鈕必備 `aria-label`。
- **安全區與視口**：採用 `100dvh` 並支援 `env(safe-area-inset-top/bottom/left/right)`，避免 iOS 動態島與底部 Home 條遮擋導覽列。
- **狀態與動效**：`touch-action: manipulation` 消除 300ms 點擊延遲；狀態切換 ≤ `150ms`，並完整尊重 `prefers-reduced-motion: reduce`。
- **非僅靠顏色判讀**：綠／黃／紅護欄一律搭配對應 Phosphor 圖示與明確中文標籤（例如「甜蜜點」「臨界可用」「繞射警戒」）。
