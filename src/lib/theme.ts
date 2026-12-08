export type ThemeMode = 'light' | 'dark' | 'system';

export type ThemePalette = 'forest' | 'ocean' | 'sunset' | 'lavender' | 'monochrome';

export interface ThemePreference {
  mode: ThemeMode;
  palette: ThemePalette;
}

export const THEME_MODES: readonly ThemeMode[] = ['light', 'dark', 'system'];

export const THEME_PALETTES: readonly ThemePalette[] = [
  'forest',
  'ocean',
  'sunset',
  'lavender',
  'monochrome',
];

export const DEFAULT_THEME_PREFERENCE: ThemePreference = {
  mode: 'light',
  palette: 'forest',
};

export interface ThemeSwatchTokens {
  canvas: string;
  surface: string;
  subtle: string;
  brand: string;
  accent: string;
  ink: string;
  border: string;
}

export interface ThemePaletteMeta {
  id: ThemePalette;
  name: string;
  tagline: string;
  light: ThemeSwatchTokens;
  dark: ThemeSwatchTokens;
}

export const THEME_PALETTE_META: Record<ThemePalette, ThemePaletteMeta> = {
  forest: {
    id: 'forest',
    name: 'Forest Earth',
    tagline: 'Editorial warm cream, sage forest & terracotta',
    light: {
      canvas: '#FAF7F2',
      surface: '#FFFFFF',
      subtle: '#F3EADE',
      brand: '#46573A',
      accent: '#A3462E',
      ink: '#1F261C',
      border: '#E2DACB',
    },
    dark: {
      canvas: '#121611',
      surface: '#1A2018',
      subtle: '#232B20',
      brand: '#8BA577',
      accent: '#DF7B5E',
      ink: '#F3EFE7',
      border: '#2F3A2C',
    },
  },
  ocean: {
    id: 'ocean',
    name: 'Ocean Breeze',
    tagline: 'Coastal mist, deep sea slate & sunset coral',
    light: {
      canvas: '#F6F9FC',
      surface: '#FFFFFF',
      subtle: '#E7F1F8',
      brand: '#1B5272',
      accent: '#C95B2B',
      ink: '#102433',
      border: '#CFE0EC',
    },
    dark: {
      canvas: '#0D1720',
      surface: '#152431',
      subtle: '#1C3040',
      brand: '#69B3DC',
      accent: '#E88557',
      ink: '#EDF5FA',
      border: '#284155',
    },
  },
  sunset: {
    id: 'sunset',
    name: 'Sunset Terracotta',
    tagline: 'Warm sandstone, desert adobe & amber spice',
    light: {
      canvas: '#FBF6F1',
      surface: '#FFFFFF',
      subtle: '#F4E7DA',
      brand: '#9B3F28',
      accent: '#B5671B',
      ink: '#2A1A14',
      border: '#E8D6C5',
    },
    dark: {
      canvas: '#1A1210',
      surface: '#251A17',
      subtle: '#32231F',
      brand: '#E58064',
      accent: '#EAB15C',
      ink: '#F7ECE6',
      border: '#44302B',
    },
  },
  lavender: {
    id: 'lavender',
    name: 'Alpine Lavender',
    tagline: 'Soft dusk violet, slate ink & wild rose',
    light: {
      canvas: '#F8F6FB',
      surface: '#FFFFFF',
      subtle: '#EFEBF7',
      brand: '#4F4278',
      accent: '#A94B63',
      ink: '#1F1B2E',
      border: '#DFD7ED',
    },
    dark: {
      canvas: '#14131C',
      surface: '#1D1B28',
      subtle: '#272436',
      brand: '#B7ABD9',
      accent: '#E18D9F',
      ink: '#F3F1F8',
      border: '#37334B',
    },
  },
  monochrome: {
    id: 'monochrome',
    name: 'Gallery Mono',
    tagline: 'Minimal charcoal ink, warm linen & stone',
    light: {
      canvas: '#F8F8F6',
      surface: '#FFFFFF',
      subtle: '#ECECE7',
      brand: '#232326',
      accent: '#57534E',
      ink: '#18181B',
      border: '#DDDDD6',
    },
    dark: {
      canvas: '#111113',
      surface: '#1A1A1D',
      subtle: '#252529',
      brand: '#E7E5E4',
      accent: '#B8B4AE',
      ink: '#F4F4F5',
      border: '#34343B',
    },
  },
};

export const THEME_LAST_STORAGE_KEY = 'tripsplit:theme:last';
export const THEME_USER_STORAGE_PREFIX = 'tripsplit:theme:user:';

export function isValidThemeMode(value: unknown): value is ThemeMode {
  return typeof value === 'string' && (THEME_MODES as readonly string[]).includes(value);
}

export function isValidThemePalette(value: unknown): value is ThemePalette {
  return typeof value === 'string' && (THEME_PALETTES as readonly string[]).includes(value);
}

export function parseThemePreference(value: unknown): ThemePreference | null {
  if (!value || typeof value !== 'object' || Array.isArray(value)) {
    return null;
  }

  const record = value as Record<string, unknown>;
  const rawMode = typeof record.mode === 'string' ? record.mode.trim().toLowerCase() : '';
  const rawPalette = typeof record.palette === 'string' ? record.palette.trim().toLowerCase() : '';

  if (!isValidThemeMode(rawMode) || !isValidThemePalette(rawPalette)) {
    return null;
  }

  return {
    mode: rawMode,
    palette: rawPalette,
  };
}

export function resolveEffectiveMode(mode: ThemeMode, systemPrefersDark: boolean): 'light' | 'dark' {
  if (mode === 'system') {
    return systemPrefersDark ? 'dark' : 'light';
  }
  return mode;
}

export function readStoredThemePreference(userId?: string | null): ThemePreference | null {
  if (typeof window === 'undefined') {
    return null;
  }
  try {
    const keys = userId
      ? [`${THEME_USER_STORAGE_PREFIX}${userId}`, THEME_LAST_STORAGE_KEY]
      : [THEME_LAST_STORAGE_KEY];

    for (const key of keys) {
      const raw = window.localStorage.getItem(key);
      if (!raw) continue;
      const parsedJson: unknown = JSON.parse(raw);
      const pref = parseThemePreference(parsedJson);
      if (pref) {
        return pref;
      }
    }
    return null;
  } catch {
    return null;
  }
}

export function writeStoredThemePreference(pref: ThemePreference, userId?: string | null): void {
  if (typeof window === 'undefined') {
    return;
  }
  try {
    const serialized = JSON.stringify(pref);
    window.localStorage.setItem(THEME_LAST_STORAGE_KEY, serialized);
    if (userId) {
      window.localStorage.setItem(`${THEME_USER_STORAGE_PREFIX}${userId}`, serialized);
    }
  } catch {
    // Ignore storage quota or private-mode errors.
  }
}
