import { PAD_BITS, type PadId } from './fingering';

export const KEY_TO_PAD: Readonly<Record<string, PadId>> = {
  KeyA: 'left_index',
  KeyS: 'left_middle',
  KeyD: 'left_ring',
  KeyF: 'left_pinky',
  KeyE: 'small_left',
  KeyV: 'left_thumb',
  KeyJ: 'right_index',
  KeyK: 'right_middle',
  KeyL: 'right_ring',
  Semicolon: 'right_pinky',
  KeyU: 'small_right',
  KeyN: 'right_thumb'
};

export const PAD_KEY_LABEL: Readonly<Record<PadId, string>> = {
  left_index: 'A',
  left_middle: 'S',
  left_ring: 'D',
  left_pinky: 'F',
  small_left: 'E',
  left_thumb: 'V',
  right_index: 'J',
  right_middle: 'K',
  right_ring: 'L',
  right_pinky: ';',
  small_right: 'U',
  right_thumb: 'N'
};

function isEditableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as Element;
  return Boolean(el.closest('input, textarea, select, [contenteditable=""], [contenteditable="true"]'));
}

function isActivatableTarget(target: EventTarget | null): boolean {
  if (!target || typeof (target as Element).closest !== 'function') return false;
  const el = target as Element;
  return Boolean(el.closest('button, a[href], summary, [role="button"], [role="link"]'));
}

export function createKeyboardController(onChange: (mask: number, play: boolean) => void) {
  const held = new Set<string>();
  let currentMask = 0;
  let currentPlay = false;

  function emitIfChanged() {
    let mask = 0;
    let play = false;
    for (const code of held) {
      if (code === 'Space') {
        play = true;
      } else {
        const pad = KEY_TO_PAD[code];
        if (pad) mask |= 1 << PAD_BITS[pad];
      }
    }
    if (mask !== currentMask || play !== currentPlay) {
      currentMask = mask;
      currentPlay = play;
      onChange(mask, play);
    }
  }

  return {
    handleKeyDown(e: KeyboardEvent): boolean {
      if (e.metaKey || e.ctrlKey || e.altKey || e.isComposing) return false;
      const isPad = e.code in KEY_TO_PAD;
      const isPlay = e.code === 'Space';
      if (!isPad && !isPlay) return false;
      if (isEditableTarget(e.target)) return false;
      if (isPlay && isActivatableTarget(e.target)) return false;

      e.preventDefault();
      if (e.repeat) return true;
      held.add(e.code);
      emitIfChanged();
      return true;
    },
    handleKeyUp(e: KeyboardEvent): boolean {
      if (!held.has(e.code)) return false;
      held.delete(e.code);
      emitIfChanged();
      return true;
    },
    clear() {
      if (held.size === 0) return;
      held.clear();
      emitIfChanged();
    }
  };
}
