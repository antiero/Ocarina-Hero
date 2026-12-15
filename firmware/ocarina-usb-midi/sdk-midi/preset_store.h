#pragma once
/* 16 append-only pages in the verified VM sector. A failed save locks
 * writing until the next startup. The first record is never overwritten. */
#ifndef PRESET_TEST
#include "preset_spi.h"
#endif
static unsigned char saved_tone[PARAMS], page_buffer[256];
static unsigned next_page;
static int store_locked, save_failed;

static unsigned record_crc(const unsigned char *p) {
    unsigned crc=~0u;
    for (unsigned i=0;i<20;i++) {
        crc^=p[i];
        for (unsigned bit=0;bit<8;bit++)
            crc=(crc>>1) ^ ((0u-(crc&1))&0xedb88320u);
    }
    return ~crc;
}

static int all_blank(unsigned start) {
    for (unsigned i=start;i<256;i++) if (page_buffer[i]!=255) return 0;
    return 1;
}

static int valid_record(unsigned slot) {
    const unsigned char *p=page_buffer;
    if (p[0]!='O'||p[1]!='H'||p[2]!='s'||p[3]!='2'||p[4]!=slot+1||
#ifdef PERSISTENT_USB
        p[5]>3||p[6]>1||p[7]>(PATCH_SELECTOR<<2 | 2)||(p[7]>2 && ((p[7]&3)==0 || (p[7]&3)==3))||
#else
        p[5]||p[6]||p[7]||
#endif
        p[24]||p[25]||p[26]||p[27]||
        p[28]!='D'||p[29]!='O'||p[30]!='N'||p[31]!='E'||!all_blank(32)) return 0;
    for (unsigned i=0;i<PARAMS;i++) if (p[8+i]>limits[i]) return 0;
    unsigned crc=record_crc(p);
    for (unsigned i=0;i<4;i++) if (p[20+i]!=((crc>>(8*i))&255)) return 0;
    return 1;
}

#ifndef PERSISTENT_USB
static void preset_startup(void) {
    next_page=0;
    store_locked=1;
    save_failed=0;
    if (!preset_init()) return;
    for (unsigned slot=0;slot<16;slot++) {
        if (!preset_read(slot,page_buffer)) return;
        if (all_blank(0)) continue;
        if (slot!=next_page || !valid_record(slot)) return;
        for (unsigned i=0;i<PARAMS;i++) saved_tone[i]=tone[i]=page_buffer[8+i];
        next_page++;
    }
    // Never initialise an unrecognised or empty device in this experiment.
    store_locked=!next_page;
}

#endif

static int same_sound(const unsigned char *a,const unsigned char *b) {
    for (unsigned i=0;i<PARAMS;i++) if (a[i]!=b[i]) return 0;
    return 1;
}

#ifdef PERSISTENT_USB
static unsigned char saved_split, saved_thumb_mode;
#endif

static unsigned storage_state(void) {
    if (save_failed) return 5;
    if (store_locked) return 0;
    if (same_sound(tone,saved_tone)
#ifdef PERSISTENT_USB
        && octave_split==saved_split && thumb_mode==saved_thumb_mode
#endif
    ) return 1;
    return next_page<16 ? 2 : 4;
}

#ifdef PERSISTENT_USB
#include "persistent_usb.h"
#else
static void save_sound(void) {
    if (storage_state()!=2) return;
    save_failed=1;
    unsigned slot=next_page;
    if (!preset_read(slot-1,page_buffer) || !valid_record(slot-1) ||
        !same_sound(page_buffer+8,saved_tone)) return;
    if (!preset_read(slot,page_buffer) || !all_blank(0)) return;
    unsigned char record[32]={'O','H','s','2',slot+1};
    for (unsigned i=0;i<PARAMS;i++) record[8+i]=tone[i];
    unsigned crc=record_crc(record);
    for (unsigned i=0;i<4;i++) record[20+i]=crc>>(8*i);
    record[28]='D'; record[29]='O'; record[30]='N'; record[31]='E';
    if (!preset_program(slot,record)) return;
    for (int pass=0;pass<2;pass++)
        if (!preset_read(slot,page_buffer) || !valid_record(slot) ||
            !same_sound(page_buffer+8,tone)) return;
    for (unsigned i=0;i<PARAMS;i++) saved_tone[i]=tone[i];
    next_page++;
    save_failed=0;
}
#endif
