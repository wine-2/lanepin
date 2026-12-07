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
 * (e.g. `F6`, `F7`, `Ctrl+Shift+M`, `Alt+1`).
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
