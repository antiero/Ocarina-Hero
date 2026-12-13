#pragma once
/* Trial v3. F0 7D O H 03, command, payload, F7.
 * 0 query, 1 set, 2 reset, 3 reply, 4 replace all, 5 save matching sound. */
enum { LEVEL,H2,H3,ATTACK,RELEASE,WAVE,DECAY,SUSTAIN,RATE,DEPTH,TRANSPOSE,FINE,PARAMS };
#define INITIAL {100,8,0,4,4,0,6,100,4,0,12,50}
static const unsigned char defaults[PARAMS]=INITIAL;
static unsigned char tone[PARAMS]=INITIAL;
static const unsigned char limits[PARAMS]={100,100,100,10,10,4,10,100,9,50,24,100};
#include "preset_store.h"
static int reply_pending;

static void synth_event(const unsigned char *e) {
    static unsigned char pending[PARAMS];
    static unsigned count, command;
    if (e[0]==4 && e[1]==240 && e[2]==125 && e[3]=='O') {
        count=1;
        return;
    }
    unsigned state=count;
    count=0;
    if (state==1 && e[0]==4 && e[1]=='H' && e[2]==3) {
        command=e[3];
        count=2;
        return;
    }
    if (state<2) return;
    if (command==4 || command==5) {
        if (state<6 && e[0]==4) {
            for (unsigned i=0;i<3;i++) {
                unsigned k=3*(state-2)+i;
                if (e[i+1]>limits[k]) return;
                pending[k]=e[i+1];
            }
            count=state+1;
            return;
        }
        if (state!=6 || e[0]!=5 || e[1]!=247) return;
        if (command==5) {
            if (same_sound(tone,pending)) save_sound();
        } else for (unsigned i=0;i<PARAMS;i++) tone[i]=pending[i];
    } else {
        if (e[0]!=7 || e[3]!=247 || command>2) return;
        if (command==1) {
            unsigned key=e[1];
            if (key>=PARAMS || e[2]>limits[key]) return;
            tone[key]=e[2];
        } else {
            if (e[1] || e[2]) return;
            if (command==2) for (unsigned i=0;i<PARAMS;i++) tone[i]=defaults[i];
        }
    }
    reply_pending=1;
}

static void synth_state(unsigned char *out) {
    unsigned char data[28]={4,240,125,'O',4,'H',3,3,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,7,0,0,247};
    data[25]=storage_state();
    data[26]=store_locked || save_failed ? 0 : 16-next_page;
    for (unsigned i=0;i<28;i++) out[i]=data[i];
    for (unsigned i=0;i<4;i++)
        for (unsigned j=0;j<3;j++) out[9+i*4+j]=tone[i*3+j];
}

#include "synth_voice.h"
