import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import {
  DEFAULT_THEME_PREFERENCE,
  readStoredThemePreference,
  resolveEffectiveMode,
  writeStoredThemePreference,
  type ThemeMode,
  type ThemePalette,
  type ThemePreference,
} from '../lib/theme';
import { fetchUserThemePreference, saveUserThemePreference } from '../services/themeService';

export interface ThemeContextValue {
  preference: ThemePreference;
  effectiveMode: 'light' | 'dark';
  isSaving: boolean;
  syncStatus: 'local' | 'synced';
  setMode: (mode: ThemeMode) => Promise<void>;
  setPalette: (palette: ThemePalette) => Promise<void>;
  setPreference: (pref: ThemePreference) => Promise<void>;
  resetTheme: () => Promise<void>;
  bindUserId: (userId: string | null) => void;
}

const ThemeContext = createContext<ThemeContextValue | undefined>(undefined);

function detectSystemDarkMode(): boolean {
  if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
    return false;
  }
  return window.matchMedia('(prefers-color-scheme: dark)').matches;
}

function applyThemeToDocument(effectiveMode: 'light' | 'dark', palette: ThemePalette): void {
  if (typeof document === 'undefined') {
    return;
  }
  const root = document.documentElement;
  root.setAttribute('data-theme-mode', effectiveMode);
  root.setAttribute('data-theme-palette', palette);
  root.style.colorScheme = effectiveMode;
}

export const ThemeProvider: React.FC<{ children: React.ReactNode }> = ({ children }) => {
  const [boundUserId, setBoundUserId] = useState<string | null>(null);
  const [preference, setPreferenceState] = useState<ThemePreference>(
    () => readStoredThemePreference(null) ?? DEFAULT_THEME_PREFERENCE,
  );
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() => detectSystemDarkMode());
  const [isSaving, setIsSaving] = useState<boolean>(false);
  const [syncStatus, setSyncStatus] = useState<'local' | 'synced'>('local');

  const isMountedRef = useRef<boolean>(true);
  const saveSeqRef = useRef<number>(0);

  useEffect(() => {
    isMountedRef.current = true;
    return () => {
      isMountedRef.current = false;
    };
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || typeof window.matchMedia !== 'function') {
      return;
    }

    const mediaQuery = window.matchMedia('(prefers-color-scheme: dark)');
    const handleChange = (event: MediaQueryListEvent) => {
      setSystemPrefersDark(event.matches);
    };

    setSystemPrefersDark(mediaQuery.matches);
    mediaQuery.addEventListener('change', handleChange);
    return () => {
      mediaQuery.removeEventListener('change', handleChange);
    };
  }, []);

  const effectiveMode = resolveEffectiveMode(preference.mode, systemPrefersDark);

  useEffect(() => {
    applyThemeToDocument(effectiveMode, preference.palette);
  }, [effectiveMode, preference.palette]);

  // Load user-specific preference on login (local cache first, then remote DB).
  useEffect(() => {
    if (!boundUserId) {
      setSyncStatus('local');
      return;
    }

    let cancelled = false;
    const localUserPref = readStoredThemePreference(boundUserId);
    if (localUserPref) {
      setPreferenceState(localUserPref);
      writeStoredThemePreference(localUserPref, boundUserId);
    }

    void fetchUserThemePreference().then((remotePref) => {
      if (cancelled || !isMountedRef.current) {
        return;
      }
      if (remotePref) {
        setPreferenceState(remotePref);
        writeStoredThemePreference(remotePref, boundUserId);
        setSyncStatus('synced');
      } else {
        setSyncStatus('local');
      }
    });

    return () => {
      cancelled = true;
    };
  }, [boundUserId]);

  const commitPreference = useCallback(
    async (nextPref: ThemePreference): Promise<void> => {
      setPreferenceState(nextPref);
      writeStoredThemePreference(nextPref, boundUserId);

      if (!boundUserId) {
        setSyncStatus('local');
        return;
      }

      const seq = ++saveSeqRef.current;
      setIsSaving(true);
      try {
        const persistedRemotely = await saveUserThemePreference(nextPref);
        if (isMountedRef.current && seq === saveSeqRef.current) {
          setSyncStatus(persistedRemotely ? 'synced' : 'local');
        }
      } catch {
        if (isMountedRef.current && seq === saveSeqRef.current) {
          setSyncStatus('local');
        }
      } finally {
        if (isMountedRef.current && seq === saveSeqRef.current) {
          setIsSaving(false);
        }
      }
    },
    [boundUserId],
  );

  const setMode = useCallback(
    async (mode: ThemeMode): Promise<void> => {
      await commitPreference({ ...preference, mode });
    },
    [commitPreference, preference],
  );

  const setPalette = useCallback(
    async (palette: ThemePalette): Promise<void> => {
      await commitPreference({ ...preference, palette });
    },
    [commitPreference, preference],
  );

  const setPreference = useCallback(
    async (pref: ThemePreference): Promise<void> => {
      await commitPreference(pref);
    },
    [commitPreference],
  );

  const resetTheme = useCallback(async (): Promise<void> => {
    await commitPreference(DEFAULT_THEME_PREFERENCE);
  }, [commitPreference]);

  const bindUserId = useCallback((userId: string | null) => {
    setBoundUserId((prev) => (prev === userId ? prev : userId));
  }, []);

  const value = useMemo<ThemeContextValue>(
    () => ({
      preference,
      effectiveMode,
      isSaving,
      syncStatus,
      setMode,
      setPalette,
      setPreference,
      resetTheme,
      bindUserId,
    }),
    [
      preference,
      effectiveMode,
      isSaving,
      syncStatus,
      setMode,
      setPalette,
      setPreference,
      resetTheme,
      bindUserId,
    ],
  );

  return <ThemeContext.Provider value={value}>{children}</ThemeContext.Provider>;
};

export function useTheme(): ThemeContextValue {
  const ctx = useContext(ThemeContext);
  if (!ctx) {
    throw new Error('useTheme must be used within a ThemeProvider.');
  }
  return ctx;
}
