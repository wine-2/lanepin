import type { OverlayLayout, OverlayMode, OverlaySettings, PresetId } from '../types';

export interface OverlayPresetSpec {
  id: PresetId;
  icon: string;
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
    icon: '⭐',
    mode: 'pin',
    overlayLayout: 'compact_stack',
    fontSize: 12,
    opacity: 0.88,
    width: 360,
    height: 280,
  },
  minimal: {
    id: 'minimal',
    icon: '🪶',
    mode: 'peek',
    overlayLayout: 'matchup_only',
    fontSize: 11,
    opacity: 0.82,
    width: 300,
    height: 200,
  },
  study: {
    id: 'study',
    icon: '📚',
    mode: 'pin',
    overlayLayout: 'all_stack',
    fontSize: 13,
    opacity: 0.92,
    width: 420,
    height: 360,
  },
};

export const PRESET_ORDER: readonly PresetId[] = ['recommended', 'minimal', 'study'] as const;

/**
 * Applies one of the 3 curated presets onto the current OverlaySettings
 * while preserving window position, lock state, hotkeys, language, and onboarding state.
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
