#!/usr/bin/env python3
# -*- coding: utf-8 -*-
"""
ShotSpec 本機自動校準分析腳本（支援 Python 3.12 標準庫；裝有 Pillow 時自動啟用影像測光）

功能：
1. --natural-dir <folder> : 遞迴掃描自然光 JPEG / Sony ARW 內嵌 EXIF（焦距／光圈／快門／ISO／
   LensModel／LensSpecification／Flash），精準區分 FE 200-600mm（含 200mm 端）、
   Tamron 25-200mm（含 200mm 端）與 Tamron 90mm MACRO，自動過濾閃燈照片並分離
   rejects/bad/fail 反面樣本子資料夾。
2. --macro-dir <folder>   : 免填 CSV 自動測光標定！將試拍放入對應子資料夾：
     - macro_1_0x (或 1_1x)   預設階梯 1/32, 1/16, 1/8, 1/4
     - macro_0_5x (或 2_0.5x) 預設階梯 1/32, 1/16, 1/8
     - dcr_max    (或 3_dcr)  預設階梯 1/32, 1/16, 1/8, 1/4
     - scoop_off  (選用)      對比反光兜增益 EV
     - led_only   (選用)      推算 10W LED 等效 EV100
   若檔名內含神牛出力標記（如 `1-16`, `1_8+0.3`, `1-32+0.7`）將優先覆寫預設階梯順序。
3. --macro-csv <csv_path> : 向下相容 CSV 模式（支援神牛分數如 `1/16+0.3` 及選填 `image_path` 自動測光）。
4. --out-json <path>      : 直接輸出合法的 ShotSpecBackupPayload（schemaVersion: 1），
   可選配 --base-json <existing_backup.json> 疊加現有手機備份，手機端直接「從檔案匯入 JSON」即可使用！
5. --self-test            : 完整自測（EXIF 鏡頭識別、閃燈過濾、線性亮度插值、JSON 結構完整性）。

用法範例：
  python tools/calibrate_analyzer.py --self-test
  python tools/calibrate_analyzer.py --macro-dir ./cal_macro --natural-dir ./cal_natural --out-json calibrated.json
"""

from __future__ import annotations

import argparse
import copy
import csv
import json
import math
import mmap
import re
import statistics
import struct
import sys
from collections import defaultdict
from datetime import datetime, timezone
from pathlib import Path
from typing import Any, Callable

try:
    from PIL import Image

    HAS_PIL = True
except ImportError:
    HAS_PIL = False

# TIFF / EXIF Tag IDs
TAG_MODEL = 0x0110
TAG_EXIF_IFD = 0x8769
TAG_EXPOSURE_TIME = 0x829A
TAG_FNUMBER = 0x829D
TAG_ISO = 0x8827
TAG_DATE_TIME_ORIG = 0x9003
TAG_FLASH = 0x9209
TAG_FOCAL_LENGTH = 0x920A
TAG_LENS_SPEC = 0xA432
TAG_LENS_MODEL = 0xA434

# 預設 v1.1 完整校準結構（與 src/config/defaultCalibration.ts 保持一致）
DEFAULT_PROFILE: dict[str, Any] = {
    "schemaVersion": 1,
    "updatedAt": "2026-12-23T19:55:00+08:00",
    "notes": "ShotSpec v1.1 預設推估基準",
    "body": {
        "modelName": "Sony A7 V",
        "sensorWidthMm": 35.9,
        "sensorHeightMm": 23.9,
        "megapixels": 33.0,
        "pixelPitchUm": 5.12,
        "cocMm": 0.02,
        "flashSyncSpeedDenom": 250,
        "maxElectronicShutterDenom": 16000,
        "maxMechanicalShutterDenom": 8000,
        "electronicBurstFps": 30,
        "mechanicalBurstFps": 10,
        "diffractionCautionRatio": 5.75,
        "diffractionDangerRatio": 6.85,
        "birdMaxCleanIso": 6400,
        "birdEmergencyIso": 12800,
        "travelMaxCleanIso": 6400,
        "macroMaxCleanIso": 800,
        "handheldStabilityFactor": 1.0,
    },
    "optics": {
        "tamron90MinNominalF": 2.8,
        "tamron90MaxNominalF": 16,
        "hostBellowsFactor": 0.9,
        "diopterDiffractionFactor": 0.12,
        "dcr250MinMag": 0.75,
        "dcr250MidMag": 1.28,
        "dcr250MaxMag": 1.85,
        "birdMinFAtMid": 5.6,
        "birdMinFAtTele": 6.3,
        "travelMinFAtWide": 2.8,
        "travelMinFAtNormal": 4.5,
        "travelMinFAtTele": 5.6,
    },
    "flash": {
        "modelName": "Godox TT685II-S",
        "minPowerStop": -7,
        "recommendedZoomMm": 35,
        "stackRecommendedFps": 5,
        "reflectorScoopGainEv": 0.4,
        "ledEvAt1to1Iso100": 11.0,
        "subjectReflectanceEv": {"dark": 0.5, "neutral": 0.0, "bright": -0.5},
        "ttlFecByReflectance": {"dark": -1.0, "neutral": -0.3, "bright": -0.7},
        "rigBaselines": {
            "macro_0_25x": {
                "label": "90mm 遠距約 1:4",
                "hostMag": 0.25,
                "totalMag": 0.25,
                "workingDistMm": 260,
                "baseFlashEv": -3.0,
                "personalBiasEv": 0,
            },
            "macro_0_5x": {
                "label": "90mm 半微距 1:2",
                "hostMag": 0.5,
                "totalMag": 0.5,
                "workingDistMm": 155,
                "baseFlashEv": -3.67,
                "personalBiasEv": 0,
            },
            "macro_1_0x": {
                "label": "90mm 原生 1:1",
                "hostMag": 1.0,
                "totalMag": 1.0,
                "workingDistMm": 82,
                "baseFlashEv": -4.0,
                "personalBiasEv": 0,
            },
            "dcr_min": {
                "label": "DCR-250 遠端（無限遠對焦）",
                "hostMag": 0.0,
                "totalMag": 0.75,
                "workingDistMm": 118,
                "baseFlashEv": -4.33,
                "personalBiasEv": 0,
            },
            "dcr_mid": {
                "label": "DCR-250 中段",
                "hostMag": 0.5,
                "totalMag": 1.28,
                "workingDistMm": 67,
                "baseFlashEv": -4.33,
                "personalBiasEv": 0,
            },
            "dcr_max": {
                "label": "DCR-250 極限（最近對焦）",
                "hostMag": 1.0,
                "totalMag": 1.85,
                "workingDistMm": 45,
                "baseFlashEv": -4.67,
                "personalBiasEv": 0,
            },
        },
    },
}

