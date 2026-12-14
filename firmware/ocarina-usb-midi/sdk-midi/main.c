/* Ocarina USB-MIDI 1.0 firmware (Jieli AD16N / UC03, pi32v2 r1).
 * Vendor SDK USB device stack, polled (interrupts stay disabled). Reads the
 * 12-pad touch IC over I2C and sends Zelda-5 tap-to-play or full 12-hole notes.
 * PLAY recovery (hold PLAY at plug-in) is checked before USB setup in flash builds.
 */
#include <stdint.h>
#include <string.h>
#include "usb/device/usb_stack.h"
#include "usb/usb_config.h"
#include "usb/usb_phy.h"
#include "cpu.h"
#ifdef USB_TRACE
#include "usb_trace.h"
#endif
extern void wdt_clear(void);
extern void delay(u32);
extern void nvram_set_boot_state(u32);
extern u32 maskrom_get_jiffies(void);
extern void usb_isr(usb_dev);
volatile u32 jiffies;
/* No UART is attached: disable SDK diagnostic output only. */
const char log_tag_const_e_GPIO=0;
int printf(const char *fmt, ...) { (void)fmt; return 0; }
int puts(const char *s) { (void)s; return 0; }
int putchar(int c) { return c; }
const char log_tag_const_d_USB=0, log_tag_const_e_USB=0, log_tag_const_i_USB=0;
void _log(int level, const char *fmt, ...) { (void)level; (void)fmt; }
/* No host-mode stack is used by this probe. */

void usb_mdelay(u32 ms) { while(ms--) { wdt_clear(); delay(1000); } }
void usb_slave_suspend_resume_init(usb_dev id) { (void)id; }
#ifdef USB_CAPTURE
#include "usb_capture.h"
#endif
void usb_slave_reset(usb_dev id) {
#ifdef USB_CAPTURE
    capture_alt=0;
#endif
    usb_g_ep_config(id, 1 | USB_DIR_IN, USB_ENDPOINT_XFER_BULK, 0,
                    usb_get_ep_buffer(id, 1 | USB_DIR_IN), 64);
    usb_g_ep_config(id, 1, USB_ENDPOINT_XFER_BULK, 0,
                    usb_get_ep_buffer(id, 1), 64);
    usb_enable_ep(id, 1);
}
void usb_slave_suspend(usb_dev id) { (void)id; }
void usb_slave_resume(usb_dev id) { (void)id; }

#if !defined(RETURN_DIAGNOSTIC) && !defined(USB_TRACE)
#define SCL_BIT  (1u << 7)
#define SDA_BIT  (1u << 8)
#define PLAY_BIT (1u << 2)

static void speaker_service(void);

/* Bound the time spent bit-banging a six-byte touch transaction.
 * Yield to the DAC only with SCL low, between bytes. */
static void i2c_delay(void) {
    for (volatile int i = 0; i < 60; i++) { }
}
static void scl_h(void) {
    JL_PORTB->DIR |= SCL_BIT;
    for (int t = 0; t < 200; t++) {
        if (JL_PORTB->IN & SCL_BIT) break;
        i2c_delay();
    }
    i2c_delay();
}
static void scl_l(void) { JL_PORTB->OUT &= ~SCL_BIT; JL_PORTB->DIR &= ~SCL_BIT; i2c_delay(); }
static void sda_h(void) { JL_PORTB->DIR |= SDA_BIT; i2c_delay(); }
static void sda_l(void) { JL_PORTB->OUT &= ~SDA_BIT; JL_PORTB->DIR &= ~SDA_BIT; i2c_delay(); }
static int  sda_r(void) { return (JL_PORTB->IN & SDA_BIT) ? 1 : 0; }

static void i2c_start(void) { sda_h(); scl_h(); sda_l(); scl_l(); }
static void i2c_stop(void)  { scl_l(); sda_l(); scl_h(); sda_h(); }

#include "mode_switch.h"

