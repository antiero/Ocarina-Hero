#pragma once
#include "player.h"
#include "speaker.h"

typedef struct {
    enum Mode mode;
    int tap, telemetry, last_state, timing;
    int manual, pending, stable, shortcut;
    u16 previous_touch;
    Player player;
} Performance;

static enum Mode switch_mode(const ModeSwitch *sw) {
    return sw->free_position ? ZELDA : SONG;
}

static void select_mode(Performance *p, enum Mode mode) {
    if (p->mode == mode) return;
    p->mode = mode;
    p->manual = p->pending = -1;
    stop_song(&p->player);
    p->player.play_down = 1;
}

static void configure(Performance *p) {
    u8 rx[64];
    u32 n = usb_g_bulk_read(0, 1, rx, sizeof(rx), 0);
    for (u32 i=0; i+3<n; i+=4) {
#ifdef SYNTH_TRIAL
        if (rx[i]>=4 && rx[i]<=7) {
            synth_event(rx+i);
            continue;
        }
        if (rx[i]!=11 && rx[i]!=12) continue;
#endif
        int kind=rx[i+1]&0xf0, key=rx[i+2]&127, high=rx[i+3]>=64;
        if (kind == 0xb0) {
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
#ifdef LIVE_AUDIO
            if (rx[i+1]==191 && key==113 && rx[i+3]<4) {
                live_mode=rx[i+3];
                live_counters_reset();
                capture_faults=capture_drops=0;
                empty_count=0;
            }
            if (rx[i+1]==191 && key==112 && rx[i+3]<=1)
                live_until=(capture_alt && rx[i+3]) ? frames+32000*180 : 0;
#endif
            /* Channel 16, CC109: 1 USB test tone, 0 normal. */
            if (rx[i+1]==191 && key==109 && rx[i+3]<=1 && capture_alt && (usb_outputs & OUTPUT_AUDIO)) {
                capture_reset();
                if (rx[i+3]) capture_remaining=32000*120;
            }
#endif
            if (key==102) select_mode(p, high ? CHROMATIC : ZELDA);
            if (key==103) p->tap = !high;
            if (key==105) { p->timing=high; empty_count=0; }
            if (key==104) { p->telemetry=high; p->last_state=-1; }
        } else if (kind == 0xc0 && key < 4) {
            select_mode(p, (key & 1) ? CHROMATIC : ZELDA);
            p->tap = !(key & 2);
        }
    }
}

static void manual_touch(Performance *p, u16 mask, int play) {
    int full=p->mode==CHROMATIC;
    int chord=play && mask==THUMBS_ONLY_MASK;
#ifdef OCTAVE_SPLIT
    if (!full) {
        shift_free_octave(mask,p->previous_touch);
        select_factory_patch(mask,p->previous_touch);
        if (thumb_mode!=PITCH_SHIFT) chord=0;
    }
#endif
    if (chord && !p->shortcut) p->tap = !p->tap;
    p->shortcut = chord;
    int has=full ? mask!=0 : (mask & free_note_pads())!=0;
    if (chord || !((play && (full || has)) || (p->tap && has))) {
        p->manual = p->pending = -1;
        return;
    }
    int note=full ? lookup_hori(mask) : lookup_zelda(mask);
    if (note != p->pending) { p->pending=note; p->stable=0; }
    if (note>=0 && (p->manual<0 || ++p->stable>=3)) {
        p->manual=note;
        p->stable=0;
    }
}

