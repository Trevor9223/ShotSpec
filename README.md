# ShotSpec — 個人離線攝影參數輔助 PWA

專為固定器材組合（Sony A7 V ＋ FE 200-600mm G OSS ／ Tamron 25-200mm G2 ／ Tamron 90mm F/2.8 MACRO ＋ Raynox DCR-250 ＋ Godox TT685II-S ＋ 馬蹄罩與 10W LED 補光組）打造的戶外即場參數輔助與雙軌校準工具。

- **線上網址**：`https://trevor9223.github.io/ShotSpec/`
- **離線優先**：支援 iOS Safari 與 Android Chrome「加入主畫面（Add to Home Screen）」，郊外無網路環境可 100% 離線使用。
- **跨雙機同步**：校準參數與實拍回饋皆保存在手機本機（`localStorage`），支援 JSON 一鍵下載／剪貼簿複製匯出與安全合併匯入。

---

## 手機安裝離線 PWA 方式

- **iOS（Safari）**：打開 `https://trevor9223.github.io/ShotSpec/` → 點底部「分享（Share）」圖示 → 選「加入主畫面（Add to Home Screen）」。
- **Android（Chrome）**：打開 `https://trevor9223.github.io/ShotSpec/` → 點右上角選單 `⋮` → 選「加到主畫面（Add to Home screen）」或「安裝應用程式（Install app）」。

---

## 本機開發與校準腳本

```powershell
# 啟動本機開發伺服器（同區網手機可直接連線預覽）
npm.cmd run dev

# 執行光學、閃燈與匯入防呆單元測試
npm.cmd run test

# 本機相片 EXIF 習慣分析與微距自動測光標定（不會上傳任何相片）
python tools/calibrate_analyzer.py --self-test
python tools/calibrate_analyzer.py --macro-dir ./cal_macro --natural-dir ./cal_natural --out-json calibrated.json
```

> `.gitignore` 已預設封鎖所有本機測試相片（RAW / JPG / PNG）、標定資料夾、CSV 與個人校準備份 JSON，確保私隱資料不會被誤推至公開倉庫。

---

## 日常改版推送（獨立 `.git-shotspec` 目錄）

本專案使用獨立 `--git-dir=.git-shotspec` 綁定遠端倉庫：

```powershell
npm.cmd run git:status
git --git-dir=.git-shotspec --work-tree=. add .
git --git-dir=.git-shotspec --work-tree=. commit -m "chore: update ShotSpec"
npm.cmd run git:push
```

推送至 `main` 分支後，GitHub Actions 會自動執行測試、打包 `/ShotSpec/` 子路徑 PWA 並更新 GitHub Pages。
