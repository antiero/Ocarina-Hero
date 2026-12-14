#pragma once
#if defined(OCTAVE_TRIAL) || (defined(SYNTH_TRIAL) && defined(USB_CAPTURE))
#define OCTAVE_SPLIT
#ifdef USB_CAPTURE
#define DEFAULT_OCTAVE_SPLIT 1
#else
#define DEFAULT_OCTAVE_SPLIT 0
#endif
static unsigned char octave_split=DEFAULT_OCTAVE_SPLIT;
#endif
static int lookup_zelda(u16 mask) {
    static const struct { u16 pads; u8 midi; } ZNOTES[5] = {
        { (1u << 6)  | (1u << 0), 62 }, /* L: small_left / small_right -> D4 (62) */
        { (1u << 11) | (1u << 3), 65 }, /* R: left_pinky / right_pinky -> F4 (65) */
        { (1u << 10) | (1u << 2), 69 }, /* A: left_ring  / right_ring  -> A4 (69) */
        { (1u << 8)  | (1u << 5), 71 }, /* Y: left_index / right_index -> B4 (71) */
        { (1u << 9)  | (1u << 1), 74 }, /* X: left_mid   / right_mid   -> D5 (74) */
    };
    int hit = -1;
    for (int i = 0; i < 5; i++) {
        if (mask & ZNOTES[i].pads) {
            if (hit >= 0) return -1;
            hit = (int)ZNOTES[i].midi;
        }
    }
    if (hit < 0) return -1;
#ifdef OCTAVE_SPLIT
    // Exclude thumb modifiers. Keep the previous note on ambiguous overlaps.
    if (octave_split && (mask & 0xf40)) {
        if (mask & 0x2f) return -1;
        hit -= 12;
    }
#endif
    int down = (mask >> 7) & 1; /* left_thumb:  -1 semitone */
    int up   = (mask >> 4) & 1; /* right_thumb: +1 semitone */
    return hit + up - down;
}