DEFAULT_LADDERS: dict[str, list[float]] = {
    "macro_1_0x": [-5.0, -4.0, -3.0, -2.0],  # 1/32, 1/16, 1/8, 1/4
    "macro_0_5x": [-5.0, -4.0, -3.0],        # 1/32, 1/16, 1/8
    "dcr_max": [-5.0, -4.0, -3.0, -2.0],     # 1/32, 1/16, 1/8, 1/4
}

FOLDER_ALIASES: dict[str, str] = {
    "macro_1_0x": "macro_1_0x",
    "1_1x": "macro_1_0x",
    "1x": "macro_1_0x",
    "group1": "macro_1_0x",
    "macro_0_5x": "macro_0_5x",
    "2_0.5x": "macro_0_5x",
    "0.5x": "macro_0_5x",
    "half": "macro_0_5x",
    "group2": "macro_0_5x",
    "dcr_max": "dcr_max",
    "3_dcr": "dcr_max",
    "3_dcr_max": "dcr_max",
    "dcr": "dcr_max",
    "group3": "dcr_max",
    "scoop_off": "scoop_off",
    "no_scoop": "scoop_off",
    "led_only": "led_only",
    "led": "led_only",
}

REJECT_FOLDER_NAMES = {"reject", "rejects", "bad", "fail", "failed", "blur"}
IMAGE_EXTS = {".jpg", ".jpeg", ".png", ".tif", ".tiff"}
RAW_EXTS = {".arw"}
VALID_GODOX_DENOMS = {1, 2, 4, 8, 16, 32, 64, 128}
GOD_POWER_STRICT_RE = re.compile(
    r"^\s*1\s*[/\-_]\s*(1|2|4|8|16|32|64|128)(?:\s*\+\s*(0\.3|0\.7))?\s*$"
)
GOD_POWER_FILENAME_RE = re.compile(
    r"(?:^|[^0-9a-zA-Z])(?:p|pwr|m)?1[-_/](2|4|8|16|32|64|128)(?:\s*\+\s*(0\.3|0\.7))?(?![0-9xX]|[-_][0-9])"
)
GOD_POWER_FULL_FILENAME_RE = re.compile(
    r"(?:^|[^0-9a-zA-Z])(?:p|pwr|m)1[-_/]1(?![0-9xX+])",
    re.IGNORECASE,
)


def compute_effective_aperture(
    nominal_f: float,
    host_mag: float,
    total_mag: float,
    optics_cfg: dict[str, Any],
) -> float:
    """與前端 src/engine/optics.ts 完全一致的解耦式微距有效光圈公式。"""
    k_host = float(optics_cfg.get("hostBellowsFactor", 0.9))
    k_diopter = float(optics_cfg.get("diopterDiffractionFactor", 0.12))
    diopter_gain = max(0.0, total_mag - host_mag)
    multiplier = 1.0 + k_host * max(0.0, host_mag) + k_diopter * diopter_gain
    return nominal_f * multiplier


def _read_u16(data: bytes, offset: int, endian: str) -> int:
    return struct.unpack_from(f"{endian}H", data, offset)[0]


def _read_u32(data: bytes, offset: int, endian: str) -> int:
    return struct.unpack_from(f"{endian}I", data, offset)[0]


def _read_rational(data: bytes, offset: int, endian: str) -> float | None:
    if offset + 8 > len(data):
        return None
    num, den = struct.unpack_from(f"{endian}II", data, offset)
    if den == 0:
        return None
    return num / den


def _parse_ifd(tiff_data: bytes, ifd_offset: int, endian: str) -> dict[int, Any]:
    results: dict[int, Any] = {}
    if ifd_offset + 2 > len(tiff_data):
        return results
    entry_count = _read_u16(tiff_data, ifd_offset, endian)
    for i in range(entry_count):
        base = ifd_offset + 2 + i * 12
        if base + 12 > len(tiff_data):
            break
        tag = _read_u16(tiff_data, base, endian)
        field_type = _read_u16(tiff_data, base + 2, endian)
        count = _read_u32(tiff_data, base + 4, endian)
        val_bytes = tiff_data[base + 8 : base + 12]

        if field_type == 2 and count > 0:  # ASCII
            if count <= 4:
                raw = val_bytes[:count]
            else:
                val_off = struct.unpack(f"{endian}I", val_bytes)[0]
                if val_off + count > len(tiff_data):
                    continue
                raw = tiff_data[val_off : val_off + count]
            results[tag] = raw.rstrip(b"\x00").decode("ascii", errors="ignore").strip()
        elif field_type == 3 and count == 1:  # SHORT
            results[tag] = struct.unpack(f"{endian}H", val_bytes[:2])[0]
        elif field_type == 4 and count == 1:  # LONG
            results[tag] = struct.unpack(f"{endian}I", val_bytes)[0]
        elif field_type == 5 and count == 1:  # RATIONAL
            val_off = struct.unpack(f"{endian}I", val_bytes)[0]
            r = _read_rational(tiff_data, val_off, endian)
            if r is not None:
                results[tag] = r
        elif field_type == 5 and count > 1:  # RATIONAL[]
            val_off = struct.unpack(f"{endian}I", val_bytes)[0]
            arr: list[float] = []
            for j in range(min(count, 8)):
                r = _read_rational(tiff_data, val_off + j * 8, endian)
                if r is not None:
                    arr.append(r)
            if arr:
                results[tag] = arr
    return results


