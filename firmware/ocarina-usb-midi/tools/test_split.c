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

static void command(unsigned char opcode, unsigned char value) {
    unsigned char message[]={4,240,125,'O',4,'H',3,opcode,7,0,value,247};
    reply_pending=0;
    for(int i=0;i<12;i+=4) synth_event(message+i);
}

int main(void) {
    int left[]={6,11,10,8,9}, right[]={0,3,2,5,1}, notes[]={62,65,69,71,74};
    assert(!octave_split);
    for(int split=0;split<=1;split++) {
        command(6,split);
        assert(reply_pending && octave_split==split);
        unsigned char state[28];
        synth_state(state);
        assert(state[25]==8+split && !state[26]);
        command(6,2);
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
    command(10,EXTRA_LR);
    assert(reply_pending && thumb_mode==EXTRA_LR);
    assert(free_note_pads()==(ZELDA_NOTE_MASK | THUMBS_ONLY_MASK));
    assert(lookup_zelda(THUMB_DOWN)==50 && lookup_zelda(THUMB_UP)==53);
    assert(lookup_zelda(THUMB_DOWN | (1<<6))==50);
    assert(lookup_zelda(THUMBS_ONLY_MASK)==-1);
    command(6,0);
    assert(lookup_zelda(THUMB_DOWN)==50);
    command(6,1);

    command(10,OCTAVE_SHIFT);
    u16 left_d=1<<6, right_d=1;
    assert(lookup_zelda(THUMB_DOWN | right_d)==62);
    shift_free_octave(THUMB_DOWN,0);
    shift_free_octave(THUMB_DOWN,THUMB_DOWN);
    assert(lookup_zelda(right_d)==50);
    for (int i=0;i<3;i++) shift_free_octave(THUMB_DOWN,0);
    assert(lookup_zelda(left_d)==26 && lookup_zelda(right_d)==38);
    shift_free_octave(THUMBS_ONLY_MASK,0);
    shift_free_octave(THUMB_UP,THUMBS_ONLY_MASK);
    assert(free_octave==-2);
    for (int i=0;i<6;i++) shift_free_octave(THUMB_UP,0);
    assert(lookup_zelda(left_d)==74 && lookup_zelda(1<<1)==98);

    command(10,THUMBS_DISABLED);
    assert(free_octave==0 && free_note_pads()==ZELDA_NOTE_MASK);
    for (int t=0;t<4;t++) {
        u16 thumbs=(t&1)*THUMB_DOWN+(t>>1)*THUMB_UP;
        assert(lookup_zelda(thumbs)==-1);
        assert(lookup_zelda(thumbs | left_d)==50);
        assert(lookup_zelda(thumbs | right_d)==62);
    }
    command(10,PATCH_SELECTOR+1);
    assert(!reply_pending && thumb_mode==THUMBS_DISABLED);
    unsigned char extended[32];
    assert(synth_state(extended)==32);
    assert(extended[24]==4 && extended[27]==THUMBS_DISABLED &&
           extended[28]==5 && extended[29]==247);
    command(0,3);
    assert(synth_state(extended)==32 && extended[27]==(8 | THUMBS_DISABLED));
    command(10,PATCH_SELECTOR);
    assert(synth_state(extended)==32 && extended[27]==(8 | PATCH_SELECTOR));
    command(2,0);
    enum { PATCH_COUNT=sizeof(factory_patches)/sizeof(factory_patches[0]) };
    for (unsigned i=1;i<=PATCH_COUNT;i++) {
        reply_pending=0;
        select_factory_patch(THUMB_UP,0);
        assert(reply_pending && same_sound(tone,factory_patches[i%PATCH_COUNT]));
        reply_pending=0;
        select_factory_patch(THUMB_UP,THUMB_UP);
        select_factory_patch(THUMBS_ONLY_MASK,0);
        select_factory_patch(THUMB_DOWN,THUMBS_ONLY_MASK);
        assert(!reply_pending && same_sound(tone,factory_patches[i%PATCH_COUNT]));
        assert(lookup_zelda(THUMB_UP | right_d)==62 && lookup_zelda(THUMB_DOWN)==-1);
    }
    select_factory_patch(THUMB_DOWN,0);
    assert(same_sound(tone,factory_patches[PATCH_COUNT-1]));
    tone[LEVEL]=1;
    select_factory_patch(THUMB_UP,0);
    assert(same_sound(tone,factory_patches[0]));

    command(0,0);
    for(int key=26;key<=98;key++) for(int shift=0;shift<=24;shift++) {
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
    puts("Free Play pad mappings, octave bounds, 1825 key/transpose pairs and RAM save rejection passed");
}
