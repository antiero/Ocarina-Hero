import { describe, expect, it, vi } from 'vitest';
import { PAD_BITS } from './fingering';
import { createKeyboardController, KEY_TO_PAD, PAD_KEY_LABEL } from './keyboard';

function keyEvent(code: string, opts: Partial<KeyboardEventInit> = {}, target?: EventTarget): KeyboardEvent {
  const ev = new KeyboardEvent('keydown', { code, cancelable: true, ...opts });
  if (target) {
    Object.defineProperty(ev, 'target', { value: target });
  }
  return ev;
}

describe('keyboard controller', () => {
  it('maps left and right hand QWERTY keys to all 12 pads', () => {
    expect(Object.keys(KEY_TO_PAD)).toHaveLength(12);
    expect(Object.keys(PAD_KEY_LABEL)).toHaveLength(12);

    const onChange = vi.fn();
    const kb = createKeyboardController(onChange);

    kb.handleKeyDown(keyEvent('KeyA'));
    expect(onChange).toHaveBeenLastCalledWith(1 << PAD_BITS.left_index, false);

    kb.handleKeyDown(keyEvent('KeyJ'));
    expect(onChange).toHaveBeenLastCalledWith(
      (1 << PAD_BITS.left_index) | (1 << PAD_BITS.right_index),
      false
    );

    kb.handleKeyDown(keyEvent('Space'));
    expect(onChange).toHaveBeenLastCalledWith(
      (1 << PAD_BITS.left_index) | (1 << PAD_BITS.right_index),
      true
    );

    kb.handleKeyUp(keyEvent('KeyA'));
    expect(onChange).toHaveBeenLastCalledWith(1 << PAD_BITS.right_index, true);

    kb.clear();
    expect(onChange).toHaveBeenLastCalledWith(0, false);
  });

  it('ignores modifier combos, repeats, and editable targets', () => {
    const onChange = vi.fn();
    const kb = createKeyboardController(onChange);

    expect(kb.handleKeyDown(keyEvent('KeyA', { ctrlKey: true }))).toBe(false);
    expect(kb.handleKeyDown(keyEvent('KeyA', { metaKey: true }))).toBe(false);
    expect(kb.handleKeyDown(keyEvent('KeyA', { altKey: true }))).toBe(false);

    const input = document.createElement('input');
    expect(kb.handleKeyDown(keyEvent('KeyA', {}, input))).toBe(false);

    const btn = document.createElement('button');
    expect(kb.handleKeyDown(keyEvent('Space', {}, btn))).toBe(false);
    // Letter keys still work if focus happened to land on a non-input button
    expect(kb.handleKeyDown(keyEvent('KeyA', {}, btn))).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);

    // Repeat does not re-emit
    expect(kb.handleKeyDown(keyEvent('KeyA', { repeat: true }))).toBe(true);
    expect(onChange).toHaveBeenCalledTimes(1);
  });
});