def parse_exif_from_tiff(tiff_data: bytes) -> dict[str, Any]:
    """從 TIFF / Sony ARW bytes 解析曝光、鏡頭與閃燈 EXIF 欄位。"""
    if len(tiff_data) < 8:
        return {}
    byte_order = tiff_data[:2]
    if byte_order == b"II":
        endian = "<"
    elif byte_order == b"MM":
        endian = ">"
    else:
        return {}

    if _read_u16(tiff_data, 2, endian) != 42:
        return {}
    ifd0_offset = _read_u32(tiff_data, 4, endian)
    ifd0 = _parse_ifd(tiff_data, ifd0_offset, endian)
    exif_offset = ifd0.get(TAG_EXIF_IFD)
    exif = _parse_ifd(tiff_data, exif_offset, endian) if isinstance(exif_offset, int) else {}

    out: dict[str, Any] = {}
    if isinstance(ifd0.get(TAG_MODEL), str):
        out["body_model"] = ifd0[TAG_MODEL]
    if isinstance(exif.get(TAG_FOCAL_LENGTH), (int, float)):
        out["focal_mm"] = float(exif[TAG_FOCAL_LENGTH])
    if isinstance(exif.get(TAG_FNUMBER), (int, float)):
        out["f_number"] = float(exif[TAG_FNUMBER])
    if isinstance(exif.get(TAG_EXPOSURE_TIME), (int, float)) and exif[TAG_EXPOSURE_TIME] > 0:
        out["shutter_denom"] = round(1.0 / float(exif[TAG_EXPOSURE_TIME]), 1)
    if isinstance(exif.get(TAG_ISO), (int, float)):
        out["iso"] = float(exif[TAG_ISO])
    if isinstance(exif.get(TAG_FLASH), int):
        out["flash_fired"] = bool(exif[TAG_FLASH] & 0x01)
    if isinstance(exif.get(TAG_LENS_MODEL), str):
        out["lens_model"] = exif[TAG_LENS_MODEL]
    if isinstance(exif.get(TAG_LENS_SPEC), list) and len(exif[TAG_LENS_SPEC]) >= 2:
        out["lens_spec"] = exif[TAG_LENS_SPEC][:4]
    if isinstance(exif.get(TAG_DATE_TIME_ORIG), str):
        out["date_time"] = exif[TAG_DATE_TIME_ORIG]
    return out


def extract_file_exif(path: Path) -> dict[str, Any]:
    """支援 JPEG APP1 EXIF 與 Sony ARW / TIFF（透過唯讀 mmap 全檔偏移零截斷讀取）。"""
    suffix = path.suffix.lower()
    try:
        if suffix in RAW_EXTS or suffix in {".tif", ".tiff"}:
            if path.stat().st_size < 8:
                return {}
            with path.open("rb") as fh:
                with mmap.mmap(fh.fileno(), 0, access=mmap.ACCESS_READ) as mm:
                    return parse_exif_from_tiff(mm)  # type: ignore[arg-type]
        if suffix in {".jpg", ".jpeg"}:
            with path.open("rb") as fh:
                if fh.read(2) != b"\xff\xd8":
                    return {}
                while True:
                    marker_bytes = fh.read(2)
                    if len(marker_bytes) < 2:
                        return {}
                    marker = marker_bytes[1]
                    if marker == 0xDA:  # Start of Scan
                        return {}
                    length_bytes = fh.read(2)
                    if len(length_bytes) < 2:
                        return {}
                    seg_len = struct.unpack(">H", length_bytes)[0]
                    if marker == 0xE1:  # APP1
                        payload = fh.read(seg_len - 2)
                        if payload.startswith(b"Exif\x00\x00"):
                            return parse_exif_from_tiff(payload[6:])
                    else:
                        fh.seek(seg_len - 2, 1)
    except OSError:
        return {}
    return {}


def classify_lens(meta: dict[str, Any]) -> str:
    """精準識別 FE 200-600mm、Tamron 25-200mm 與 Tamron 90mm MACRO（不會把 200mm 端混在一起）。"""
    lens_model = str(meta.get("lens_model") or "").lower()
    if "200-600" in lens_model or "200600" in lens_model:
        return "bird_200_600"
    if "25-200" in lens_model or "a075" in lens_model:
        return "travel_25_200"
    if "90mm" in lens_model or "f072" in lens_model or "macro" in lens_model:
        return "macro_90"

    spec = meta.get("lens_spec")
    if isinstance(spec, list) and len(spec) >= 2:
        min_fl, max_fl = float(spec[0]), float(spec[1])
        if min_fl >= 195 and max_fl >= 550:
            return "bird_200_600"
        if 20 <= min_fl <= 30 and 180 <= max_fl <= 220:
            return "travel_25_200"
        if 85 <= min_fl <= 95 and 85 <= max_fl <= 95:
            return "macro_90"

    focal = float(meta.get("focal_mm") or 0.0)
    if focal > 205:
        return "bird_200_600"
    return "unknown"


def parse_godox_power_ev(token: str) -> float | None:
    """解析明確欄位內的神牛出力（如 `1/16`, `1/16 +0.3`, `1/1`, `-3.67`），嚴格限定合法檔位。"""
    text = token.strip()
    if not text:
        return None
    try:
        val = float(text)
        if -8.0 <= val <= 0.0:
            return val
        return None
    except ValueError:
        pass
    m = GOD_POWER_STRICT_RE.match(text)
    if not m:
        return None
    denom = int(m.group(1))
    if denom not in VALID_GODOX_DENOMS:
        return None
    plus_str = m.group(2)
    if denom == 1 and plus_str is not None:
        return None
    plus_ev = 1.0 / 3.0 if plus_str == "0.3" else (2.0 / 3.0 if plus_str == "0.7" else 0.0)
    return -math.log2(denom) + plus_ev


def parse_godox_power_from_filename(stem: str) -> float | None:
    """
    從檔名安全提取神牛出力標記（防止日期 `2026-1-15`、倍率 `1_1x`、序號 `1-3`、快門 `1-250` 誤判）。
    若需在檔名標示全出力 1/1，請使用 `p1-1`、`m1-1` 或 `pwr1-1`。
    """
    if GOD_POWER_FULL_FILENAME_RE.search(stem):
        return 0.0
    m = GOD_POWER_FILENAME_RE.search(stem)
    if not m:
        return None
    denom = int(m.group(1))
    plus_str = m.group(2)
    plus_ev = 1.0 / 3.0 if plus_str == "0.3" else (2.0 / 3.0 if plus_str == "0.7" else 0.0)
    return -math.log2(denom) + plus_ev


