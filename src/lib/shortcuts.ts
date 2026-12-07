export type ShortcutPresetId = 'standard' | 'conflict_avoid';

export interface ShortcutPresetSpec {
  id: ShortcutPresetId;
  peekShortcut: string;
  lockShortcut: string;
  cycleScopeShortcut: string;
}

export const SHORTCUT_PRESETS: Record<ShortcutPresetId, ShortcutPresetSpec> = {
  standard: {
    id: 'standard',
    peekShortcut: 'Ctrl+Shift+1',
    lockShortcut: 'Ctrl+Shift+2',
    cycleScopeShortcut: 'Ctrl+Shift+3',
  },
  conflict_avoid: {
    id: 'conflict_avoid',
    peekShortcut: 'Ctrl+Alt+1',
    lockShortcut: 'Ctrl+Alt+2',
    cycleScopeShortcut: 'Ctrl+Alt+3',
  },
};

export const SHORTCUT_PRESET_ORDER: readonly ShortcutPresetId[] = [
  'standard',
  'conflict_avoid',
] as const;

export function detectActiveShortcutPreset(settings: {
  peekShortcut: string;
  lockShortcut: string;
  cycleScopeShortcut: string;
}): ShortcutPresetId | 'custom' {
  const peek = (settings.peekShortcut ?? '').trim().toLowerCase();
  const lock = (settings.lockShortcut ?? '').trim().toLowerCase();
  const cycle = (settings.cycleScopeShortcut ?? '').trim().toLowerCase();
  for (const id of SHORTCUT_PRESET_ORDER) {
    const spec = SHORTCUT_PRESETS[id];
    if (
      peek === spec.peekShortcut.toLowerCase() &&
      lock === spec.lockShortcut.toLowerCase() &&
      cycle === spec.cycleScopeShortcut.toLowerCase()
    ) {
      return id;
    }
  }
  return 'custom';
}

/**
 * Returns true if any configured shortcut uses Ctrl+Shift+... (which can overlap
 * with LoL Practice Tool bindings) or a bare F-key (F1-F12).
 */
export function hasPracticeToolConflictRisk(settings: {
  peekShortcut: string;
  lockShortcut: string;
  cycleScopeShortcut: string;
}): boolean {
  const list = [settings.peekShortcut, settings.lockShortcut, settings.cycleScopeShortcut];
  return list.some((raw) => {
    const trimmed = (raw ?? '').trim();
    if (!trimmed) return false;
    return /^ctrl\+shift\+/i.test(trimmed) || /^f([1-9]|1[0-2])$/i.test(trimmed);
  });
}

export interface KeyEventLike {
  key: string;
  code: string;
  ctrlKey: boolean;
  altKey: boolean;
  shiftKey: boolean;
  metaKey: boolean;
}

export type ShortcutCaptureResult =
  | { status: 'ok'; shortcut: string }
  | { status: 'cancel' }
  | { status: 'modifier_only' }
  | { status: 'reserved'; reason: 'os_f12' | 'os_win_key' }
  | { status: 'need_modifier' }
  | { status: 'unsupported' };

export function beginShortcutCapture(
  setActive: (active: boolean) => Promise<void>,
  previous: Promise<void>,
) {
  const ready = previous.catch(() => {}).then(() => setActive(true));
  let stopped: Promise<void> | undefined;
  return {
    ready,
    stop() {
      stopped ??= ready.catch(() => {}).then(() => setActive(false));
      return stopped;
    },
  };
}

const MODIFIER_KEYS = new Set([
  'Control',
  'Alt',
  'Shift',
  'Meta',
  'OS',
  'AltGraph',
  'CapsLock',
  'NumLock',
  'ScrollLock',
]);

const STANDALONE_KEYS: Record<string, string> = {
  Insert: 'Insert',
  Delete: 'Delete',
  Home: 'Home',
  End: 'End',
  PageUp: 'PageUp',
  PageDown: 'PageDown',
  Pause: 'Pause',
};

