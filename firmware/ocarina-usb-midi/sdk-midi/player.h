#pragma once
#include "music_tables.h"

enum Mode { ZELDA, CHROMATIC, SONG };
typedef struct {
    const struct Event *next;
    unsigned end, gate;
    unsigned short play_down, candidate;
    int note;
} Player;

static void stop_song(Player *p) {
    p->next = 0;
    p->note = -1;
}

/* Only a fresh PLAY press can start or stop playback. */
static void song_touch(Player *p, unsigned mask, int play, unsigned now) {
    int pressed = play && !p->play_down;
    unsigned previous = p->candidate;
    p->play_down = play;
    p->candidate = mask;
    if (!pressed) return;
    if (p->next) {
        stop_song(p);
        return;
    }
    // Require the same single pad on two consecutive polls.
    if (!mask || mask != previous || (mask & (mask - 1))) return;
    for (unsigned i = 0; i < 12; i++) {
        if (song_masks[i] != mask) continue;
        p->next = songs[i];
        p->end = now;
        return;
    }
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