def srgb_to_linear(val_0_255: float) -> float:
    c = max(0.0, min(1.0, val_0_255 / 255.0))
    if c <= 0.04045:
        return c / 12.92
    return ((c + 0.055) / 1.055) ** 2.4


def measure_roi_linear_luma_from_rgb(rgb_pixels: list[tuple[int, int, int]]) -> float:
    """計算中心 ROI 線性亮度中位數（剔除最亮 5% 反光點與最暗 2% 雜訊）。"""
    if not rgb_pixels:
        return 0.0
    lum = sorted(
        0.2126 * srgb_to_linear(r) + 0.7152 * srgb_to_linear(g) + 0.0722 * srgb_to_linear(b)
        for r, g, b in rgb_pixels
    )
    lo = int(len(lum) * 0.02)
    hi = max(lo + 1, int(len(lum) * 0.95))
    return statistics.median(lum[lo:hi])


def measure_image_center_luma(path: Path) -> float | None:
    """使用 PIL 讀取影像中心 35% 區域的線性相對亮度 Y_lin（目標中性灰 ≈ 0.18）。"""
    if not HAS_PIL:
        return None
    try:
        with Image.open(path) as img:
            rgb = img.convert("RGB")
            w, h = rgb.size
            box = (int(w * 0.325), int(h * 0.325), int(w * 0.675), int(h * 0.675))
            crop = rgb.crop(box).resize((64, 64), Image.Resampling.BILINEAR)
            return measure_roi_linear_luma_from_rgb(list(crop.getdata()))
    except Exception:
        return None


def compute_base_flash_ev_sample(
    flash_power_ev: float,
    nominal_f: float,
    iso: float,
    measured_ev_error: float,
) -> float:
    """將單張標定試拍換算回基準條件（ISO 200、標稱 F/8、中性主體）的 baseFlashEv。"""
    target_ev_at_shot = flash_power_ev - measured_ev_error
    aperture_delta_ev = 2.0 * math.log2(nominal_f / 8.0)
    iso_delta_ev = math.log2(iso / 200.0)
    return target_ev_at_shot - aperture_delta_ev + iso_delta_ev


def solve_target_ev_from_ladder(
    samples: list[tuple[float, float]],
    target_linear_luma: float = 0.18,
) -> float | None:
    """
    從一組 (flash_ev, linear_luma) 階梯樣本中，在 (EV, log2(Y_lin)) 空間內線性插值出
    達到中性灰（Y_lin = 0.18）所需的閃燈出力 EV。
    """
    valid = [(ev, max(1e-4, y)) for ev, y in samples if y > 0.002 and y < 0.96]
    if not valid:
        return None
    valid.sort(key=lambda item: item[0])
    target_log = math.log2(target_linear_luma)

    if len(valid) == 1:
        ev0, y0 = valid[0]
        return ev0 + (target_log - math.log2(y0))

    # 優先找跨越目標亮度的區間內插
    for (ev1, y1), (ev2, y2) in zip(valid, valid[1:]):
        l1, l2 = math.log2(y1), math.log2(y2)
        if (l1 <= target_log <= l2) or (l2 <= target_log <= l1):
            if abs(l2 - l1) < 1e-6:
                return (ev1 + ev2) / 2.0
            ratio = (target_log - l1) / (l2 - l1)
            return ev1 + ratio * (ev2 - ev1)

    # 否則以最接近目標亮度的樣本外推
    closest_ev, closest_y = min(valid, key=lambda item: abs(math.log2(item[1]) - target_log))
    return closest_ev + (target_log - math.log2(closest_y))


def analyze_macro_dir(
    macro_dir: Path,
    luma_fn: Callable[[Path], float | None] = measure_image_center_luma,
    target_luma: float = 0.18,
    optics_cfg: dict[str, Any] | None = None,
) -> dict[str, Any]:
    """自動掃描標定試拍子資料夾，免手填 CSV 算出 baseFlashEv、反光兜增益與 LED 強度（與前端有效光圈口徑統一）。"""
    optics = optics_cfg or DEFAULT_PROFILE["optics"]
    grouped: dict[str, list[Path]] = defaultdict(list)
    for sub in sorted(macro_dir.iterdir()):
        if not sub.is_dir():
            continue
        alias = FOLDER_ALIASES.get(sub.name.lower())
        if not alias:
            continue
        files = sorted(
            (p for p in sub.iterdir() if p.is_file() and p.suffix.lower() in IMAGE_EXTS),
            key=lambda p: p.name.lower(),
        )
        grouped[alias].extend(files)

    result_rigs: dict[str, float] = {}
    details: dict[str, Any] = {}

    for rig_key, ladder in DEFAULT_LADDERS.items():
        files = grouped.get(rig_key, [])
        if not files:
            continue
        samples: list[tuple[float, float]] = []
        f_vals: list[float] = []
        iso_vals: list[float] = []
        for idx, img_path in enumerate(files):
            meta = extract_file_exif(img_path)
            parsed_ev = parse_godox_power_from_filename(img_path.stem)
            power_ev = parsed_ev if parsed_ev is not None else (ladder[idx] if idx < len(ladder) else None)
            luma = luma_fn(img_path)
            if power_ev is None or luma is None:
                continue
            samples.append((power_ev, luma))
            f_vals.append(float(meta.get("f_number") or (11.0 if rig_key == "macro_1_0x" else 8.0)))
            iso_vals.append(float(meta.get("iso") or 200.0))

        solved_ev = solve_target_ev_from_ladder(samples, target_linear_luma=target_luma)
        if solved_ev is not None:
            med_f = statistics.median(f_vals)
            med_iso = statistics.median(iso_vals)
            base_ev = compute_base_flash_ev_sample(
                flash_power_ev=solved_ev,
                nominal_f=med_f,
                iso=med_iso,
                measured_ev_error=0.0,
            )
            result_rigs[rig_key] = round(max(-7.0, min(0.0, base_ev)), 2)
            details[rig_key] = {
                "samples": len(samples),
                "median_f": med_f,
                "median_iso": med_iso,
                "target_flash_ev_at_shot": round(solved_ev, 2),
                "normalized_base_flash_ev": result_rigs[rig_key],
            }

    # 反光兜增益對照（scoop_off 相對 macro_1_0x 同距離 1/16，嚴格防 0.0 EV 被當成 falsy）
    scoop_gain_ev: float | None = None
    if grouped.get("scoop_off") and "macro_1_0x" in result_rigs:
        off_path = grouped["scoop_off"][0]
        off_luma = luma_fn(off_path)
        off_meta = extract_file_exif(off_path)
        parsed_off_ev = parse_godox_power_from_filename(off_path.stem)
        off_ev = parsed_off_ev if parsed_off_ev is not None else -4.0
        if off_luma and off_luma > 0.002:
            err_ev = math.log2(off_luma / target_luma)
            off_base = compute_base_flash_ev_sample(
                flash_power_ev=off_ev,
                nominal_f=float(off_meta.get("f_number") or 11.0),
                iso=float(off_meta.get("iso") or 200.0),
                measured_ev_error=err_ev,
            )
            scoop_gain_ev = round(max(0.0, min(1.5, off_base - result_rigs["macro_1_0x"])), 2)

    # 10W LED 亮度估算（led_only 於 1:1 拍攝，統一使用有效光圈與前端 flash.ts 口徑完全一致）
    led_ev_100: float | None = None
    if grouped.get("led_only"):
        led_estimates: list[float] = []
        for lp in grouped["led_only"]:
            lm = luma_fn(lp)
            meta = extract_file_exif(lp)
            if not lm or lm <= 0.005:
                continue
            nominal_f = float(meta.get("f_number") or 11.0)
            eff_f = compute_effective_aperture(nominal_f, 1.0, 1.0, optics)
            shutter = float(meta.get("shutter_denom") or 250.0)
            iso = float(meta.get("iso") or 200.0)
            cam_ev100 = math.log2(eff_f * eff_f * shutter) - math.log2(max(50.0, iso) / 100.0)
            led_estimates.append(cam_ev100 + math.log2(lm / target_luma))
        if led_estimates:
            led_ev_100 = round(max(5.0, min(15.0, statistics.median(led_estimates))), 2)

    return {
        "rig_baselines_ev": result_rigs,
        "details": details,
        "reflector_scoop_gain_ev": scoop_gain_ev,
        "led_ev_at_1to1_iso100": led_ev_100,
    }


