// Offline only. Replace the flash controller with a bounded page array.
#include <assert.h>
#include <stdio.h>
#include <string.h>
#include "music_tables.h"
#define PRESET_TEST
#define PERSISTENT_USB
#define USB_CAPTURE
#define SYNTH_TRIAL
typedef unsigned short u16;
typedef unsigned char u8;
#include "free_play.h"
enum { OUTPUT_MIDI=1, OUTPUT_AUDIO=2 };
static unsigned char usb_outputs;
static unsigned char pages[16][256];
static int writes, torn, fail_verify, fail_read;
static void capture_reset(void) {}
static int preset_init(void) { return 1; }
static int preset_read(unsigned slot,unsigned char *p) {
    assert(slot<16);
    if (fail_read) return 0;
    memcpy(p,pages[slot],256);
    return 1;
}
static int preset_program(unsigned slot,const unsigned char *p) {
    assert(slot<16);
    for (int i=0;i<256;i++) assert(pages[slot][i]==255);
    memcpy(pages[slot],p,torn ? 17 : 32);
    writes++;
    if (fail_verify) fail_read=1;
    return !torn;
}
#include "synth.h"

static void command(unsigned cmd,unsigned a,unsigned b) {
    unsigned char data[]={4,240,125,'O',4,'H',3,cmd,7,a,b,247};
    reply_pending=0;
    for (int i=0;i<12;i+=4) synth_event(data+i);
}
static void set(unsigned mask) {
    command(7,0,mask&1);
    command(7,1,mask>>1);
    assert(usb_outputs==mask && reply_pending);
}
static void save(void) { command(9,usb_outputs,16-next_page); }
static void save_octave_split(unsigned expected) {
    unsigned char msg[32];
    synth_state(msg);
    msg[7]=5;
    msg[24]=6;
    msg[25]=expected;
    msg[26]=247;
    for (int i=0;i<28;i+=4) synth_event(msg+i);
}

static void fresh(void) {
    memset(pages,255,sizeof(pages));
    writes=torn=fail_verify=fail_read=0;
    preset_startup();
    assert(!writes && !store_locked && usb_outputs==1 && next_page==0);
}
int main(void) {
    unsigned char reply[28];
    fresh();
    synth_state(reply);
    assert(reply[25]==41 && reply[26]==16);
    command(0,0,1);
    int left=1<<6, right=1<<0;
    assert(lookup_zelda(left)==50 && lookup_zelda(right)==62);
    assert(lookup_zelda(left|right)==-1);
    int lowest=lookup_zelda(left|(1<<7));
    assert(lowest==49 && synth_pitch(lowest)==pitches[4]);
    command(6,0,0);
    assert(storage_state()==2 && !writes && lookup_zelda(left)==62);
    synth_state(reply);
    assert(reply[25]==42 && reply[26]==48);
    save_octave_split(1);
    assert(!writes && storage_state()==2);
    set(3); save();
    preset_startup();
    assert(octave_split && usb_outputs==3);
    command(6,0,0);
    save_octave_split(0);
    assert(writes==2 && storage_state()==1);
    preset_startup();
    assert(!octave_split && lookup_zelda(left)==62);
    command(6,0,1);
    save_octave_split(1);
    preset_startup();
    assert(octave_split && lookup_zelda(left)==50 && lookup_zelda(right)==62);
    command(10,0,THUMBS_DISABLED);
    assert(storage_state()==2 && saved_thumb_mode==PITCH_SHIFT);
    save_octave_split(1);
    assert(storage_state()==2);
    save_octave_split(1 | (THUMBS_DISABLED<<1));
    preset_startup();
    assert(thumb_mode==THUMBS_DISABLED && storage_state()==1);
    command(10,0,OCTAVE_SHIFT);
    set(0); save();
    preset_startup();
    assert(thumb_mode==THUMBS_DISABLED && usb_outputs==0);

    command(10,0,PATCH_SELECTOR);
    command(2,0,0);
    select_factory_patch(THUMB_UP,0);
    save_octave_split(1 | (PATCH_SELECTOR<<1));
    preset_startup();
    assert(thumb_mode==PATCH_SELECTOR && same_sound(tone,factory_patches[1]));

    command(0,0,1);
    fresh();
    synth_state(reply);
    assert(reply[25]==41 && reply[26]==112);
    save();
    command(7,2,1);
    assert(!reply_pending);
    command(7,0,2);
    assert(!reply_pending && !writes && usb_outputs==1);
    for (unsigned mask=0;mask<4;mask++) {
        set(mask);
        synth_state(reply);
        assert(reply[25]==65+8*mask);
        command(9,mask^1,16-next_page);
        command(9,mask,15-next_page);
        assert(writes==(int)mask);
        save(); save();
        assert(writes==(int)mask+1 && !save_failed);
        preset_startup();
        assert(usb_outputs==mask);
        synth_state(reply);
        assert(reply[25]==33+8*mask && reply[26]==111-mask);
    }
    fresh();
    const unsigned char legacy[]={79,72,115,50,1,0,0,0,85,28,65,1,9,0,9,12,4,0,24,50,77,163,122,60,0,0,0,0,68,79,78,69};
    memcpy(pages[0],legacy,32);
    preset_startup();
    assert(usb_outputs==1 && tone[0]==85 && octave_split && next_page==1);
    command(1,0,20);
    set(3); save();
    assert(tone[0]==20 && saved_tone[0]==85 && storage_state()==2);
    preset_startup();
    assert(usb_outputs==3 && tone[0]==85);
    set(0);
    command(1,0,45);
    save_sound();
    assert(usb_outputs==0);
    preset_startup();
    assert(usb_outputs==3 && tone[0]==45 && !memcmp(pages[0],legacy,32));
    command(2,0,0);
    assert(usb_outputs==3);
    set(2); torn=1; save();
    assert(save_failed && storage_state()==5);
    save();
    assert(writes==3);
    preset_startup();
    assert(store_locked && usb_outputs==3 && tone[0]==45);
    fresh();
    set(0); save(); pages[0][5]^=1;
    preset_startup();
    assert(usb_outputs==1 && store_locked);
    fresh();
    pages[15][255]=0;
    preset_startup();
    set(1); save();
    assert(store_locked && writes==0);
    fresh();
    set(0); fail_verify=1; save();
    assert(save_failed && writes==1);
    fail_verify=fail_read=0;
    preset_startup();
    assert(usb_outputs==0 && !store_locked);
    for (int i=1;i<16;i++) { set(i%4); save(); }
    assert(next_page==16 && writes==16);
    set(0); save();
    assert(writes==16);
    preset_startup();
    assert(usb_outputs==3 && next_page==16);
    puts("Persistent USB settings, saved sound isolation and failure recovery passed");
}
