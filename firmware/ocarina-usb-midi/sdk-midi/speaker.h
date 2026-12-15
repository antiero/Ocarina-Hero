#ifdef SYNTH_TRIAL
#include "synth.h"
#endif
#define REG(a) (*(volatile u32 *)(a))
static volatile u32 ring[256] __attribute__((aligned(16)));
#ifdef USB_CAPTURE
#include "startup_chime.h"
#endif
static void settle(u32 ms){
    while(ms--){wdt_clear();delay(10000);}
}
static void dac_setup(void){
    // UC03 0.77 filter RAM, trim and clock setup (0x7826, 0x7476).
    REG(0xfe0d04)|=0x400000;
    for(int i=0;i<96;i++) ((volatile u32*)0x2f0340)[i]=filter[i];
    REG(0xfe0d04)&=~0x400000;
    REG(0xfe0a48)=((REG(0x03fffff4)>>11)&0xe0000)|21020672u;
    delay(100);
    REG(0xfd0310)|=8192;delay(100);
    REG(0xfd0310)|=16384;
    REG(0xfe0900)|=3;
    REG(0xfd0314)=(REG(0xfd0314)&~3u)|1;
    JL_AUDIO->DAC_COP=127;
    REG(0xfe0858)&=~1u;
    REG(0xfe0858)|=2;
    JL_AUDIO->DAC_ADR=(u32)ring;
    JL_AUDIO->DAC_HRP=0; JL_AUDIO->DAC_SWP=0;
    JL_AUDIO->DAC_LEN=256; JL_AUDIO->DAC_PNS=85;
    JL_AUDIO->DAC_VL0=0;
    JL_AUDIO->DAC_CON=0x9003e446; // 32k stereo, pending cleared, interrupts off
    delay(100); JL_AUDIO->DAC_CON|=16;
    delay(100); JL_AUDIO->DAC_CON|=256;
    JL_AUDIO->DAC_CON1=3858;
    settle(2);
    u32 trim=REG(0x03ffffe0);
    JL_AUDIO->DAC_TM0=trim==0xffffffffu?0xfc00fc00u:trim;
    // Board analogue startup, muted while bias settles (0x7d6c).
    volatile u32 *a=(volatile u32*)0xfe0a00;
    a[1]&=0xfe31ffff; a[0]&=~2060u; a[0]|=5639;
    a[1]&=0xffcfffff; a[0]&=2678063103u; a[0]|=0x800000;
    a[2]&=0xff9fff9f; a[0]&=0xffe3ffff; a[0]|=0x60000;
    a[2]|=0x800080; a[0]&=0xfffe1fff; a[1]&=0xffff88ff;
    a[2]&=0xf1fff1ff; a[2]=a[2];
    a[0]&=3825205199u; a[0]|=268435728; a[0]|=0x2000000;
    delay(300); a[0]|=0x1000000; settle(200);
    a[2]&=4277665527u; a[2]|=0x80008; a[0]|=0x80;
    delay(300); a[0]|=0x40; a[2]|=0x400040;
    delay(300); a[2]|=0x280028; settle(80);
    a[0]&=~128u; a[0]&=~0x2000000u; a[2]&=~0x400040u;
    a[0]&=~256u; a[1]&=4294901640u; a[2]&=0xfff8fff8;
    delay(100); a[1]|=0x7000; a[1]|=0x700;
}

/* The DAC consumes stereo frames at 32 kHz. Keep USB polling between blocks. */
static u32 frames, phase, increment, empty_count;
static int amplitude, sounding = -1;

static void speaker_note(int note) {
    if (sounding == note) return;
#ifdef USB_CAPTURE
    if (note >= 0) startup_chime_cancel();
#endif
    sounding = note;
    if (note >= 57 && note <= 81) increment = steps[note - 57];
}

static void speaker_fill(void) {
    u32 space = JL_AUDIO->DAC_SWN;
    u32 w = JL_AUDIO->DAC_SWP;
    if (space < 32 || space > 256 || w >= 256) return;
    if (space == 256 && frames) empty_count++;
#ifdef SYNTH_TRIAL
    increment = synth_pitch(sounding);
    int ramp = amplitude << 5;
    int target = envelope(sounding, amplitude);
    int delta = target - amplitude;
    amplitude = target;
#endif
    for (u32 i=0; i<32; i++) {
#ifdef SYNTH_TRIAL
        phase += increment;
        ramp += delta;
        int v = synth_sample(phase >> 24, ramp >> 5);
#else
        if (sounding < 0) {
            if (amplitude) amplitude--;
        } else if (amplitude < 512) amplitude++;
        phase += increment;
        int sample = sine[phase >> 24] + (sine[(phase >> 23) & 255] >> 4);
        int v = (sample * amplitude) >> 9;
#endif
#ifdef USB_CAPTURE
#ifndef PERSISTENT_USB
        /* Diagnostic signal goes only to USB and expires automatically. */
        if (capture_remaining) {
            capture_push(sine[(capture_test++ & 63) << 2]);
            --capture_remaining;
        } else
#endif
        capture_push(v);
#endif
#ifdef LIVE_AUDIO
        if (live_until) v=0;
#endif
        ring[(w+i)&255] = ((u32)v & 65535u) | ((u32)v << 16);
    }
#ifdef USB_CAPTURE
    /* The cue shares the analogue volume path and bypasses USB capture. */
    startup_chime_fill(w, frames >> 5);
#endif
    JL_AUDIO->DAC_SWN = 32;
    frames += 32;
}

/* One block is one millisecond. Catch up after a slow byte without
 * waiting on the hardware or starving USB if the DAC stalls. */
static void speaker_service(void) {
#ifdef LIVE_AUDIO
    if (live_mode&1) capture_service();
#elif defined(PERSISTENT_USB)
    capture_service();
#endif
    for (int i=0; i<4 && JL_AUDIO->DAC_SWN>=32; ++i) {
        speaker_fill();
#ifdef LIVE_AUDIO
        if (live_mode&1) capture_service();
#elif defined(PERSISTENT_USB)
        capture_service();
#endif
    }
#ifdef USB_CAPTURE
    /* Also called between touch controller bytes while SCL is low.
     * A whole touch transaction can exceed one USB frame. */
    capture_service();
#endif
}