def analyze_macro_csv(csv_path: Path) -> dict[str, float]:
    buckets: dict[str, list[float]] = defaultdict(list)
    with csv_path.open("r", encoding="utf-8-sig", newline="") as fh:
        reader = csv.DictReader(fh)
        for row in reader:
            rig_key = (row.get("rig_key") or "").strip()
            if rig_key not in DEFAULT_PROFILE["flash"]["rigBaselines"]:
                continue
            power_ev = parse_godox_power_ev(row.get("flash_power_ev") or "")
            if power_ev is None:
                continue
            err_ev: float | None = None
            raw_img = (row.get("image_path") or "").strip()
            if raw_img and Path(raw_img).exists():
                luma = measure_image_center_luma(Path(raw_img))
                if luma and luma > 0.002:
                    err_ev = math.log2(luma / 0.18)
            if err_ev is None:
                err_ev = float(row.get("ev_error") or 0.0)

            sample_ev = compute_base_flash_ev_sample(
                flash_power_ev=power_ev,
                nominal_f=float(row["nominal_f"]),
                iso=float(row["iso"]),
                measured_ev_error=err_ev,
            )
            buckets[rig_key].append(sample_ev)

    return {key: round(statistics.median(vals), 2) for key, vals in buckets.items() if vals}


def _percentile(sorted_vals: list[float], pct: float) -> float:
    if not sorted_vals:
        return 0.0
    idx = min(len(sorted_vals) - 1, max(0, int(len(sorted_vals) * pct)))
    return sorted_vals[idx]


def analyze_natural_dir(folder: Path) -> dict[str, Any]:
    groups: dict[str, list[dict[str, Any]]] = {
        "bird_200_600": [],
        "travel_25_200": [],
        "macro_90_natural": [],
    }
    rejects: dict[str, list[dict[str, Any]]] = defaultdict(list)
    skipped_flash = 0
    skipped_unknown = 0

    for img_path in folder.rglob("*"):
        if not img_path.is_file() or img_path.suffix.lower() not in (IMAGE_EXTS | RAW_EXTS):
            continue
        meta = extract_file_exif(img_path)
        if not meta or "focal_mm" not in meta:
            continue
        if meta.get("flash_fired"):
            skipped_flash += 1
            continue

        lens_key = classify_lens(meta)
        if lens_key == "unknown":
            skipped_unknown += 1
            continue

        is_reject = any(part.lower() in REJECT_FOLDER_NAMES for part in img_path.parts)
        if is_reject:
            rejects[lens_key].append(meta)
            continue

        if lens_key == "macro_90":
            groups["macro_90_natural"].append(meta)
        else:
            groups[lens_key].append(meta)

    summary: dict[str, Any] = {
        "skipped_flash_fired": skipped_flash,
        "skipped_unknown_lens": skipped_unknown,
        "groups": {},
    }

    for name, items in groups.items():
        if not items:
            continue
        isos = sorted(float(i["iso"]) for i in items if "iso" in i)
        iso_med = statistics.median(isos) if isos else None
        # 僅篩選「弱光受限 (ISO >= 160)」且排除高速凝結的成功樣本來評估手持穩定度，
        # 避免烈日 ISO 100 高速快門誤判成手震。
        max_ratio = 2.2 if name == "bird_200_600" else 5.0
        ll_ratios = sorted(
            float(i["shutter_denom"]) / max(35.0 if name == "travel_25_200" else 1.0, float(i["focal_mm"]))
            for i in items
            if "shutter_denom" in i
            and "focal_mm" in i
            and float(i.get("iso") or 0) >= 160
            and (float(i["shutter_denom"]) / max(35.0 if name == "travel_25_200" else 1.0, float(i["focal_mm"]))) <= max_ratio
        )

        # rejects/ 反面樣本不混入基準回歸，僅抽取慢快門糊片與高噪淘汰作為上限護欄
        rej_items = rejects.get(name, [])
        rej_blur_ratios = [
            float(i["shutter_denom"]) / max(35.0 if name == "travel_25_200" else 1.0, float(i["focal_mm"]))
            for i in rej_items
            if "shutter_denom" in i and "focal_mm" in i
            and (float(i["shutter_denom"]) / max(35.0 if name == "travel_25_200" else 1.0, float(i["focal_mm"]))) < 1.2
        ]
        rej_noise_isos = [
            float(i["iso"])
            for i in rej_items
            if "iso" in i and "shutter_denom" in i and "focal_mm" in i
            and iso_med is not None
            and float(i["iso"]) >= iso_med * 1.5
            and (float(i["shutter_denom"]) / max(35.0 if name == "travel_25_200" else 1.0, float(i["focal_mm"]))) >= 1.5
        ]

        summary["groups"][name] = {
            "count": len(items),
            "reject_count": len(rej_items),
            "iso_median": iso_med,
            "iso_p90": _percentile(isos, 0.9) if isos else None,
            "light_limited_count": len(ll_ratios),
            "light_limited_ratio_p25": round(_percentile(ll_ratios, 0.25), 2) if ll_ratios else None,
            "reject_blur_ratio_median": round(statistics.median(rej_blur_ratios), 2) if rej_blur_ratios else None,
            "reject_noise_iso_median": round(statistics.median(rej_noise_isos)) if rej_noise_isos else None,
        }
    return summary