static void perform(void) {
    ModeSwitch sw=mode_switch_init();
    Performance p={.mode=switch_mode(&sw), .tap=1,
                   .player={.play_down=1}, .manual=-1, .pending=-1, .last_state=-1};
    dac_setup();
    JL_AUDIO->DAC_VL0=0x20002000;
    int sent=-1, state=-1;
    unsigned report=0, next_poll=320, failures=0, guard=0;
    for (;;) {
        wdt_clear();
        jiffies=maskrom_get_jiffies();
        usb_isr(0);
        speaker_service();
        struct usb_device_t *dev=usb_id2device(0);
        int online=dev && dev->bDeviceStates==4;
#ifdef USB_CAPTURE
        if (!online) capture_alt=0;
#endif
        if (online && (usb_read_rxcsr(0,1)&1)) configure(&p);
        if ((int)(frames-next_poll)>=0 || ++guard>=5000) {
            guard=0;
            next_poll=frames+320;
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
            if (probe_scans) {
                probe_note=probe_request;
                if (!--probe_scans) probe_note=0;
            }
#endif
            if (mode_switch_moved(&sw)) select_mode(&p, switch_mode(&sw));
            u16 mask=0;
            int play=!(JL_PORTB->IN & PLAY_BIT);
            if (read_touch_mask(&mask)) {
                failures=0;
                mask &= 4095;
                state=mask | (play<<12);
                if (p.mode==SONG) song_touch(&p.player, mask, play, frames);
                else manual_touch(&p, mask, play);
                p.previous_touch=mask;
            } else if (++failures>=5) {
                stop_song(&p.player);
                p.manual=-1;
            }
        }
        int note=p.mode==SONG ? song_note(&p.player,frames) : p.manual;
#ifdef LIVE_AUDIO
        if (!capture_alt || (int)(frames-live_until)>=0) live_until=0;
        if (live_until) {
            /* Repeat rapid legato changes, releases and sustained notes.
             * Feed the normal envelope, voice, capture and MIDI paths. */
            static const signed char notes[16]={60,65,69,-1,71,62,74,69,69,69,69,-1,77,64,72,-1};
            note=notes[(frames>>11)&15];
        }
#endif
        speaker_note(note);
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
        /* Inject only into the outgoing MIDI path after a real touch scan.
         * Keep the speaker independent and drain any held note on mute. */
        if (probe_note) note=probe_note;
#endif
#ifdef USB_CAPTURE
        if (!(usb_outputs & OUTPUT_MIDI)) note=-1;
#endif
        if (!online || (usb_read_txcsr(0,1)&1)) continue;
        if (sent!=note) {
            if (sent>=0 && note>=0 && p.mode!=SONG) {
                u8 pkt[8]={9,144,note,100,8,128,sent,0};
                usb_g_bulk_write(0,1,pkt,8);
                sent=note;
            } else if (sent>=0) {
                send_usb_midi(8,128,sent,0);
                sent=-1;
            } else {
                send_usb_midi(9,144,note,100);
                sent=note;
            }
#ifdef SYNTH_TRIAL
        } else if (reply_pending) {
            u8 pkt[32];
            unsigned size=synth_state(pkt);
            usb_g_bulk_write(0,1,pkt,size);
            reply_pending=0;
#endif
        } else if (p.telemetry && state>=0 && state!=p.last_state) {
            u8 pkt[8]={11,191,20,state&127,11,191,21,state>>7};
            usb_g_bulk_write(0,1,pkt,8);
            p.last_state=state;
#ifdef LIVE_AUDIO
        } else if (p.timing && frames-report>=8000) {
            live_report(capture_faults,capture_drops,empty_count);
            report=frames;
#endif
        } else if ((
#ifdef LIVE_AUDIO
                    0
#else
                    p.timing
#endif
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
                    || capture_remaining
#endif
                   ) && frames-report>=3200) {
            // Opt-in diagnostics: cumulative frames in 32-frame blocks, plus empty reads.
            u32 blocks=frames>>5;
            u8 pkt[12]={11,191,106,blocks&127,11,191,107,(blocks>>7)&127,
                        11,191,108,empty_count&127};
#if defined(USB_CAPTURE) && !defined(PERSISTENT_USB)
            if (capture_remaining) {
                pkt[2]=110; pkt[3]=capture_faults;
                pkt[6]=111; pkt[7]=capture_drops;
            }
#endif
            usb_g_bulk_write(0,1,pkt,12);
            report=frames;
        }
    }
}
