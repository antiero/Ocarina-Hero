#pragma once
#define ZELDA_LEFT_PADS 0xf40u
#define ZELDA_RIGHT_PADS 0x02fu
#define ZELDA_NOTE_MASK (ZELDA_LEFT_PADS | ZELDA_RIGHT_PADS)
#define THUMB_DOWN (1u << 7)
#define THUMB_UP (1u << 4)
#define THUMBS_ONLY_MASK (THUMB_DOWN | THUMB_UP)
#if defined(OCTAVE_TRIAL) || (defined(SYNTH_TRIAL) && defined(USB_CAPTURE))
#define OCTAVE_SPLIT
#ifdef USB_CAPTURE
#define DEFAULT_OCTAVE_SPLIT 1
#else
#define DEFAULT_OCTAVE_SPLIT 0
#endif
static unsigned char octave_split=DEFAULT_OCTAVE_SPLIT;
enum { PITCH_SHIFT, EXTRA_LR, OCTAVE_SHIFT, THUMBS_DISABLED, PATCH_SELECTOR };
static unsigned char thumb_mode=PITCH_SHIFT;
static int free_octave;

static void shift_free_octave(u16 mask, u16 previous) {
    unsigned thumbs=mask & THUMBS_ONLY_MASK;
    if (thumb_mode!=OCTAVE_SHIFT || (previous & thumbs) || thumbs==THUMBS_ONLY_MASK) return;
    if (thumbs==THUMB_DOWN && free_octave>-2) --free_octave;
    if (thumbs==THUMB_UP && free_octave<2) ++free_octave;
}
#endif

static u16 free_note_pads(void) {
#ifdef OCTAVE_SPLIT
    if (thumb_mode==EXTRA_LR) return ZELDA_NOTE_MASK | THUMBS_ONLY_MASK;
#endif
    return ZELDA_NOTE_MASK;
}

static int lookup_zelda(u16 mask) {
    static const struct { u16 pads; u8 midi; } ZNOTES[5] = {
        { (1u << 6)  | (1u << 0), 62 }, /* L: small_left / small_right -> D4 (62) */
        { (1u << 11) | (1u << 3), 65 }, /* R: left_pinky / right_pinky -> F4 (65) */
        { (1u << 10) | (1u << 2), 69 }, /* A: left_ring  / right_ring  -> A4 (69) */
        { (1u << 8)  | (1u << 5), 71 }, /* Y: left_index / right_index -> B4 (71) */
        { (1u << 9)  | (1u << 1), 74 }, /* X: left_mid   / right_mid   -> D5 (74) */
    };
    int hit = -1;
    u16 extra = 0;
#ifdef OCTAVE_SPLIT
    if (thumb_mode==EXTRA_LR) extra=mask & THUMBS_ONLY_MASK;
#endif
    for (int i = 0; i < 5; i++) {
        u16 pads=mask & ZNOTES[i].pads;
        int bass=(i==0 && (extra & THUMB_DOWN)) || (i==1 && (extra & THUMB_UP));
        if (!pads && !bass) continue;
        if (hit>=0) return -1;
        int low=0;
#ifdef OCTAVE_SPLIT
        low=octave_split && (pads & ZELDA_LEFT_PADS);
        if ((low && (pads & ZELDA_RIGHT_PADS)) || (bass && pads && !low)) return -1;
#endif
        hit=ZNOTES[i].midi - 12*(bass || low);
    }
    if (hit < 0) return -1;
#ifdef OCTAVE_SPLIT
    if (thumb_mode==OCTAVE_SHIFT) return hit + 12*free_octave;
    if (thumb_mode!=PITCH_SHIFT) return hit;
#endif
    return hit + !!(mask & THUMB_UP) - !!(mask & THUMB_DOWN);
}
