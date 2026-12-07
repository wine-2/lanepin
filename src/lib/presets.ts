import { DEFAULT_OVERLAY_SETTINGS, type OverlayLayout, type OverlayMode, type OverlaySettings, type PresetId } from '../types';

export interface OverlayPresetSpec {
  id: PresetId;
  mode: OverlayMode;
  overlayLayout: OverlayLayout;
  fontSize: number;
  opacity: number;
  width: number;
  height: number;
}

export const OVERLAY_PRESETS: Record<PresetId, OverlayPresetSpec> = {
  recommended: {
    id: 'recommended',
    mode: 'pin',
    overlayLayout: 'compact_stack',
    fontSize: 13,
    opacity: DEFAULT_OVERLAY_SETTINGS.opacity,
    width: 360,
    height: 280,
  },
  minimal: {
    id: 'minimal',
    mode: 'peek',
    overlayLayout: 'matchup_only',
    fontSize: 12,
    opacity: 0.82,
    width: 300,
    height: 200,
  },
  study: {
    id: 'study',
    mode: 'pin',
    overlayLayout: 'all_stack',
    fontSize: 14,
    opacity: 0.92,
    width: 420,
    height: 360,
  },
};

export const PRESET_ORDER: readonly PresetId[] = ['recommended', 'minimal', 'study'] as const;

/**
 * Applies one of the 3 presets onto the current OverlaySettings
 * while preserving window position, lock state, hotkeys, language, and champ-select setting.
 */
export function applyPresetToSettings(
  current: OverlaySettings,
  presetId: PresetId,
): OverlaySettings {
  const spec = OVERLAY_PRESETS[presetId];
  return {
    ...current,
    preset: spec.id,
    mode: spec.mode,
    overlayLayout: spec.overlayLayout,
    fontSize: spec.fontSize,
    opacity: spec.opacity,
    width: spec.width,
    height: spec.height,
  };
}