static void i2c_init(void) {
    /* Stock 0.77 (0x7fca..0x7fe4): PA3 active-low high-drive power switch (P-MOSFET rail)! */
    JL_PORTA->DIR  &= ~(1u << 3);
    JL_PORTA->DIE  |=  (1u << 3);
    JL_PORTA->PU0  &= ~(1u << 3);
    JL_PORTA->PD0  &= ~(1u << 3);
    JL_PORTA->HD0  |=  (1u << 3);
    JL_PORTA->OUT  &= ~(1u << 3);

    /* Stock 0.77 (0x16eda via 0xac04): PA6 high. */
    JL_PORTA->PU0  &= ~(1u << 6);
    JL_PORTA->PD0  &= ~(1u << 6);
    JL_PORTA->DIE  |=  (1u << 6);
    JL_PORTA->DIR  &= ~(1u << 6);
    JL_PORTA->OUT  |=  (1u << 6);

    /* 100ms power-on settle for touch IC (matching 0xaab2 mdelay(100)). */
    for (int i = 0; i < 100; i++) { wdt_clear(); delay(10000); }

    JL_PORTB->DIE  |= (SCL_BIT | SDA_BIT | PLAY_BIT | (1u << 5));
    JL_PORTB->DIEH |= (SCL_BIT | SDA_BIT);
    JL_PORTB->PU0  |= (SCL_BIT | SDA_BIT | PLAY_BIT | (1u << 5));
    JL_PORTB->PD0  &= ~(SCL_BIT | SDA_BIT | PLAY_BIT | (1u << 5));
    JL_PORTB->DIR  |= (SCL_BIT | SDA_BIT | PLAY_BIT | (1u << 5));
    for (int i = 0; i < 9; i++) { scl_l(); scl_h(); }
    i2c_stop();
}

static int i2c_write_byte(u8 b) {
    for (int i = 0; i < 8; i++) {
        if (b & 0x80) sda_h(); else sda_l();
        scl_h(); scl_l();
#ifdef LIVE_AUDIO
        if (i==3 && (live_mode&1)) capture_service();
#elif defined(PERSISTENT_USB)
        if (i==3) capture_service();
#endif
        b <<= 1;
    }
    sda_h(); i2c_delay();
    scl_h();
    int ack = !sda_r();
    scl_l();
    speaker_service();
    return ack;
}

static u8 i2c_read_byte(int ack) {
    u8 b = 0;
    sda_h();
    for (int i = 0; i < 8; i++) {
        b <<= 1;
        i2c_delay();
        scl_h();
        if (sda_r()) b |= 1;
        scl_l();
#ifdef LIVE_AUDIO
        if (i==3 && (live_mode&1)) capture_service();
#elif defined(PERSISTENT_USB)
        if (i==3) capture_service();
#endif
    }
    if (ack) sda_l(); else sda_h();
    scl_h(); scl_l();
    sda_h();
    speaker_service();
    return b;
}

static int read_touch_mask(u16 *out_mask) {
    i2c_start();
    if (!i2c_write_byte(0xCA)) { i2c_stop(); return 0; }
    if (!i2c_write_byte(0x81)) { i2c_stop(); return 0; }
    i2c_start();
    if (!i2c_write_byte(0xCB)) { i2c_stop(); return 0; }
    u8 b0 = i2c_read_byte(1);
    u8 b1 = i2c_read_byte(1);
    (void)i2c_read_byte(0);
    i2c_stop();
    *out_mask = ((u16)b0 << 8) | b1;
    return 1;
}

#define ZELDA_NOTE_MASK 0x0F6Fu /* All 10 top pads (excluding lt=bit7, rt=bit4) */
#define THUMBS_ONLY_MASK 0x0090u /* lt (bit7) + rt (bit4) with all 10 top pads open */

typedef struct { u16 mask; u8 midi; } Fingering;
static const Fingering HORI_FINGERINGS[] = {
    { 0xFFF, 57 }, { 0xFFE, 58 }, { 0xFBF, 59 }, { 0xFBE, 60 },
    { 0xFB7, 61 }, { 0xFB6, 62 }, { 0xFB3, 63 }, { 0xFBA, 63 },
    { 0xFB2, 64 }, { 0xFB0, 65 }, { 0xF94, 66 }, { 0xF90, 67 },
    { 0xB94, 68 }, { 0xB90, 69 }, { 0x994, 70 }, { 0x990, 71 },
    { 0x890, 72 }, { 0x814, 73 }, { 0x810, 74 }, { 0x804, 75 },
    { 0x014, 75 }, { 0x010, 75 }, { 0x800, 76 }, { 0x000, 77 },
    { 0x008, 78 }, { 0x00E, 79 }, { 0x026, 80 }, { 0x006, 81 },
};

