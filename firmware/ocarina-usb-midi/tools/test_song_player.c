// Compile with -I sdk-midi -I sdk-midi/build-ram after building the RAM image.
#include <assert.h>
#include <stdio.h>
#include "player.h"

int main(void) {
    unsigned all=0;
    for (int i=0;i<12;i++) {
        Player p={0};
        unsigned t=0xffff0000u, mask=song_masks[i];
        assert(mask && !(mask&(mask-1)) && !(mask&all));
        all|=mask;
        song_touch(&p,mask,0,t);
        assert(song_note(&p,t)==-1);
        song_touch(&p,mask,0,t);
        int j=0;
        while (songs[i][j].ticks) {
            struct Event e=songs[i][j++];
            assert(song_note(&p,t)==e.note);
            song_touch(&p,mask,0,t);
            t+=(16000*e.ticks+1)/3;
            assert(song_note(&p,t-961)==e.note);
            assert(song_note(&p,t-960)==-1);
        }
        assert(song_note(&p,t)==-1);
        song_touch(&p,mask,0,t);
        assert(!p.next);
        song_touch(&p,0,0,t);
        song_touch(&p,mask,0,t);
        song_touch(&p,mask,0,t);
        assert(song_note(&p,t)==songs[i][0].note);
        song_touch(&p,0,0,t);
        song_touch(&p,32,0,t);
        song_touch(&p,32,0,t);
        assert(song_note(&p,t)==71);
        song_touch(&p,32,1,t);
        assert(song_note(&p,t)==-1);
        song_touch(&p,0,0,t);
        song_touch(&p,3,0,t);
        song_touch(&p,1,0,t);
        song_touch(&p,1,0,t);
        assert(!p.next);
    }
    assert(all==4095);
    puts("12 song sequences passed");
}
