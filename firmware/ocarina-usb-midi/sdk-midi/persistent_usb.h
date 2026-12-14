#pragma once
/* OHs2 byte 5 holds the disabled outputs under the existing CRC. Old
 * records have zero there, so MIDI remains enabled on upgrade.
 * Sound and USB saves share a page but commit only the requested field. */
static unsigned char saved_outputs;

static unsigned record_outputs(void) {
    return page_buffer[6] || page_buffer[5] ? 3^page_buffer[5] : OUTPUT_MIDI;
}

static void preset_startup(void) {
    next_page=0;
    store_locked=1;
    save_failed=0;
    usb_outputs=saved_outputs=OUTPUT_MIDI;
    for (unsigned i=0;i<PARAMS;i++) tone[i]=saved_tone[i]=defaults[i];
    if (!preset_init()) return;
    for (unsigned slot=0;slot<16;slot++) {
        if (!preset_read(slot,page_buffer)) return;
        if (all_blank(0)) continue;
        if (slot!=next_page || !valid_record(slot)) return;
        for (unsigned i=0;i<PARAMS;i++) saved_tone[i]=tone[i]=page_buffer[8+i];
        usb_outputs=saved_outputs=record_outputs();
        next_page++;
    }
    // A fully blank sector is eligible for its first explicit save only.
    store_locked=0;
}

static int matches_record(unsigned slot,const unsigned char *sound,unsigned outputs) {
    return preset_read(slot,page_buffer) && valid_record(slot) &&
        record_outputs()==outputs && same_sound(page_buffer+8,sound);
}

static void commit_settings(int usb_only) {
    if (store_locked || save_failed || next_page>=16) return;
    if (usb_only ? usb_outputs==saved_outputs : same_sound(tone,saved_tone)) return;
    const unsigned char *sound=usb_only ? saved_tone : tone;
    unsigned outputs=usb_only ? usb_outputs : saved_outputs;
    unsigned slot=next_page;
    save_failed=1;
    if (slot && !matches_record(slot-1,saved_tone,saved_outputs)) return;
    if (!preset_read(slot,page_buffer) || !all_blank(0)) return;
    unsigned char record[32]={'O','H','s','2',slot+1,3^outputs,1};
    for (unsigned i=0;i<PARAMS;i++) record[8+i]=sound[i];
    unsigned crc=record_crc(record);
    for (unsigned i=0;i<4;i++) record[20+i]=crc>>(8*i);
    record[28]='D'; record[29]='O'; record[30]='N'; record[31]='E';
    if (!preset_program(slot,record)) return;
    for (int pass=0;pass<2;pass++)
        if (!matches_record(slot,sound,outputs)) return;
    if (usb_only) saved_outputs=outputs;
    else for (unsigned i=0;i<PARAMS;i++) saved_tone[i]=tone[i];
    next_page++;
    save_failed=0;
}

static void save_sound(void) { commit_settings(0); }
