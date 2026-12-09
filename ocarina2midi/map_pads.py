"""Guided mapping of the HORI Electric Ocarina's touch pads to HID report bits.

Run:  .venv/bin/python map_pads.py
Touch each pad when asked; the script records which bit responds and saves
pad_map.json next to this file.
"""

import json
import os
import sys
import time

import hid

VID, PID = 0x0F0D, 0x0303
PAD_BYTE_LO, PAD_BYTE_HI, PLAY_BYTE, PLAY_MASK = 31, 32, 33, 0x04
STABLE_S = 0.6

PADS = [
    ("left_index", "LEFT INDEX finger pad (top, left hand, nearest the mouthpiece)"),
    ("left_middle", "LEFT MIDDLE finger pad"),
    ("left_ring", "LEFT RING finger pad"),
    ("left_pinky", "LEFT PINKY pad"),
    ("right_index", "RIGHT INDEX finger pad"),
    ("right_middle", "RIGHT MIDDLE finger pad"),
    ("right_ring", "RIGHT RING finger pad"),
    ("right_pinky", "RIGHT PINKY pad (near the tail)"),
    ("left_thumb", "LEFT THUMB pad (underside)"),
    ("right_thumb", "RIGHT THUMB pad (underside)"),
]


def bits_of(mask):
    return [i for i in range(16) if mask >> i & 1]


class Ocarina:
    def __init__(self):
        self.dev = hid.device()
        self.dev.open(VID, PID)
        self.dev.set_nonblocking(True)
        self.last = None

    def state(self):
        """Return (pad_mask, play_pressed) from the newest queued report."""
        for _ in range(64):  # drain what is queued, newest wins
            r = self.dev.read(64)
            if not r:
                break
            self.last = r
        if self.last is None:
            return 0, False
        mask = self.last[PAD_BYTE_LO] | (self.last[PAD_BYTE_HI] << 8)
        play = not (self.last[PLAY_BYTE] & PLAY_MASK)
        return mask, play


def wait_stable(oc, accept, timeout=30.0):
    """Wait until the pad mask satisfies accept(mask) and holds for STABLE_S."""
    since, cur = None, None
    t_end = time.time() + timeout
    while time.time() < t_end:
        mask, _ = oc.state()
        if mask != cur:
            cur, since = mask, time.time()
        elif accept(mask) and time.time() - since >= STABLE_S:
            return mask
        time.sleep(0.01)
    return None


def wait_clear(oc):
    print("   ...release all pads", end="", flush=True)
    wait_stable(oc, lambda m: m == 0, timeout=120)
    print(" ok")


def main():
    try:
        oc = Ocarina()
    except OSError:
        sys.exit("Could not open the ocarina (0f0d:0303). Is it plugged in, in normal mode, and not attached to the VM?")

    print("HORI ocarina pad mapping. Touch ONLY the pad named, lightly, with one finger.\n")
    wait_clear(oc)
    pad_map, used = {}, set()
    for key, label in PADS:
        while True:
            print(f"\nTouch and hold: {label}")
            mask = wait_stable(oc, lambda m: m != 0)
            if mask is None:
                print("   nothing detected for 30 s - try again")
                continue
            new = [b for b in bits_of(mask) if b not in used]
            if len(bits_of(mask)) == 1 and new:
                bit = new[0]
                pad_map[key] = bit
                used.add(bit)
                print(f"   -> bit {bit}")
                wait_clear(oc)
                break
            print(f"   saw bits {bits_of(mask)} (need exactly one new bit) - release and try again")
            wait_clear(oc)

    print("\nNow press the AUTO-PLAY button (or any other button/switch) once, then release.")
    print("Press Enter here when you're done, or just Enter to skip.")
    baseline, _ = oc.state()
    seen = 0
    import select
    while True:
        mask, _ = oc.state()
        seen |= mask ^ baseline
        if select.select([sys.stdin], [], [], 0)[0]:
            sys.stdin.readline()
            break
        time.sleep(0.01)
    extra = [b for b in bits_of(seen) if b not in used]
    if extra:
        print(f"   other controls changed bits: {extra}")

    print("\nPLAY check: press and release the mouthpiece PLAY button.")
    t_end, pressed, released = time.time() + 20, False, False
    while time.time() < t_end and not released:
        _, play = oc.state()
        pressed |= play
        released = pressed and not play
        time.sleep(0.01)
    print("   PLAY works" if released else "   PLAY not seen - check later")

    print("\nFinal check: cover ALL 10 pads (no PLAY needed) and hold.")
    all_bits = set(pad_map.values())
    mask = wait_stable(oc, lambda m: set(bits_of(m)) >= all_bits, timeout=30)
    if mask is None:
        mask, _ = oc.state()
        missing = [k for k, b in pad_map.items() if not mask >> b & 1]
        print(f"   not all pads registered together; missing: {missing}")
    else:
        print("   all 10 pads register together")

    out = {
        "pads": pad_map,
        "other_control_bits": extra,
        "play": {"byte": PLAY_BYTE, "mask": PLAY_MASK, "active_low": True},
        "pad_bytes": [PAD_BYTE_LO, PAD_BYTE_HI],
    }
    path = os.path.join(os.path.dirname(os.path.abspath(__file__)), "pad_map.json")
    with open(path, "w") as f:
        json.dump(out, f, indent=2)
    print(f"\nSaved {path}\nDone - you can close this tab.")


if __name__ == "__main__":
    main()
