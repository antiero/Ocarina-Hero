#pragma once
/* One control tick per 32 audio frames. The audio loop interpolates gain
 * across each block, including transitions between envelope stages. */
static unsigned lfo, elapsed;
static int pitch=69, start_level, attacking, last_key=-1;
static const short *oscillator;

static unsigned synth_pitch(int key) {
#ifdef OCTAVE_SPLIT
    if (key>=49 && key<=81) pitch=key;
#else
    if (key>=57 && key<=81) pitch=key;
#endif
    int note=pitch+tone[TRANSPOSE]-57;
#ifdef OCTAVE_SPLIT
    // D3 with a lowered thumb and -12 st reaches C#2, below the original table.
    unsigned base=note<0 ? pitches[note+12]>>1 : pitches[note];
#else
    unsigned base=pitches[note];
#endif
    lfo+=4294967u*(tone[RATE]+1);
    int vibrato=(sine[lfo>>24]*tone[DEPTH]*11+16384)>>15;
    int offset=tone[FINE]+50+vibrato;
    /* Select a band that stays below Nyquist even at maximum bend. */
    unsigned band=note<=25 ? 0 : note<=37 ? 3 : 6;
    oscillator=tone[WAVE]<2 ? sine : waves[band+tone[WAVE]-2];
    return base+(((int)(base>>10)*cents[offset])>>5);
}

static int envelope(int key, int level) {
    if (key!=last_key) {
        last_key=key;
        start_level=level;
        elapsed=0;
        attacking=key>=0;
    }
    unsigned shift=key<0 ? tone[RELEASE] : attacking ? tone[ATTACK] : tone[DECAY];
    int target=key<0 ? 0 : attacking ? 4096 : (tone[SUSTAIN]*41943+512)>>10;
    if (elapsed < (1u<<shift)) ++elapsed;
    if (elapsed >= (1u<<shift)) {
        if (attacking) {
            attacking=0;
            start_level=4096;
            elapsed=0;
        }
        return target;
    }
    return start_level+(((target-start_level)*(int)elapsed)>>shift);
}

static int synth_sample(unsigned index, int level) {
    int sample=oscillator[index];
    if (!tone[WAVE]) {
        int mix=tone[H2]+tone[H3];
        int fundamental=mix<=8 ? 128 : 128-((mix-8)>>1);
        sample=(sample*fundamental + sine[(index*2)&255]*tone[H2]
                + sine[(index*3)&255]*tone[H3])>>7;
    }
    int v=(sample*level)>>12;
    return tone[LEVEL]==100 ? v : (v*tone[LEVEL]*328)>>15;
}