static int lookup_hori(u16 mask) {
    mask &= 0x0FFFu;
    for (u32 i = 0; i < sizeof(HORI_FINGERINGS)/sizeof(HORI_FINGERINGS[0]); i++) {
        if (HORI_FINGERINGS[i].mask == mask) return (int)HORI_FINGERINGS[i].midi;
    }
    return -1;
}

/* Zelda 5 Tap-to-Play mapping (from Ocarina-Hero src/lib/engine/fingering.ts):
 * Mirrored left/right pads so tapping either side plays the note immediately,
 * with left_thumb (-1 semitone) and right_thumb (+1 semitone) pitch bends.
 */
#include "free_play.h"

static void send_usb_midi(u8 cin, u8 status, u8 d1, u8 d2) {
    struct usb_device_t *dev = usb_id2device(0);
    /* usb_setup.o sets bDeviceStates = 4 on SET_CONFIGURATION (ch9.h enum is 7). */
    if (!dev || dev->bDeviceStates != 4) return;
    if (usb_read_txcsr(0, 1) & 1u) return;
    u8 pkt[4] = { cin, status, d1, d2 };
    usb_g_bulk_write(0, 1, pkt, 4);
}
#endif
static const uint8_t dev_desc[] __attribute__((section(".data"))) = {
    18, 1, 0x00, 0x02, 0, 0, 0, 64,
    0x0D, 0x0F, /* VID: 0x0F0D (HORI) */
    0x03, 0x03, /* PID: 0x0303 */
    0x00, 0x01, /* bcdDevice: 1.00 */
    1, 2, 0, 1
};

static const uint8_t cfg_desc[] __attribute__((section(".data"))) = {
    /* Config Descriptor (9) */
#ifdef USB_CAPTURE
    9, 2, 175, 0, 3, 1, 0, 0x80, 50,
#else
    9, 2, 101, 0, 2, 1, 0, 0x80, 50,
#endif
    /* Interface 0: Audio Control (9) */
    9, 4, 0, 0, 0, 1, 1, 0, 0,
    /* Class-specific AC Interface (9) */
#ifdef USB_CAPTURE
    10, 0x24, 1, 0, 1, 31, 0, 2, 1, 2,
    12, 0x24, 2, 1, 0x13, 7, 0, 1, 0, 0, 0, 0, /* synthesizer */
    9, 0x24, 3, 2, 1, 1, 0, 1, 0, /* USB streaming */
#else
    9, 0x24, 1, 0x00, 0x01, 9, 0, 1, 1,
#endif
    /* Interface 1: MIDI Streaming (9) */
    9, 4, 1, 0, 2, 1, 3, 0, 0,
    /* Class-specific MS Interface (7) */
    7, 0x24, 1, 0x00, 0x01, 65, 0,
    /* MIDI IN Jack Embedded (6) */
    6, 0x24, 2, 1, 1, 0,
    /* MIDI IN Jack External (6) */
    6, 0x24, 2, 2, 2, 0,
    /* MIDI OUT Jack Embedded (9) */
    9, 0x24, 3, 1, 3, 1, 2, 1, 0,
    /* MIDI OUT Jack External (9) */
    9, 0x24, 3, 2, 4, 1, 1, 1, 0,
    /* EP1 Bulk OUT (9) */
    9, 5, 0x01, 2, 64, 0, 0, 0, 0,
    /* Class-specific MS Bulk OUT (5) */
    5, 0x25, 1, 1, 1,
    /* EP1 Bulk IN (9) */
    9, 5, 0x81, 2, 64, 0, 0, 0, 0,
    /* Class-specific MS Bulk IN (5) */
    5, 0x25, 1, 1, 3,
#ifdef USB_CAPTURE
    9, 4, 2, 0, 0, 1, 2, 0, 0,
    9, 4, 2, 1, 1, 1, 2, 0, 0,
    7, 0x24, 1, 2, 1, 1, 0,
    11, 0x24, 2, 1, 1, 2, 16, 1, 0, 0x7d, 0,
    9, 5, 0x83, 0x0d, 64, 0, 1, 0, 0, /* synchronous, 32 mono samples */
    7, 0x25, 1, 0, 0, 0, 0,
#endif
};
#ifdef USB_CAPTURE
_Static_assert(sizeof(cfg_desc)==175, "USB configuration length");
#endif

