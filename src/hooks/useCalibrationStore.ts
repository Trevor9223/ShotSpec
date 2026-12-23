import { useCallback, useEffect, useState } from 'react';
import { cloneDefaultProfile } from '../config/defaultCalibration';
import {
  parseAndSanitizeImport,
  sanitizeProfile,
} from '../config/profileValidation';
import type {
  CalibrationProfile,
  FieldFeedbackEntry,
  RigKey,
  ThemeMode,
} from '../types/calibration';

const STORAGE_KEYS = {
  profile: 'shotspec.profile.v1',
  feedback: 'shotspec.feedback.v1',
  theme: 'shotspec.theme.v1',
  checklist: 'shotspec.guideChecklist.v1',
} as const;

export interface ShotSpecBackupPayload {
  app: 'ShotSpec';
  schemaVersion: 1;
  exportedAt: string;
  profile: CalibrationProfile;
  feedback: FieldFeedbackEntry[];
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

export function validateProfile(candidate: unknown): CalibrationProfile | null {
  if (!isRecord(candidate)) return null;
  if (candidate.schemaVersion !== 1) return null;
  if (!isRecord(candidate.body) && !isRecord(candidate.optics) && !isRecord(candidate.flash)) {
    return null;
  }
  return sanitizeProfile(candidate, cloneDefaultProfile());
}

function readJsonStorage<T>(key: string, fallback: T): T {
  try {
    const raw = window.localStorage.getItem(key);
    if (!raw) return fallback;
    return JSON.parse(raw) as T;
  } catch {
    return fallback;
  }
}

export function useCalibrationStore() {
  const [profile, setProfile] = useState<CalibrationProfile>(() => {
    const stored = readJsonStorage<unknown>(STORAGE_KEYS.profile, null);
    return validateProfile(stored) ?? cloneDefaultProfile();
  });

  const [feedback, setFeedback] = useState<FieldFeedbackEntry[]>(() => {
    const stored = readJsonStorage<unknown>(STORAGE_KEYS.feedback, []);
    return Array.isArray(stored) ? (stored as FieldFeedbackEntry[]) : [];
  });

  const [theme, setTheme] = useState<ThemeMode>(() => {
    const stored = readJsonStorage<unknown>(STORAGE_KEYS.theme, 'dark');
    return stored === 'sunlight' ? 'sunlight' : 'dark';
  });

  const [guideChecks, setGuideChecks] = useState<Record<string, boolean>>(() => {
    const stored = readJsonStorage<unknown>(STORAGE_KEYS.checklist, {});
    return isRecord(stored) ? (stored as Record<string, boolean>) : {};
  });

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.profile, JSON.stringify(profile));
    } catch {
      // 瀏覽器隱私模式或配額限制時靜默略過
    }
  }, [profile]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.feedback, JSON.stringify(feedback));
    } catch {
      // 忽略配額限制
    }
  }, [feedback]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.theme, JSON.stringify(theme));
    } catch {
      // 忽略
    }
    document.documentElement.setAttribute('data-theme', theme);
    const metaTheme = document.querySelector('meta[name="theme-color"]');
    if (metaTheme) {
      metaTheme.setAttribute('content', theme === 'dark' ? '#090A0D' : '#F4F5F7');
    }
  }, [theme]);

  useEffect(() => {
    try {
      window.localStorage.setItem(STORAGE_KEYS.checklist, JSON.stringify(guideChecks));
    } catch {
      // 忽略
    }
  }, [guideChecks]);

  const updateProfile = useCallback(
    (updater: (prev: CalibrationProfile) => CalibrationProfile) => {
      setProfile((prev) => {
        const next = sanitizeProfile(updater(prev), prev);
        return {
          ...next,
          updatedAt: new Date().toISOString(),
        };
      });
    },
    [],
  );

  const toggleTheme = useCallback(() => {
    setTheme((prev) => (prev === 'dark' ? 'sunlight' : 'dark'));
  }, []);

  const toggleGuideCheck = useCallback((id: string) => {
    setGuideChecks((prev) => ({
      ...prev,
      [id]: !prev[id],
    }));
  }, []);

  const resetGuideChecks = useCallback(() => {
    setGuideChecks({});
  }, []);

  const addFeedback = useCallback(
    (entry: Omit<FieldFeedbackEntry, 'id' | 'timestamp'>, applyToRig: boolean) => {
      const id = `fb-${Date.now()}-${Math.random().toString(36).slice(2, 6)}`;
      const fullEntry: FieldFeedbackEntry = {
        ...entry,
        id,
        timestamp: new Date().toISOString(),
        applied: applyToRig && Boolean(entry.rigKey),
      };
      setFeedback((prev) => [fullEntry, ...prev].slice(0, 120));

      if (applyToRig && entry.rigKey && Math.abs(entry.biasEv) > 0.01) {
        const targetKey = entry.rigKey;
        const correctionEv = -entry.biasEv;
        updateProfile((prev) => ({
          ...prev,
          flash: {
            ...prev.flash,
            rigBaselines: {
              ...prev.flash.rigBaselines,
              [targetKey]: {
                ...prev.flash.rigBaselines[targetKey],
                personalBiasEv:
                  Math.round(
                    (prev.flash.rigBaselines[targetKey].personalBiasEv + correctionEv) * 100,
                  ) / 100,
              },
            },
          },
        }));
      }
    },
    [updateProfile],
  );

  const clearFeedback = useCallback(() => {
    setFeedback([]);
  }, []);

  const applyAverageRigFeedback = useCallback(
    (rigKey: RigKey) => {
      const pending = feedback.filter((item) => item.rigKey === rigKey && !item.applied);
      if (pending.length === 0) return false;
      const avgBias = pending.reduce((sum, item) => sum + item.biasEv, 0) / pending.length;
      const correctionEv = Math.round(-avgBias * 3) / 3;
      if (Math.abs(correctionEv) >= 0.01) {
        updateProfile((prev) => ({
          ...prev,
          flash: {
            ...prev.flash,
            rigBaselines: {
              ...prev.flash.rigBaselines,
              [rigKey]: {
                ...prev.flash.rigBaselines[rigKey],
                personalBiasEv:
                  Math.round(
                    (prev.flash.rigBaselines[rigKey].personalBiasEv + correctionEv) * 100,
                  ) / 100,
              },
            },
          },
        }));
      }
      setFeedback((prev) =>
        prev.map((item) =>
          item.rigKey === rigKey && !item.applied ? { ...item, applied: true } : item,
        ),
      );
      return true;
    },
    [feedback, updateProfile],
  );

  const resetProfileToDefault = useCallback(() => {
    setProfile(cloneDefaultProfile());
  }, []);

  const exportBackupJson = useCallback((): string => {
    const payload: ShotSpecBackupPayload = {
      app: 'ShotSpec',
      schemaVersion: 1,
      exportedAt: new Date().toISOString(),
      profile,
      feedback,
    };
    return JSON.stringify(payload, null, 2);
  }, [profile, feedback]);

  const importBackupJson = useCallback(
    (rawText: string): { ok: true; message: string } | { ok: false; message: string } => {
      const result = parseAndSanitizeImport(rawText, profile);
      if (!result.ok) return result;
      setProfile({
        ...result.profile,
        updatedAt: new Date().toISOString(),
      });
      if (result.feedback) {
        if (result.isAnalyzerOutput) {
          // 分析腳本匯出：空陣列絕不清空現有回饋；非空則依 id 去重合併（保留匯入狀態）
          if (result.feedback.length > 0) {
            const incoming = result.feedback;
            setFeedback((prev) => {
              const merged = new Map<string, FieldFeedbackEntry>();
              for (const item of prev) merged.set(item.id, item);
              for (const item of incoming) merged.set(item.id, item);
              return Array.from(merged.values())
                .sort((a, b) => b.timestamp.localeCompare(a.timestamp))
                .slice(0, 120);
            });
          }
        } else {
          // 純手動完整備份檔：依備份內容還原
          setFeedback(result.feedback);
        }
      }
      return { ok: true, message: result.message };
    },
    [profile],
  );

  return {
    profile,
    feedback,
    theme,
    guideChecks,
    updateProfile,
    toggleTheme,
    toggleGuideCheck,
    resetGuideChecks,
    addFeedback,
    clearFeedback,
    applyAverageRigFeedback,
    resetProfileToDefault,
    exportBackupJson,
    importBackupJson,
  };
}