def build_backup_payload(
    base_profile: dict[str, Any],
    natural_report: dict[str, Any] | None,
    macro_report: dict[str, Any] | None,
    csv_rigs: dict[str, float] | None,
    base_feedback: list[dict[str, Any]] | None = None,
) -> dict[str, Any]:
    """將分析結果寫入合法 ShotSpecBackupPayload（schemaVersion: 1），安全保留手機端回饋紀錄。"""
    profile = copy.deepcopy(base_profile)
    notes_parts: list[str] = []
    warnings: list[str] = []

    if natural_report and natural_report.get("groups"):
        bird_g = natural_report["groups"].get("bird_200_600")
        if bird_g and bird_g.get("iso_p90"):
            p90 = int(round(bird_g["iso_p90"] / 100.0) * 100)
            rej_iso = bird_g.get("reject_noise_iso_median")
            if isinstance(rej_iso, (int, float)) and rej_iso > 0:
                ceiling = int(round((rej_iso * 0.85) / 100.0) * 100)
                if ceiling < p90:
                    p90 = ceiling
                    warnings.append(f"打雀 ISO 上限已受 rejects/ 高噪樣本護欄夾限至 {p90}")
            profile["body"]["birdMaxCleanIso"] = max(800, min(25600, p90))
            notes_parts.append(f"打雀 ISO 上限={p90}")

        travel_g = natural_report["groups"].get("travel_25_200")
        if travel_g:
            if travel_g.get("iso_p90"):
                p90 = int(round(travel_g["iso_p90"] / 100.0) * 100)
                rej_iso = travel_g.get("reject_noise_iso_median")
                if isinstance(rej_iso, (int, float)) and rej_iso > 0:
                    ceiling = int(round((rej_iso * 0.85) / 100.0) * 100)
                    if ceiling < p90:
                        p90 = ceiling
                        warnings.append(f"日常 ISO 上限已受 rejects/ 高噪樣本護欄夾限至 {p90}")
                profile["body"]["travelMaxCleanIso"] = max(800, min(25600, p90))
                notes_parts.append(f"日常 ISO 上限={p90}")

            ll_count = int(travel_g.get("light_limited_count") or 0)
            p25_ratio = travel_g.get("light_limited_ratio_p25")
            if ll_count >= 5 and isinstance(p25_ratio, (int, float)) and p25_ratio > 0:
                # 阻尼平滑：0.7 * (1.25 / p25) + 0.3，並限制在 [0.7, 1.5]
                stability = max(0.7, min(1.5, 0.7 * (1.25 / p25_ratio) + 0.3))
                rej_blur = travel_g.get("reject_blur_ratio_median")
                if isinstance(rej_blur, (int, float)) and rej_blur > 0:
                    safe_max_stability = 1.25 / (rej_blur * 1.15)
                    if stability > safe_max_stability:
                        stability = max(0.6, safe_max_stability)
                        warnings.append(f"手持穩定度已受 rejects/ 糊片護欄夾限至 {round(stability, 2)}")
                profile["body"]["handheldStabilityFactor"] = round(stability, 2)
                notes_parts.append(f"穩定度={round(stability, 2)}")
            elif ll_count < 5:
                warnings.append(
                    f"弱光受限成功樣本僅 {ll_count} 張（未達 5 張門檻），已保留原 handheldStabilityFactor 不覆寫"
                )

    rig_updates: dict[str, float] = {}
    if macro_report and macro_report.get("rig_baselines_ev"):
        rig_updates.update(macro_report["rig_baselines_ev"])
        if macro_report.get("reflector_scoop_gain_ev") is not None:
            profile["flash"]["reflectorScoopGainEv"] = macro_report["reflector_scoop_gain_ev"]
        if macro_report.get("led_ev_at_1to1_iso100") is not None:
            profile["flash"]["ledEvAt1to1Iso100"] = macro_report["led_ev_at_1to1_iso100"]
    if csv_rigs:
        rig_updates.update(csv_rigs)

    updated_rig_keys: set[str] = set()
    if rig_updates:
        rigs = profile["flash"]["rigBaselines"]
        for key, ev in rig_updates.items():
            if key in rigs:
                rigs[key]["baseFlashEv"] = round(max(-7.0, min(0.0, ev)), 2)
                rigs[key]["personalBiasEv"] = 0
                updated_rig_keys.add(key)
        if "macro_0_5x" in rig_updates and "macro_0_25x" not in rig_updates:
            rigs["macro_0_25x"]["baseFlashEv"] = round(min(0.0, rig_updates["macro_0_5x"] + 0.67), 2)
            updated_rig_keys.add("macro_0_25x")
        if "dcr_max" in rig_updates and "macro_0_5x" in rig_updates and "dcr_mid" not in rig_updates:
            mid = (rig_updates["dcr_max"] + rig_updates["macro_0_5x"]) / 2.0
            rigs["dcr_mid"]["baseFlashEv"] = round(max(-7.0, min(0.0, mid)), 2)
            updated_rig_keys.add("dcr_mid")
            if "dcr_min" not in rig_updates:
                rigs["dcr_min"]["baseFlashEv"] = round(min(0.0, mid + 0.33), 2)
                updated_rig_keys.add("dcr_min")
        notes_parts.append(f"已更新 {len(rig_updates)} 組微距閃燈基準")

    now_iso = datetime.now(timezone.utc).isoformat()
    profile["schemaVersion"] = 1
    profile["updatedAt"] = now_iso
    if notes_parts:
        profile["notes"] = "由 calibrate_analyzer.py 自動校準：" + "、".join(notes_parts)

    payload: dict[str, Any] = {
        "app": "ShotSpec",
        "schemaVersion": 1,
        "exportedAt": now_iso,
        "profile": profile,
        "analysisSummary": {
            "natural": natural_report,
            "macro": macro_report,
            "csv_rigs": csv_rigs,
            "warnings": warnings,
        },
    }

    # 只有在 --base-json 確實帶有回饋紀錄時才保留回寫；未傳入時省略 feedback 欄位以免洗走手機紀錄
    if isinstance(base_feedback, list):
        preserved: list[dict[str, Any]] = []
        for entry in base_feedback:
            if not isinstance(entry, dict):
                continue
            item = copy.deepcopy(entry)
            if item.get("rigKey") in updated_rig_keys:
                item["applied"] = True
            preserved.append(item)
        payload["feedback"] = preserved

    return payload


