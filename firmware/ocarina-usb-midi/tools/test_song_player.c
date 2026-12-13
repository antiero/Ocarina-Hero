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
        assert(!p.next);
        song_touch(&p,mask,1,t);
        int j=0;
        while (songs[i][j].ticks) {
            struct Event e=songs[i][j++];
            assert(song_note(&p,t)==e.note);
            // Change pads while holding PLAY, then tap with PLAY released.
            unsigned other=song_masks[(i+1)%12];
            if (j==1) song_touch(&p,other,1,t);
            song_touch(&p,0,0,t);
            song_touch(&p,other,0,t);
            song_touch(&p,other,0,t);
            assert(p.next==songs[i]+j);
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
        assert(!p.next);
        song_touch(&p,mask,1,t);
        assert(song_note(&p,t)==songs[i][0].note);
        song_touch(&p,mask,0,t);
        song_touch(&p,mask,1,t);
        assert(song_note(&p,t)==-1);
        song_touch(&p,mask,1,t);
        assert(!p.next);
        for (unsigned invalid=0; invalid<=3; invalid+=3) {
            song_touch(&p,invalid,0,t);
            song_touch(&p,invalid,1,t);
            song_touch(&p,mask,1,t);
            song_touch(&p,mask,1,t);
            assert(!p.next);
        }
    }
    assert(all==4095);
    puts("12 song sequences passed");
}
