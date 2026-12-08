import React, { useState } from 'react';
import {
  Check,
  CheckCircle2,
  Cloud,
  Laptop,
  MapPin,
  Monitor,
  Moon,
  Palette,
  RotateCcw,
  Sun,
} from 'lucide-react';
import { useTheme } from '../context/ThemeContext';
import {
  DEFAULT_THEME_PREFERENCE,
  THEME_PALETTES,
  THEME_PALETTE_META,
  resolveEffectiveMode,
  type ThemeMode,
  type ThemePalette,
} from '../lib/theme';
import { Badge } from '../components/ui/Badge';
import { Button } from '../components/ui/Button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '../components/ui/Card';

export const AppearanceSettingsView: React.FC = () => {
  const {
    preference,
    effectiveMode,
    isSaving,
    syncStatus,
    setMode,
    setPalette,
    setPreference,
    resetTheme,
  } = useTheme();

  const [hoveredPalette, setHoveredPalette] = useState<ThemePalette | null>(null);
  const [hoveredMode, setHoveredMode] = useState<ThemeMode | null>(null);

  const previewPalette = hoveredPalette ?? preference.palette;
  const previewMode = hoveredMode ?? preference.mode;
  const resolvedPreviewDark = resolveEffectiveMode(
    previewMode,
    effectiveMode === 'dark',
  ) === 'dark';
  const previewSwatches = THEME_PALETTE_META[previewPalette][resolvedPreviewDark ? 'dark' : 'light'];

  const modeOptions: Array<{
    id: ThemeMode;
    label: string;
    description: string;
    icon: React.ReactNode;
  }> = [
    {
      id: 'light',
      label: 'Light',
      description: 'Crisp warm paper daylight',
      icon: <Sun className="w-4 h-4" />,
    },
    {
      id: 'dark',
      label: 'Dark',
      description: 'Restful low-glare evening',
      icon: <Moon className="w-4 h-4" />,
    },
    {
      id: 'system',
      label: 'System',
      description: `Follows device (${effectiveMode})`,
      icon: <Monitor className="w-4 h-4" />,
    },
  ];

  return (
    <div className="space-y-6 pb-16 lg:pb-8">
      {/* Header */}
      <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4">
        <div>
          <span className="inline-flex items-center gap-1.5 text-[11px] font-bold uppercase tracking-wider text-brand">
            <Palette className="w-3.5 h-3.5" />
            <span>Personalization</span>
          </span>
          <h2 className="font-display text-3xl sm:text-4xl text-ink mt-0.5">
            Appearance &amp; Colour Themes
          </h2>
          <p className="text-xs sm:text-sm text-ink-secondary mt-1 max-w-2xl">
            Preview every palette before choosing. Updates apply immediately across buttons,
            cards, charts, dialogs, and navigation, and sync per account.
          </p>
        </div>

        <div className="flex items-center gap-2.5 shrink-0">
          <Badge variant={syncStatus === 'synced' ? 'green' : 'sky'} size="sm" icon={syncStatus === 'synced' ? <Cloud className="w-3 h-3" /> : <Laptop className="w-3 h-3" />}>
            {isSaving
              ? 'Saving...'
              : syncStatus === 'synced'
              ? 'Synced to profile'
              : 'Saved on device'}
          </Badge>
          <Button
            type="button"
            variant="outline"
            size="sm"
            onClick={() => void resetTheme()}
            disabled={
              preference.mode === DEFAULT_THEME_PREFERENCE.mode &&
              preference.palette === DEFAULT_THEME_PREFERENCE.palette
            }
            leftIcon={<RotateCcw className="w-3.5 h-3.5" />}
          >
            Reset Default
          </Button>
        </div>
      </div>

      {/* Interactive Live Preview Inspector + Controls */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-7 space-y-6">
          {/* Brightness Mode */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Display Mode</CardTitle>
                <CardDescription>
                  Choose Light, Dark, or follow your operating system preference automatically.
                </CardDescription>
              </div>
              <Badge variant="orange" size="sm">
                Active: {effectiveMode}
              </Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-3 gap-3">
              {modeOptions.map((option) => {
                const isSelected = preference.mode === option.id;
                return (
                  <button
                    key={option.id}
                    type="button"
                    onMouseEnter={() => setHoveredMode(option.id)}
                    onMouseLeave={() => setHoveredMode(null)}
                    onFocus={() => setHoveredMode(option.id)}
                    onBlur={() => setHoveredMode(null)}
                    onClick={() => void setMode(option.id)}
                    aria-pressed={isSelected}
                    className={`p-4 rounded-2xl border text-left transition-all flex flex-col gap-2 ${
                      isSelected
                        ? 'border-brand bg-brand-soft ring-2 ring-brand/25'
                        : 'border-border-main bg-surface hover:bg-subtle/60 hover:border-border-strong'
                    }`}
                  >
                    <div className="flex items-center justify-between">
                      <span
                        className={`w-9 h-9 rounded-xl flex items-center justify-center ${
                          isSelected
                            ? 'bg-brand text-brand-fg'
                            : 'bg-subtle text-ink border border-border-main'
                        }`}
                      >
                        {option.icon}
                      </span>
                      {isSelected && <CheckCircle2 className="w-4 h-4 text-brand shrink-0" />}
                    </div>
                    <div>
                      <p className="text-sm font-bold text-ink">{option.label}</p>
                      <p className="text-xs text-ink-muted mt-0.5">{option.description}</p>
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>

          {/* 5 Editorial Colour Palettes */}
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Editorial Colour Palette</CardTitle>
                <CardDescription>
                  Hover any palette to inspect contrast in the live preview card before applying.
                </CardDescription>
              </div>
              <Badge variant="sky" size="sm">
                5 Palettes
              </Badge>
            </CardHeader>
            <CardContent className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              {THEME_PALETTES.map((paletteId) => {
                const meta = THEME_PALETTE_META[paletteId];
                const swatches = meta[resolvedPreviewDark ? 'dark' : 'light'];
                const isSelected = preference.palette === paletteId;

                return (
                  <button
                    key={paletteId}
                    type="button"
                    onMouseEnter={() => setHoveredPalette(paletteId)}
                    onMouseLeave={() => setHoveredPalette(null)}
                    onFocus={() => setHoveredPalette(paletteId)}
                    onBlur={() => setHoveredPalette(null)}
                    onClick={() => void setPalette(paletteId)}
                    aria-pressed={isSelected}
                    className={`rounded-2xl border p-3.5 text-left transition-all group ${
                      isSelected
                        ? 'border-brand ring-2 ring-brand/30 bg-brand-soft/60'
                        : 'border-border-main bg-surface hover:border-border-strong hover:shadow-sm'
                    }`}
                  >
                    {/* Live Mini UI Swatch Preview BEFORE Selection */}
                    <div
                      className="rounded-xl p-3 border mb-3 space-y-2.5 transition-transform group-hover:scale-[1.01]"
                      style={{
                        backgroundColor: swatches.canvas,
                        borderColor: swatches.border,
                        color: swatches.ink,
                      }}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <div className="flex items-center gap-1.5">
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: swatches.brand }}
                          />
                          <span
                            className="w-3 h-3 rounded-full"
                            style={{ backgroundColor: swatches.accent }}
                          />
                          <span
                            className="w-3 h-3 rounded-full border"
                            style={{
                              backgroundColor: swatches.subtle,
                              borderColor: swatches.border,
                            }}
                          />
                        </div>
                        <span
                          className="text-[10px] font-bold px-2 py-0.5 rounded-md"
                          style={{
                            backgroundColor: swatches.brand,
                            color: resolvedPreviewDark ? swatches.canvas : '#FFFFFF',
                          }}
                        >
                          Active
                        </span>
                      </div>

                      <div
                        className="rounded-lg p-2 border flex items-center justify-between gap-2"
                        style={{
                          backgroundColor: swatches.surface,
                          borderColor: swatches.border,
                        }}
                      >
                        <div className="space-y-1 min-w-0">
                          <div
                            className="text-[11px] font-bold truncate"
                            style={{ color: swatches.ink }}
                          >
                            Udaipur Heritage Tour
                          </div>
                          <div className="flex items-center gap-1.5">
                            <span
                              className="inline-block h-1.5 w-10 rounded-full"
                              style={{ backgroundColor: swatches.brand }}
                            />
                            <span
                              className="inline-block h-1.5 w-6 rounded-full"
                              style={{ backgroundColor: swatches.accent }}
                            />
                          </div>
                        </div>
                        <span
                          className="text-[10px] font-bold px-2 py-1 rounded-md shrink-0"
                          style={{
                            backgroundColor: swatches.accent,
                            color: resolvedPreviewDark ? swatches.canvas : '#FFFFFF',
                          }}
                        >
                          Split
                        </span>
                      </div>
                    </div>

                    {/* Palette Label */}
                    <div className="flex items-start justify-between gap-2">
                      <div>
                        <p className="text-sm font-bold text-ink">{meta.name}</p>
                        <p className="text-xs text-ink-muted mt-0.5">{meta.tagline}</p>
                      </div>
                      {isSelected && (
                        <span className="w-5 h-5 rounded-full bg-brand text-brand-fg flex items-center justify-center shrink-0 mt-0.5">
                          <Check className="w-3 h-3 stroke-[3]" />
                        </span>
                      )}
                    </div>
                  </button>
                );
              })}
            </CardContent>
          </Card>
        </div>

        {/* Interactive Stage Preview BEFORE committing */}
        <div className="xl:col-span-5 xl:sticky xl:top-20">
          <Card>
            <CardHeader>
              <div>
                <CardTitle>Live Theme Preview</CardTitle>
                <CardDescription>
                  {hoveredPalette || hoveredMode
                    ? `Previewing ${THEME_PALETTE_META[previewPalette].name} (${
                        resolvedPreviewDark ? 'Dark' : 'Light'
                      }) — click to apply.`
                    : `Currently active: ${THEME_PALETTE_META[preference.palette].name} (${
                        effectiveMode
                      })`}
                </CardDescription>
              </div>
              <Badge variant={hoveredPalette || hoveredMode ? 'orange' : 'green'} size="sm">
                {hoveredPalette || hoveredMode ? 'Preview' : 'Applied'}
              </Badge>
            </CardHeader>
            <CardContent>
              <div
                className="rounded-2xl p-4 sm:p-5 border space-y-4 transition-colors duration-200"
                style={{
                  backgroundColor: previewSwatches.canvas,
                  borderColor: previewSwatches.border,
                  color: previewSwatches.ink,
                }}
              >
                {/* Simulated Nav Pill Row */}
                <div className="flex items-center justify-between gap-2">
                  <div className="flex items-center gap-2">
                    <span
                      className="w-7 h-7 rounded-lg flex items-center justify-center text-xs font-bold"
                      style={{
                        backgroundColor: previewSwatches.brand,
                        color: resolvedPreviewDark ? previewSwatches.canvas : '#FFFFFF',
                      }}
                    >
                      TS
                    </span>
                    <span className="font-display text-base">
                      Trip<span style={{ color: previewSwatches.accent }}>Split</span>
                    </span>
                  </div>
                  <div className="flex items-center gap-1.5">
                    <span
                      className="text-[11px] font-semibold px-2.5 py-1 rounded-lg border"
                      style={{
                        backgroundColor: previewSwatches.subtle,
                        borderColor: previewSwatches.border,
                        color: previewSwatches.ink,
                      }}
                    >
                      INR ₹45,000
                    </span>
                  </div>
                </div>

                {/* Simulated Destination Card */}
                <div
                  className="rounded-xl border overflow-hidden"
                  style={{
                    backgroundColor: previewSwatches.surface,
                    borderColor: previewSwatches.border,
                  }}
                >
                  <div className="h-24 relative overflow-hidden">
                    <img
                      src="/images/destinations/kerala.jpg"
                      alt="Kerala preview backdrop"
                      className="w-full h-full object-cover"
                    />
                    <div className="absolute inset-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent" />
                    <div className="absolute bottom-2 left-3 right-3 flex items-center justify-between text-white">
                      <span className="font-display text-sm">Kerala Backwaters</span>
                      <span className="text-[10px] font-mono bg-black/45 px-2 py-0.5 rounded">
                        5 Days
                      </span>
                    </div>
                  </div>
                  <div className="p-3.5 space-y-3">
                    <div className="flex items-center justify-between text-xs">
                      <span className="flex items-center gap-1 opacity-80">
                        <MapPin className="w-3.5 h-3.5" style={{ color: previewSwatches.accent }} />
                        <span>Alleppey &amp; Munnar</span>
                      </span>
                      <span className="font-mono font-bold">4 travelers</span>
                    </div>

                    {/* Expense bar visualization preview */}
                    <div className="space-y-1.5">
                      <div className="flex justify-between text-[10px] uppercase tracking-wider opacity-75 font-semibold">
                        <span>Expense Split Preview</span>
                        <span>68% Settled</span>
                      </div>
                      <div
                        className="h-2 rounded-full overflow-hidden flex"
                        style={{ backgroundColor: previewSwatches.subtle }}
                      >
                        <div className="h-full w-1/2" style={{ backgroundColor: previewSwatches.brand }} />
                        <div className="h-full w-1/4" style={{ backgroundColor: previewSwatches.accent }} />
                      </div>
                    </div>

                    {/* Buttons */}
                    <div className="flex items-center gap-2 pt-1">
                      <span
                        className="flex-1 text-center text-xs font-semibold py-2 rounded-lg"
                        style={{
                          backgroundColor: previewSwatches.brand,
                          color: resolvedPreviewDark ? previewSwatches.canvas : '#FFFFFF',
                        }}
                      >
                        Primary Action
                      </span>
                      <span
                        className="flex-1 text-center text-xs font-semibold py-2 rounded-lg"
                        style={{
                          backgroundColor: previewSwatches.accent,
                          color: resolvedPreviewDark ? previewSwatches.canvas : '#FFFFFF',
                        }}
                      >
                        Accent Action
                      </span>
                    </div>
                  </div>
                </div>

                {/* Quick Apply when hovering another palette */}
                {(previewPalette !== preference.palette || previewMode !== preference.mode) && (
                  <Button
                    type="button"
                    variant="primary"
                    size="sm"
                    className="w-full"
                    onClick={() => void setPreference({ mode: previewMode, palette: previewPalette })}
                  >
                    Apply {THEME_PALETTE_META[previewPalette].name} Now
                  </Button>
                )}
              </div>
            </CardContent>
          </Card>
        </div>
      </div>
    </div>
  );
};