def _build_synthetic_tiff(
    *,
    focal_mm: float,
    f_num: float,
    shutter_denom: int,
    iso: int,
    flash_val: int,
    lens_model: str,
    lens_spec: tuple[float, float, float, float],
) -> bytes:
    """建立含 LensModel、LensSpecification、Flash 標籤的最小 TIFF，供自測驗證。"""
    header = struct.pack("<2sHI", b"II", 42, 8)
    # IFD0: 1 entry (ExifIFD -> 26)
    ifd0 = struct.pack("<H", 1) + struct.pack("<HHII", TAG_EXIF_IFD, 4, 1, 26) + struct.pack("<I", 0)
    # ExifIFD: 7 entries -> 2 + 7*12 + 4 = 90 bytes (ends at offset 116)
    data_start = 116
    rat_exp = data_start
    rat_f = rat_exp + 8
    rat_fl = rat_f + 8
    rat_spec = rat_fl + 8
    ascii_lens_off = rat_spec + 32
    lens_bytes = lens_model.encode("ascii") + b"\x00"

    entries = [
        struct.pack("<HHII", TAG_EXPOSURE_TIME, 5, 1, rat_exp),
        struct.pack("<HHII", TAG_FNUMBER, 5, 1, rat_f),
        struct.pack("<HHIHH", TAG_ISO, 3, 1, iso, 0),
        struct.pack("<HHIHH", TAG_FLASH, 3, 1, flash_val, 0),
        struct.pack("<HHII", TAG_FOCAL_LENGTH, 5, 1, rat_fl),
        struct.pack("<HHII", TAG_LENS_SPEC, 5, 4, rat_spec),
        struct.pack("<HHII", TAG_LENS_MODEL, 2, len(lens_bytes), ascii_lens_off),
    ]
    exif_ifd = struct.pack("<H", len(entries)) + b"".join(entries) + struct.pack("<I", 0)

    def _rat(val: float) -> bytes:
        return struct.pack("<II", round(val * 10), 10)

    extra = (
        struct.pack("<II", 1, shutter_denom)
        + _rat(f_num)
        + _rat(focal_mm)
        + b"".join(_rat(v) for v in lens_spec)
        + lens_bytes
    )
    return header + ifd0 + exif_ifd + extra


