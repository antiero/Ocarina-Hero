#pragma once

/* User's startup.mid, rounded to 1 ms DAC block boundaries. */
static const struct {
    signed char note;
    unsigned short end_ms;
} startup_chime[] = {
    {-1, 17}, {62, 93}, {-1, 100}, {66, 200}, {69, 300}, {72, 400}, {74, 693},
};

enum { STARTUP_CHIME_END = sizeof(startup_chime) / sizeof(startup_chime[0]) };
static unsigned startup_event, startup_age;
static u32 startup_phase;

static void startup_chime_cancel(void) {
    startup_event = STARTUP_CHIME_END;
}

static void startup_chime_fill(u32 write, unsigned ms) {
    if (startup_event == STARTUP_CHIME_END) return;
    if (ms == startup_chime[startup_event].end_ms) {
        ++startup_event;
        startup_age = 0;
        startup_phase = 0;
        if (startup_event == STARTUP_CHIME_END) return;
    }
    int note = startup_chime[startup_event].note;
    if (note < 0) return;

    /* Smooth each note over eight blocks at both ends. */
    /* Keep the release test and gain calculation separate on UC03 r1. */
    volatile unsigned left = startup_chime[startup_event].end_ms - ms;
    int gain = 256;
    int slope = 0;
    if (startup_age < 8) {
        gain = startup_age * 32;
        slope = 1;
    } else if (left <= 8) {
        gain = left * 32;
        slope = -1;
    }
    ++startup_age;
    u32 step = steps[note - 57];
    for (u32 i = 0; i < 32; ++i) {
        unsigned index = startup_phase >> 24;
        int sample = sine[index] + (sine[(index * 2) & 255] >> 2);
        int v = (sample * gain) >> 8;
        ring[(write + i) & 255] = ((u32)v & 65535u) | ((u32)v << 16);
        startup_phase += step;
        gain += slope;
    }
}
