// cc -Isdk-midi -Isdk-midi/build-ram/synth tools/test_synth.c -o /tmp/test_synth
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "music_tables.h"
#define PRESET_TEST
static unsigned char flash_pages[16][256];
static int writes;
static int preset_init(void) {return 1;}
static int preset_read(unsigned slot,unsigned char *p) {
    assert(slot<16);
    memcpy(p,flash_pages[slot],256);
    return 1;
}
static int preset_program(unsigned slot,const unsigned char *p) {
    assert(slot && slot<16);
    for(int i=0;i<256;i++) assert(flash_pages[slot][i]==255);
    memcpy(flash_pages[slot],p,32);
    writes++;
    return 1;
}
#include "synth.h"

static void request(unsigned char command,unsigned char key,unsigned char value) {
    unsigned char data[]={4,240,125,'O',4,'H',3,command,7,key,value,247};
    reply_pending=0;
    for (int i=0;i<12;i+=4) synth_event(data+i);
}

static void test_storage(void) {
    memset(flash_pages,255,sizeof(flash_pages));
    preset_startup();
    assert(storage_state()==0 && !writes);
    const unsigned char initial[]={79,72,115,50,1,0,0,0,85,28,65,1,9,0,9,12,4,0,24,50,77,163,122,60,0,0,0,0,68,79,78,69};
    memcpy(flash_pages[0],initial,32);
    unsigned char bell[]={85,28,65,1,9,0,9,12,4,0,24,50};
    preset_startup();
    assert(storage_state()==1 && next_page==1 && same_sound(bell,tone) && writes==0);
    unsigned char out[28];
    synth_state(out);
    out[7]=5;out[24]=5;out[25]=247;
    request(1,0,67);
    for(int i=0;i<28;i+=4) synth_event(out+i);
    assert(writes==0);
    out[9]=67;
    for(int i=0;i<28;i+=4) synth_event(out+i);
    assert(writes==1 && storage_state()==1);
    request(2,0,0);
    preset_startup();
    assert(tone[0]==67 && next_page==2);
    flash_pages[1][20]^=1;
    preset_startup();
    assert(same_sound(bell,tone) && storage_state()==0);
    save_sound();
    assert(writes==1);
    flash_pages[1][20]^=1;
    preset_startup();
    while (next_page<16) {
        request(1,0,next_page);
        save_sound();
        assert(storage_state()==1 && next_page==(unsigned)writes+1);
        preset_startup();
        assert(tone[0]==next_page-1);
    }
    request(2,0,0);
    save_sound();
    assert(storage_state()==4 && writes==15 && !memcmp(flash_pages[0],initial,32));
    puts("Startup recall, stale save rejection, torn record fallback and full sector passed");
}

int main(void) {
    unsigned char out[28];
    request(0,0,0);
    assert(reply_pending);
    synth_state(out);
    assert(out[6]==3 && out[7]==3 && out[24]==7 && out[27]==247);
    for(int i=0;i<PARAMS;i++) assert(out[9+i+i/3]==defaults[i]);
    assert(synth_pitch(69)==steps[12]);
    int level=0;
    for(int i=0;i<16;i++) level=envelope(69,level);
    assert(level==4096);
    for(unsigned i=0;i<256;i++)
        assert(synth_sample(i,level)==sine[i]+(sine[(i*2)&255]>>4));
    for(int k=0;k<PARAMS;k++) {
        request(1,k,limits[k]+1);
        assert(!reply_pending && tone[k]==defaults[k]);
        request(1,k,limits[k]);
        assert(reply_pending && tone[k]==limits[k]);
    }
    request(1,PARAMS,1);
    assert(!reply_pending);
    request(1,0,0);
    assert(synth_sample(64,level)==0);
    request(2,0,0);
    assert(!memcmp(tone,defaults,PARAMS));

    // Apply only after F7. Reject an out-of-range preset as a whole.
    out[24]=5; out[25]=247;
    out[7]=4;
    out[9]=32;
    reply_pending=0;
    for(int j=0;j<24;j+=4) synth_event(out+j);
    assert(!reply_pending && tone[LEVEL]==100);
    synth_event(out+24);
    assert(reply_pending && tone[LEVEL]==32);
    out[9]=90;
    out[23]=101;
    reply_pending=0;
    for(int j=0;j<28;j+=4) synth_event(out+j);
    assert(!reply_pending && tone[LEVEL]==32);
    request(2,0,0);

    for(int wave=1;wave<=4;wave++) {
        request(1,WAVE,wave);
        for(int key=57;key<=81;key++) {
            for(int shift=0;shift<=24;shift++) {
                request(1,TRANSPOSE,shift);
                assert(synth_pitch(key)==pitches[key+shift-57]);
                assert(synth_sample(64,4096)!=0);
            }
        }
    }
    request(1,FINE,100);
    unsigned high=synth_pitch(69);
    assert(high>steps[24]);
    request(1,DEPTH,50);
    unsigned lo=high,hi=high;
    for(int i=0;i<200;i++) {
        unsigned v=synth_pitch(69);
        if(v>hi) hi=v;
        if(v<lo) lo=v;
    }
    assert(lo==steps[24] && hi>high);
    request(2,0,0);
    request(1,SUSTAIN,50);
    for(int i=0;i<64;i++) level=envelope(69,level);
    assert(level==2048);
    for(int i=0;i<16;i++) level=envelope(-1,level);
    assert(level==0);
    request(1,ATTACK,0);
    assert(envelope(69,0)==4096);
    test_storage();
    puts("SysEx, atomic recall, waveforms, tuning, vibrato and ADSR passed");
}
