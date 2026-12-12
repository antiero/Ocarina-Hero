#pragma once

/* HORI 0.77 configures PA0 as a digital input with both pulls off.
 * On NSX-261, Free reads low and Auto reads high. */
typedef struct {
    int free_position;
    unsigned changed_samples;
} ModeSwitch;

static int switch_is_free(void) {
    return (JL_PORTA->IN & 1u) == 0;
}

static ModeSwitch mode_switch_init(void) {
    JL_PORTA->DIR |= 1u;
    JL_PORTA->DIE |= 1u;
    JL_PORTA->PU0 &= ~1u;
    JL_PORTA->PD0 &= ~1u;
    return (ModeSwitch){switch_is_free(), 0};
}

/* Only a debounced physical change should supersede a MIDI override. */
static int mode_switch_moved(ModeSwitch *sw) {
    int position = switch_is_free();
    if (position == sw->free_position) {
        sw->changed_samples = 0;
        return 0;
    }
    if (++sw->changed_samples < 3) return 0;
    sw->free_position = position;
    sw->changed_samples = 0;
    return 1;
}
