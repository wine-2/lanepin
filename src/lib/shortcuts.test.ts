import { describe, expect, it, vi } from 'vitest';
import {
  beginShortcutCapture,
  captureShortcutFromKeyEvent,
  detectActiveShortcutPreset,
  hasPracticeToolConflictRisk,
  SHORTCUT_PRESETS,
  type KeyEventLike,
} from './shortcuts';

describe('native shortcut capture lifecycle', () => {
  it('restores registrations after an early cancellation before opening the next capture', async () => {
    const setActive = vi.fn(async (_active: boolean) => {});
    const first = beginShortcutCapture(setActive, Promise.resolve());
    const stopped = first.stop();
    expect(first.stop()).toBe(stopped);
    const next = beginShortcutCapture(setActive, stopped);

    await next.ready;
    expect(setActive.mock.calls).toEqual([[true], [false], [true]]);
    await next.stop();
    expect(setActive.mock.calls).toEqual([[true], [false], [true], [false]]);
  });

  it('attempts to restore any partially released shortcuts after suspension fails', async () => {
    const setActive = vi.fn(async (active: boolean) => {
      if (active) throw new Error('Failed to suspend shortcuts');
    });
    const capture = beginShortcutCapture(setActive, Promise.resolve());
    await expect(capture.ready).rejects.toThrow('Failed to suspend shortcuts');
    await capture.stop();
    expect(setActive.mock.calls).toEqual([[true], [false]]);
  });
});

function keyEv(partial: Partial<KeyEventLike>): KeyEventLike {
  return {
    key: '',
    code: '',
    ctrlKey: false,
    altKey: false,
    shiftKey: false,
    metaKey: false,
    ...partial,
  };
}

describe('shortcut key recorder conversion', () => {
  it('accepts standalone function keys F1-F11 and navigation keys', () => {
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'F6', code: 'F6' }))).toEqual({
      status: 'ok',
      shortcut: 'F6',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'F7', code: 'F7' }))).toEqual({
      status: 'ok',
      shortcut: 'F7',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'F8', code: 'F8' }))).toEqual({
      status: 'ok',
      shortcut: 'F8',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'Insert', code: 'Insert' }))).toEqual({
      status: 'ok',
      shortcut: 'Insert',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: '1', code: 'Numpad1' }))).toEqual({
      status: 'ok',
      shortcut: 'Numpad1',
    });
  });

  it.each([
    ['1', '!'],
    ['2', '@'],
    ['3', '#'],
  ])('records Ctrl+Shift+%s from the physical number key', (digit, key) => {
    expect(
      captureShortcutFromKeyEvent(
        keyEv({ key, code: `Digit${digit}`, ctrlKey: true, shiftKey: true }),
      ),
    ).toEqual({ status: 'ok', shortcut: `Ctrl+Shift+${digit}` });
  });

  it('formats modifier + key combinations in canonical Tauri order', () => {
    expect(
      captureShortcutFromKeyEvent(
        keyEv({ key: 'M', code: 'KeyM', ctrlKey: true, shiftKey: true }),
      ),
    ).toEqual({
      status: 'ok',
      shortcut: 'Ctrl+Shift+M',
    });
    expect(
      captureShortcutFromKeyEvent(keyEv({ key: '1', code: 'Digit1', altKey: true })),
    ).toEqual({
      status: 'ok',
      shortcut: 'Alt+1',
    });
    expect(
      captureShortcutFromKeyEvent(keyEv({ key: 'F12', code: 'F12', ctrlKey: true })),
    ).toEqual({
      status: 'ok',
      shortcut: 'Ctrl+F12',
    });
  });

  it('handles cancel, modifier-only, reserved OS keys, and bare letters cleanly', () => {
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'Escape', code: 'Escape' }))).toEqual({
      status: 'cancel',
    });
    expect(
      captureShortcutFromKeyEvent(keyEv({ key: 'Control', code: 'ControlLeft', ctrlKey: true })),
    ).toEqual({
      status: 'modifier_only',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'F12', code: 'F12' }))).toEqual({
      status: 'reserved',
      reason: 'os_f12',
    });
    expect(
      captureShortcutFromKeyEvent(keyEv({ key: 'Meta', code: 'MetaLeft', metaKey: true })),
    ).toEqual({
      status: 'reserved',
      reason: 'os_win_key',
    });
    expect(
      captureShortcutFromKeyEvent(keyEv({ key: 'm', code: 'KeyM', metaKey: true })),
    ).toEqual({
      status: 'reserved',
      reason: 'os_win_key',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: 'a', code: 'KeyA' }))).toEqual({
      status: 'need_modifier',
    });
    expect(captureShortcutFromKeyEvent(keyEv({ key: '5', code: 'Digit5' }))).toEqual({
      status: 'need_modifier',
    });
  });
});

describe('shortcut presets and Practice Tool conflict detection', () => {
  it('detects standard, conflict_avoid, and custom shortcut sets accurately', () => {
    expect(detectActiveShortcutPreset(SHORTCUT_PRESETS.standard)).toBe('standard');
    expect(detectActiveShortcutPreset(SHORTCUT_PRESETS.conflict_avoid)).toBe('conflict_avoid');
    expect(
      detectActiveShortcutPreset({
        peekShortcut: 'Ctrl+Alt+1',
        lockShortcut: 'Ctrl+Shift+2',
        cycleScopeShortcut: 'Ctrl+Alt+3',
      }),
    ).toBe('custom');
  });

  it('flags Practice Tool / bare F-key conflict risks and clears when using Ctrl+Alt preset', () => {
    expect(hasPracticeToolConflictRisk(SHORTCUT_PRESETS.standard)).toBe(true);
    expect(hasPracticeToolConflictRisk(SHORTCUT_PRESETS.conflict_avoid)).toBe(false);
    expect(
      hasPracticeToolConflictRisk({
        peekShortcut: 'F6',
        lockShortcut: 'Ctrl+Alt+2',
        cycleScopeShortcut: 'Ctrl+Alt+3',
      }),
    ).toBe(true);
    expect(
      hasPracticeToolConflictRisk({
        peekShortcut: '',
        lockShortcut: 'Alt+2',
        cycleScopeShortcut: 'Ctrl+Alt+3',
      }),
    ).toBe(false);
  });
});
