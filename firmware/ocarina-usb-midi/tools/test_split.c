#include <assert.h>
#include <math.h>
#include <stdio.h>
#include <string.h>
#define OCTAVE_TRIAL
#define RAM_PROBE
typedef unsigned short u16;
typedef unsigned char u8;
#include "free_play.h"
#include "music_tables.h"
#define PRESET_TEST
static int preset_init(void) {return 0;}
static int preset_read(unsigned n,unsigned char *p) {assert(0); return 0;}
static int preset_program(unsigned n,const unsigned char *p) {assert(0); return 0;}
#include "synth.h"

static void mode(unsigned char value) {
    unsigned char message[]={4,240,125,'O',4,'H',3,6,7,0,value,247};
    reply_pending=0;
    for(int i=0;i<12;i+=4) synth_event(message+i);
}

int main(void) {
    int left[]={6,11,10,8,9}, right[]={0,3,2,5,1}, notes[]={62,65,69,71,74};
    assert(!octave_split);
    for(int split=0;split<=1;split++) {
        mode(split);
        assert(reply_pending && octave_split==split);
        unsigned char state[28];
        synth_state(state);
        assert(state[25]==8+split && !state[26]);
        mode(2);
        assert(!reply_pending && octave_split==split);
        for(int i=0;i<5;i++) {
            int l=1<<left[i],r=1<<right[i];
            assert(lookup_zelda(l|r)==(split?-1:notes[i]));
            for(int t=0;t<4;t++) {
                int mask=(t&1)*128+(t>>1)*16, bend=(t>>1)-(t&1);
                assert(lookup_zelda(mask)==-1);
                assert(lookup_zelda(mask|l)==notes[i]+bend-12*split);
                assert(lookup_zelda(mask|r)==notes[i]+bend);
            }
        }
    }
    for(int key=49;key<=81;key++) for(int shift=0;shift<=24;shift++) {
        tone[TRANSPOSE]=shift;
        double hz=synth_pitch(key)*32000.0/4294967296.0;
        assert(fabs(hz-440*exp2((key+shift-81)/12.0))<0.00002);
    }
    unsigned char save[28];
    synth_state(save);
    save[7]=5;save[24]=5;save[25]=247;
    reply_pending=0;
    for(int j=0;j<28;j+=4) synth_event(save+j);
    assert(!reply_pending);
    puts("Both hands, modes, thumbs, overlaps, 825 key/transpose pairs and save rejection passed");
}
