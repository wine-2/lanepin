import { describe, expect, it } from 'vitest';
import { captureShortcutFromKeyEvent, type KeyEventLike } from './shortcuts';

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