def run_self_test() -> int:
    # 1. 驗證 200-600mm 在 200mm 端 vs Tamron 25-200mm 在 200mm 端 vs 90mm 微距
    t_bird_200 = _build_synthetic_tiff(
        focal_mm=200.0,
        f_num=5.6,
        shutter_denom=1250,
        iso=800,
        flash_val=16,  # flash did NOT fire
        lens_model="FE 200-600mm F5.6-6.3 G OSS",
        lens_spec=(200, 600, 5.6, 6.3),
    )
    m_bird = parse_exif_from_tiff(t_bird_200)
    assert classify_lens(m_bird) == "bird_200_600", m_bird
    assert m_bird["flash_fired"] is False

    t_travel_200 = _build_synthetic_tiff(
        focal_mm=200.0,
        f_num=5.6,
        shutter_denom=250,
        iso=400,
        flash_val=16,
        lens_model="25-200mm F/2.8-5.6 Di III VXD G2 A075",
        lens_spec=(25, 200, 2.8, 5.6),
    )
    m_travel = parse_exif_from_tiff(t_travel_200)
    assert classify_lens(m_travel) == "travel_25_200", m_travel

    t_macro_flash = _build_synthetic_tiff(
        focal_mm=90.0,
        f_num=11.0,
        shutter_denom=250,
        iso=200,
        flash_val=1,  # flash FIRED
        lens_model="90mm F/2.8 Di III MACRO VXD F072",
        lens_spec=(90, 90, 2.8, 2.8),
    )
    m_macro = parse_exif_from_tiff(t_macro_flash)
    assert classify_lens(m_macro) == "macro_90", m_macro
    assert m_macro["flash_fired"] is True

    # 2. 驗證神牛分數格式解析與檔名防誤判
    assert abs((parse_godox_power_ev("1/16") or -99) - (-4.0)) < 1e-4
    assert abs((parse_godox_power_ev("1/16 +0.3") or -99) - (-3.6667)) < 1e-3
    assert parse_godox_power_ev("1/1") == 0.0
    assert parse_godox_power_ev("1/1 +0.3") is None
    assert parse_godox_power_ev("1/250") is None

    assert parse_godox_power_from_filename("IMG_2026-1-15") is None
    assert parse_godox_power_from_filename("macro_1_1x_001") is None
    assert parse_godox_power_from_filename("shot_1-250s") is None
    assert parse_godox_power_from_filename("test_p1-1_full") == 0.0
    assert abs((parse_godox_power_from_filename("cal_1-32+0.7") or -99) - (-4.3333)) < 1e-3

    # 3. 驗證階梯自動測光線性插值與 1:1 有效光圈 LED 口徑一致性
    ev_solved = solve_target_ev_from_ladder([(-5.0, 0.09), (-4.0, 0.18), (-3.0, 0.36)])
    assert ev_solved is not None and abs(ev_solved - (-4.0)) < 0.02, ev_solved

    ev_interp = solve_target_ev_from_ladder([(-5.0, 0.09), (-3.0, 0.36)])
    assert ev_interp is not None and abs(ev_interp - (-4.0)) < 0.02, ev_interp

    eff_1to1_f11 = compute_effective_aperture(11.0, 1.0, 1.0, DEFAULT_PROFILE["optics"])
    assert abs(eff_1to1_f11 - 20.9) < 0.05, eff_1to1_f11

    # 4. 驗證輸出完整手機可匯入 JSON：未傳入 base_feedback 時不輸出空 feedback；有傳入時保留且標記已更新 rig
    sample_fb = [
        {"id": "fb-1", "timestamp": "2026-12-23T00:00:00Z", "conditionSummary": "1:1", "biasEv": -0.3, "rigKey": "macro_1_0x", "applied": False},
        {"id": "fb-2", "timestamp": "2026-12-23T00:01:00Z", "conditionSummary": "bird", "biasEv": 0.3, "applied": False},
    ]
    payload_no_fb = build_backup_payload(
        DEFAULT_PROFILE,
        natural_report={"groups": {"bird_200_600": {"iso_p90": 4800}}},
        macro_report={"rig_baselines_ev": {"macro_1_0x": -3.92, "macro_0_5x": -3.5}},
        csv_rigs=None,
    )
    assert "feedback" not in payload_no_fb
    assert payload_no_fb["profile"]["body"]["birdMaxCleanIso"] == 4800
    assert payload_no_fb["profile"]["flash"]["rigBaselines"]["macro_1_0x"]["baseFlashEv"] == -3.92

    payload_with_fb = build_backup_payload(
        DEFAULT_PROFILE,
        natural_report={
            "groups": {
                "travel_25_200": {
                    "iso_p90": 3200,
                    "light_limited_count": 3,  # 不足 5 張不應覆寫預設 1.0
                    "light_limited_ratio_p25": 4.0,
                }
            }
        },
        macro_report={"rig_baselines_ev": {"macro_1_0x": -3.92}},
        csv_rigs=None,
        base_feedback=sample_fb,
    )
    assert payload_with_fb["profile"]["body"]["handheldStabilityFactor"] == 1.0
    assert len(payload_with_fb["feedback"]) == 2
    assert payload_with_fb["feedback"][0]["applied"] is True
    assert payload_with_fb["feedback"][1]["applied"] is False

    print("ShotSpec calibrate_analyzer v1.2 self-test PASSED.")
    return 0


def main() -> int:
    parser = argparse.ArgumentParser(description="ShotSpec 本機 EXIF 與自動測光標定分析工具")
    parser.add_argument("--self-test", action="store_true", help="執行內建合成資料自測")
    parser.add_argument("--natural-dir", type=Path, help="自然光直出 JPEG / ARW 資料夾路徑")
    parser.add_argument("--macro-dir", type=Path, help="微距標定試拍根資料夾（含子資料夾自動測光）")
    parser.add_argument("--macro-csv", type=Path, help="微距標定試拍 CSV 路徑（選用）")
    parser.add_argument("--base-json", type=Path, help="選用：現有手機匯出之備份 JSON 作為合併基底")
    parser.add_argument("--out-json", type=Path, help="輸出可直接匯入 ShotSpec 的完整 JSON 路徑")
    args = parser.parse_args()

    if args.self_test:
        return run_self_test()

    base_profile = copy.deepcopy(DEFAULT_PROFILE)
    base_feedback: list[dict[str, Any]] | None = None
    if args.base_json and args.base_json.exists():
        loaded = json.loads(args.base_json.read_text(encoding="utf-8"))
        if isinstance(loaded, dict):
            base_profile = loaded.get("profile", loaded)
            if isinstance(loaded.get("feedback"), list):
                base_feedback = loaded["feedback"]

    natural_report = None
    if args.natural_dir:
        if not args.natural_dir.exists():
            print(f"找不到自然光資料夾：{args.natural_dir}", file=sys.stderr)
            return 1
        natural_report = analyze_natural_dir(args.natural_dir)

    macro_report = None
    if args.macro_dir:
        if not args.macro_dir.exists():
            print(f"找不到微距標定資料夾：{args.macro_dir}", file=sys.stderr)
            return 1
        if not HAS_PIL:
            print("警告：未安裝 Pillow，--macro-dir 無法讀取影像像素亮度。", file=sys.stderr)
        macro_report = analyze_macro_dir(
            args.macro_dir,
            optics_cfg=base_profile.get("optics", DEFAULT_PROFILE["optics"]),
        )

    csv_rigs = None
    if args.macro_csv:
        if not args.macro_csv.exists():
            print(f"找不到 CSV：{args.macro_csv}", file=sys.stderr)
            return 1
        csv_rigs = analyze_macro_csv(args.macro_csv)

    if not any([natural_report, macro_report, csv_rigs]):
        parser.print_help()
        return 0

    payload = build_backup_payload(
        base_profile,
        natural_report,
        macro_report,
        csv_rigs,
        base_feedback=base_feedback,
    )
    output_text = json.dumps(payload, ensure_ascii=False, indent=2)

    if args.out_json:
        args.out_json.write_text(output_text, encoding="utf-8")
        print(f"已輸出可直接匯入手機的完整校準檔：{args.out_json}")
        print(json.dumps(payload["analysisSummary"], ensure_ascii=False, indent=2))
    else:
        print(output_text)
    return 0


if __name__ == "__main__":
    raise SystemExit(main())