const MODIFIED_ONLY_CODE_MAP: Record<string, string> = {
  Space: 'Space',
  Tab: 'Tab',
  Backquote: 'Backquote',
  Minus: 'Minus',
  Equal: 'Equal',
  BracketLeft: 'BracketLeft',
  BracketRight: 'BracketRight',
  Backslash: 'Backslash',
  Semicolon: 'Semicolon',
  Quote: 'Quote',
  Comma: 'Comma',
  Period: 'Period',
  Slash: 'Slash',
  ArrowUp: 'ArrowUp',
  ArrowDown: 'ArrowDown',
  ArrowLeft: 'ArrowLeft',
  ArrowRight: 'ArrowRight',
};

/**
 * Converts a DOM KeyboardEvent into a Tauri `global-shortcut` compatible string
 * (e.g. `Ctrl+Shift+1`, `Alt+1`, `F6`).
 */
export function captureShortcutFromKeyEvent(ev: KeyEventLike): ShortcutCaptureResult {
  const key = ev.key ?? '';
  const code = ev.code ?? '';

  if (key === 'Meta' || key === 'OS' || ev.metaKey) {
    return { status: 'reserved', reason: 'os_win_key' };
  }

  if (MODIFIER_KEYS.has(key)) {
    return { status: 'modifier_only' };
  }

  const hasModifier = ev.ctrlKey || ev.altKey || ev.shiftKey;

  if (key === 'Escape' && !hasModifier) {
    return { status: 'cancel' };
  }

  const modifiers: string[] = [];
  if (ev.ctrlKey) modifiers.push('Ctrl');
  if (ev.altKey) modifiers.push('Alt');
  if (ev.shiftKey) modifiers.push('Shift');

  // Function keys F1..F24
  const fnMatch = /^F([1-9]|1\d|2[0-4])$/i.exec(code) || /^F([1-9]|1\d|2[0-4])$/i.exec(key);
  if (fnMatch) {
    const fnKey = `F${fnMatch[1]}`;
    if (fnKey === 'F12' && !hasModifier) {
      return { status: 'reserved', reason: 'os_f12' };
    }
    return {
      status: 'ok',
      shortcut: [...modifiers, fnKey].join('+'),
    };
  }

  // Standalone navigation keys (Insert, Home, End, PageUp, PageDown, Delete, Pause)
  if (STANDALONE_KEYS[code]) {
    return {
      status: 'ok',
      shortcut: [...modifiers, STANDALONE_KEYS[code]].join('+'),
    };
  }

  // Letter keys KeyA..KeyZ (require modifier)
  const letterMatch = /^Key([A-Z])$/.exec(code);
  if (letterMatch) {
    if (!hasModifier) return { status: 'need_modifier' };
    return {
      status: 'ok',
      shortcut: [...modifiers, letterMatch[1]].join('+'),
    };
  }

  // Digit keys Digit0..Digit9 (require modifier)
  const digitMatch = /^Digit([0-9])$/.exec(code);
  if (digitMatch) {
    if (!hasModifier) return { status: 'need_modifier' };
    return {
      status: 'ok',
      shortcut: [...modifiers, digitMatch[1]].join('+'),
    };
  }

  // Numpad keys Numpad0..Numpad9 (allowed standalone or with modifier)
  const numpadMatch = /^Numpad([0-9])$/.exec(code);
  if (numpadMatch) {
    return {
      status: 'ok',
      shortcut: [...modifiers, `Numpad${numpadMatch[1]}`].join('+'),
    };
  }

  // Punctuation / Space / Arrows (require modifier)
  if (MODIFIED_ONLY_CODE_MAP[code]) {
    if (!hasModifier) return { status: 'need_modifier' };
    return {
      status: 'ok',
      shortcut: [...modifiers, MODIFIED_ONLY_CODE_MAP[code]].join('+'),
    };
  }

  // Fallback for single ASCII letters when synthetic events omit `code`
  if (/^[a-zA-Z]$/.test(key)) {
    if (!hasModifier) return { status: 'need_modifier' };
    return {
      status: 'ok',
      shortcut: [...modifiers, key.toUpperCase()].join('+'),
    };
  }
  if (/^[0-9]$/.test(key)) {
    if (!hasModifier) return { status: 'need_modifier' };
    return {
      status: 'ok',
      shortcut: [...modifiers, key].join('+'),
    };
  }

  return { status: 'unsupported' };
}
