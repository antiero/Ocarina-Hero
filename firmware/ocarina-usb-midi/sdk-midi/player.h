#pragma once
#include "music_tables.h"

enum Mode { ZELDA, CHROMATIC, SONG };
typedef struct {
    const struct Event *next;
    unsigned end, gate;
    unsigned short held, candidate;
    int note;
} Player;

static void stop_song(Player *p) {
    p->next = 0;
    p->note = -1;
}

/* One clean press starts a phrase. A chord never fires on the way up. */
static void song_touch(Player *p, unsigned mask, int stop, unsigned now) {
    if (stop) {
        stop_song(p);
        p->held = 1;
    } else if (!mask) {
        p->held = 0;
    } else if (mask & (mask - 1)) {
        p->held = 1;
    } else if (!p->held && mask == p->candidate) {
        for (unsigned i = 0; i < 12; i++) {
            if (song_masks[i] != mask) continue;
            p->next = songs[i];
            p->end = now;
            p->held = 1;
            break;
        }
    }
    p->candidate = mask;
}

/* 90 bpm, sixteenth-note ticks. Accumulate deadlines across notes and rests. */
static int song_note(Player *p, unsigned now) {
    if (!p->next) return -1;
    if ((int)(now - p->end) >= 0) {
        const struct Event e = *p->next++;
        if (!e.ticks) {
            stop_song(p);
            return -1;
        }
        p->end += (e.ticks * 16000u + 1) / 3;
        p->gate = p->end - 960; // articulate repeated notes
        p->note = e.note;
    }
    return (int)(now - p->gate) < 0 ? p->note : -1;
}