static const uint8_t str0[] __attribute__((section(".data"))) = { 4, 3, 0x09, 0x04 };
static const uint8_t str1[] __attribute__((section(".data"))) = { 10, 3, 'H',0,'O',0,'R',0,'I',0 };
static const uint8_t str2[] __attribute__((section(".data"))) = { 34, 3, 'O',0,'c',0,'a',0,'r',0,'i',0,'n',0,'a',0,' ',0,'U',0,'S',0,'B',0,'-',0,'M',0,'I',0,'D',0,'I',0 };


void get_device_descriptor(u8 *p) {
#ifdef USB_TRACE
    ++TRACE_WORDS[16];
#endif
    memcpy(p, dev_desc, sizeof(dev_desc));
}
void get_language_str(u8 *p) { memcpy(p, str0, sizeof(str0)); }
void get_manufacture_str(u8 *p) { memcpy(p, str1, sizeof(str1)); }
void get_product_str(u8 *p) { memcpy(p, str2, sizeof(str2)); }
void get_iserialnumber_str(u8 *p) { memcpy(p, str0, sizeof(str0)); }
void get_string_ee(u8 *p) { p[0]=2; p[1]=3; }
u32 set_descriptor(usb_dev id, u32 cls, u8 *p, u32 max_len) {
#ifdef USB_TRACE
    ++TRACE_WORDS[17];
#endif
    (void)id; (void)cls;
#ifdef USB_CAPTURE
    for (unsigned i=0;i<3;i++) usb_set_interface_hander(id,i,capture_request);
#endif
    /* Keep a branch/volatile limit here while checking r1 compatibility.
       The generic compiler otherwise emits a runtime umin instruction. */
    volatile u32 n=sizeof(cfg_desc); if(n>max_len) n=max_len;
    memcpy(p,cfg_desc,n); return n;
}
static void check_play_bootloader(void) {
    const u32 bit=1u<<2;
    JL_PORTB->DIE |= bit; JL_PORTB->PU0 |= bit;
    JL_PORTB->PD0 &= ~bit; JL_PORTB->DIR |= bit;
    delay(2000);
    if (!(JL_PORTB->IN & bit)) {
        nvram_set_boot_state(2);
        JL_CLOCK->PWR_CON |= 1u<<4;
        for (;;) { }
    }
}
#if !defined(RETURN_DIAGNOSTIC) && !defined(USB_TRACE)
#include "performance.h"
#endif

