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
#ifdef OCTAVE_SPLIT
static unsigned char report_thumb_mode, report_patch_support;

static void select_factory_patch(u16 mask, u16 previous) {
    unsigned thumbs=mask & THUMBS_ONLY_MASK;
    if (thumb_mode!=PATCH_SELECTOR || !thumbs ||
        (previous & thumbs) || thumbs==THUMBS_ONLY_MASK) return;

    enum { COUNT=sizeof(factory_patches)/sizeof(factory_patches[0]) };
    unsigned index=0;
    while (index<COUNT && !same_sound(tone,factory_patches[index])) index++;
    if (thumbs==THUMB_UP) index=index>=COUNT-1 ? 0 : index+1;
    else index=index==0 || index==COUNT ? COUNT-1 : index-1;
    for (unsigned i=0;i<PARAMS;i++) tone[i]=factory_patches[index][i];
    reply_pending=1;
}
#endif
#if defined(OCTAVE_SPLIT) && defined(USB_CAPTURE)
static unsigned char report_octave_split;
#endif
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
/* Only the USB trial accepts scan probes. Zero releases the note, and
 * the watchdog releases it after 10 touch scans if the Mac stops. */
static unsigned char probe_request, probe_scans, probe_note;
#endif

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
#if defined(OCTAVE_TRIAL) || (defined(USB_CAPTURE) && !defined(PERSISTENT_USB))
    if (command==5) return; // Never program flash from this trial.
#endif
#ifdef USB_CAPTURE
    if (command==7) {
        if (e[0]!=7 || e[1]>1 || e[2]>1 || e[3]!=247) return;
        unsigned bit=1u<<e[1];
        if (bit==OUTPUT_AUDIO && !!(usb_outputs & bit)!=e[2]) capture_reset();
        if (e[2]) usb_outputs |= bit;
        else usb_outputs &= ~bit;
        reply_pending=1;
        return;
    }
#ifdef PERSISTENT_USB
    if (command==9) {
        if (e[0]!=7 || e[1]>3 || e[2]>16 || e[3]!=247) return;
        if (e[1]==usb_outputs && e[2]==16-next_page) commit_settings(1);
        reply_pending=1;
        return;
    }
#else
    if (command==8) {
        if (e[0]==7 && e[1]==0 && e[3]==247 &&
            (!e[2] || (e[2]>=60 && e[2]<=71))) {
            probe_request=e[2];
            probe_scans=10;
        }
        return;
    }
#endif
#endif
#ifdef OCTAVE_SPLIT
    if (command==10) {
        if (e[0]!=7 || e[1]!=0 || e[2]>PATCH_SELECTOR || e[3]!=247) return;
        if (thumb_mode!=e[2]) free_octave=0;
        thumb_mode=e[2];
        report_thumb_mode=1;
        reply_pending=1;
        return;
    }
    if (command==6) {
        if (e[0]!=7 || e[1]!=0 || e[2]>1 || e[3]!=247) return;
        octave_split=e[2];
        reply_pending=1;
        return;
    }
#endif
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
        if (state!=6) return;
#ifdef PERSISTENT_USB
        if (command==5 && e[0]==6 && e[2]==247) {
            if (e[1]==(octave_split | (thumb_mode<<1)) && same_sound(tone,pending)) save_sound();
            reply_pending=1;
            return;
        }
#endif
        if (e[0]!=5 || e[1]!=247) return;
        if (command==5) {
            if (same_sound(tone,pending)
#ifdef PERSISTENT_USB
                && thumb_mode==saved_thumb_mode
#endif
            ) save_sound();
        } else for (unsigned i=0;i<PARAMS;i++) tone[i]=pending[i];
    } else {
        if (e[0]!=7 || e[3]!=247 || command>2) return;
        if (command==1) {
            unsigned key=e[1];
            if (key>=PARAMS || e[2]>limits[key]) return;
            tone[key]=e[2];
        } else {
#ifdef OCTAVE_SPLIT
            if (command==0 && e[1]==0 && e[2]<=3) report_patch_support=e[2]==3;
            if (command==0 && e[1]==0 && (e[2]==2 || e[2]==3)) {
                report_thumb_mode=1;
#ifdef USB_CAPTURE
                report_octave_split=1;
#endif
            } else
#endif
#if defined(OCTAVE_SPLIT) && defined(USB_CAPTURE)
            if (command==0 && e[1]==0 && e[2]<=1) {
                report_octave_split=e[2];
                report_thumb_mode=0;
            } else
#elif defined(OCTAVE_SPLIT)
            if (command==0 && e[1]==0 && e[2]==0) report_thumb_mode=0;
            else
#endif
            if (e[1] || e[2]) return;
            if (command==2) for (unsigned i=0;i<PARAMS;i++) tone[i]=defaults[i];
        }
    }
    reply_pending=1;
}

static unsigned synth_state(unsigned char *out) {
    unsigned char data[28]={4,240,125,'O',4,'H',3,3,4,0,0,0,4,0,0,0,4,0,0,0,4,0,0,0,7,0,0,247};
#ifdef PERSISTENT_USB
    data[25]=32+(usb_outputs<<3)+storage_state()+(usb_outputs!=saved_outputs ? 32 : 0);
    data[26]=store_locked || save_failed ? 0 : 16-next_page;
#elif defined(OCTAVE_TRIAL) || defined(USB_CAPTURE)
#ifdef USB_CAPTURE
    data[25]=10; // Volatile USB settings, no preset storage
    data[26]=usb_outputs;
#else
    data[25]=8+octave_split; // Trial-only status, no device storage.
#endif
#else
    data[25]=storage_state();
    data[26]=store_locked || save_failed ? 0 : 16-next_page;
#endif
#if defined(OCTAVE_SPLIT) && defined(USB_CAPTURE)
    // Low five bits retain the slot count or RAM output mask.
    if (report_octave_split) data[26] |= 32 | (octave_split << 6);
#endif
    for (unsigned i=0;i<28;i++) out[i]=data[i];
    for (unsigned i=0;i<4;i++)
        for (unsigned j=0;j<3;j++) out[9+i*4+j]=tone[i*3+j];
#ifdef OCTAVE_SPLIT
    if (report_thumb_mode) {
        out[24]=4;
        out[27]=thumb_mode | (report_patch_support ? 8 : 0);
        out[28]=5;
        out[29]=247;
        out[30]=out[31]=0;
        return 32;
    }
#endif
    return 28;
}

#include "synth_voice.h"