int main(void) {
#ifdef RETURN_DIAGNOSTIC
    volatile u32 *mail = (volatile u32 *)0x108800;
    mail[5] = 1;
    mail[5] = 2;
    volatile u32 value = 7;
    for (u32 i=0;i<32;++i) value = (value << 5) ^ (value >> 2) ^ i;
    mail[6] = value;
#if DIAG_LEVEL == 1
    return 0;
#endif
    wdt_clear();
    get_device_descriptor((u8 *)0x108820);
    mail[48] = set_descriptor(0,0,(u8 *)0x108840,128);
    mail[5] = 3;
#if DIAG_LEVEL == 2
    return 0;
#endif
#if DIAG_LEVEL >= 3
    memset((void *)0x107600,0,256);
#endif
#if DIAG_LEVEL <= 4
    mail[7] = 0x107600;
    mail[5] = DIAG_LEVEL + 1;
    return 0;
#endif
#if DIAG_LEVEL == 5
    usb_var_init(0,(void *)0x107600);
    mail[7] = 0x107600;
    mail[5] = 6;
    return 0;
#endif
#if DIAG_LEVEL == 6
    /* Only initialize and serialize descriptors; no host/EP0 transfers here.
       Both setup object and the 101-byte descriptor stay inside the tested
       0x107600..0x1076ff scratch block. */
    _Static_assert(sizeof(struct usb_setup_t) <= 0x80, "Scratch setup object exceeds reserved space");
    _Static_assert(sizeof(cfg_desc) <= 0x80, "Scratch descriptor exceeds reserved space");
    usb_setup_init(0,(void *)0x107600,(u8 *)0x107680);
    mail[7] = (u32)usb_id2device(0);
    mail[5] = 7;
    return 0;
#endif
    /* Full SDK private-state initialization, still no USB hardware changes. */
    usb_device_config(0);
    mail[7] = (u32)usb_id2device(0);
    mail[5] = 8;
    return 0;
#else
#ifndef RAM_PROBE
    check_play_bootloader();
#endif
#ifdef USB_TRACE
    ocarina_trace_begin();
#if USB_TRACE_RECOVERY_ONLY
    ocarina_trace_finish();
#endif
#endif
    /* Force a visible disconnect before starting a new USB device. ROM delay
       is an uncalibrated loop; this long delay covers the host disconnect. */
    *(volatile u32 *)0x00fd3d00 &= ~(1u << 4);
    for (u32 i=0;i<1000;++i) { wdt_clear(); delay(20000); }
#ifdef USB_TRACE
    TRACE_WORDS[3]=2;
#endif
    /* Leave bootloader clocks unchanged for the first SDK comparison. */
    usb_device_config(0);
#ifdef USB_TRACE
    TRACE_WORDS[18]=TRACE_WORDS[16];
    TRACE_WORDS[25]=TRACE_WORDS[17];
    TRACE_WORDS[16]=0; TRACE_WORDS[17]=0;
    TRACE_WORDS[3]=3;
#endif
    usb_g_sie_init(0);
#ifdef USB_TRACE
    TRACE_WORDS[3]=4;
#if USB_TRACE_STOP_AFTER == 4
    ocarina_trace_finish();
#endif
#endif
    usb_slave_init(0);
#ifdef USB_TRACE
    TRACE_WORDS[3]=5;
#endif
    for (u32 ep=0; ep<5; ++ep) usb_set_dma_raddr(0,ep,usb_get_ep_buffer(0,0));
    usb_write_intr_usbe(0, INTRUSB_RESET_BABBLE | INTRUSB_SUSPEND);
    usb_clr_intr_txe(0, (u32)-1); usb_clr_intr_rxe(0, (u32)-1);
    usb_set_intr_txe(0,0); usb_set_intr_rxe(0,0);
#ifdef USB_TRACE
    TRACE_WORDS[3]=6;
#if USB_TRACE_STOP_AFTER == 6
    ocarina_trace_finish();
#endif
    TRACE_WORDS[30]=usb_read_sofframe(0);
    TRACE_WORDS[29]=TRACE_WORDS[30];
    /* Bounded even when USB frames never arrive. Eight thousand observed
       frame changes normally span at least eight seconds on full-speed USB. */
    for (u32 i=0;i<
#if USB_TRACE_STOP_AFTER == 7
        100000
#else
        5000000
#endif
        ;++i) {
        wdt_clear(); jiffies=maskrom_get_jiffies(); usb_isr(0); TRACE_WORDS[4]=i+1;
        u32 frame=usb_read_sofframe(0);
        if (frame!=TRACE_WORDS[29]) { ++TRACE_WORDS[31]; TRACE_WORDS[29]=frame; }
        if (TRACE_WORDS[31]>=8000) break;
    }
    TRACE_WORDS[3]=7;
    ocarina_trace_finish();
#else
#ifdef SYNTH_TRIAL
#if !defined(USB_CAPTURE) || defined(PERSISTENT_USB)
    preset_startup();
#endif
#endif
    i2c_init();
    perform();
#endif
#endif
    return 0;
}
