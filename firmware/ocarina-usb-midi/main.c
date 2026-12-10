#include <stdint.h>
#include <stddef.h>

#define wdt_clear()             ((void (*)(void))0xfd50u)()
#define delay(t)                ((void (*)(uint32_t))0xfd54u)(t)
#define nvram_set_boot_state(s) ((void (*)(uint32_t))0xfd58u)(s)
#define maskrom_get_jiffies()   ((uint32_t (*)(void))0xfeacu)()
static void my_memcpy(void *dst, const void *src, size_t n) {
    uint8_t *d = (uint8_t *)dst; const uint8_t *s = (const uint8_t *)src;
    while (n--) *d++ = *s++;
}

#define BIT(n) (1u << (n))

/* ---- UC03 (AD16N) Peripheral Registers ---- */
typedef struct {
    volatile uint32_t IN;
    volatile uint32_t OUT;
    volatile uint32_t DIR;
    volatile uint32_t DIE;
    volatile uint32_t DIEH;
    volatile uint32_t PU0;
    volatile uint32_t PD0;
    volatile uint32_t HD0;
    volatile uint32_t HD1;
} JL_PORT_TypeDef;

#define JL_PORTA ((JL_PORT_TypeDef *)0x00fd3000u)
#define JL_PORTB ((JL_PORT_TypeDef *)0x00fd3100u)

typedef struct {
    volatile uint32_t PWR_CON;
    volatile uint32_t SYS_DIV;
    volatile uint32_t CLK_CON0;
    volatile uint32_t CLK_CON1;
    volatile uint32_t CLK_CON2;
    volatile uint32_t CLK_CON3;
} JL_CLOCK_TypeDef;

#define JL_CLOCK ((JL_CLOCK_TypeDef *)0x00fd0304u)

typedef struct {
    volatile uint32_t FADDR;
    volatile uint32_t POWER;
    volatile uint32_t INTRTX1;
    volatile uint32_t INTRTX2;
    volatile uint32_t INTRRX1;
    volatile uint32_t INTRRX2;
    volatile uint32_t INTRUSB;
    volatile uint32_t INTRTX1E;
    volatile uint32_t INTRTX2E;
    volatile uint32_t INTRRX1E;
    volatile uint32_t INTRRX2E;
    volatile uint32_t INTRUSBE;
    volatile uint32_t FRAME1;
    volatile uint32_t FRAME2;
    volatile uint32_t RESERVED14;
    volatile uint32_t DEVCTL;
} JL_USB_SIE_TypeDef;

typedef struct {
    volatile uint32_t RESERVED0;
    volatile uint32_t CSR0;
    volatile uint32_t RESERVED2_5[4];
    volatile uint32_t COUNT0;
} JL_USB_EP0_TypeDef;

typedef struct {
    volatile uint32_t TXMAXP;
    volatile uint32_t TXCSR1;
    volatile uint32_t TXCSR2;
    volatile uint32_t RXMAXP;
    volatile uint32_t RXCSR1;
    volatile uint32_t RXCSR2;
    volatile uint32_t RXCOUNT1;
    volatile uint32_t RXCOUNT2;
} JL_USB_EP_TypeDef;

typedef struct {
    volatile uint32_t CON0;
    volatile uint32_t CON1;
    volatile uint32_t EP0_CNT;
    volatile uint32_t EP1_CNT;
    volatile uint32_t EP2_CNT;
    volatile uint32_t EP3_CNT;
    volatile uint32_t EP4_CNT;
    volatile uint32_t EP0_ADR;
    volatile uint32_t EP1_TADR;
    volatile uint32_t EP1_RADR;
} JL_USB_TypeDef;

typedef struct {
    volatile uint32_t CON0;
} JL_USB_IO_TypeDef;

#define JL_USB_SIE ((JL_USB_SIE_TypeDef *)0x00fd2000u)
#define JL_USB_EP0 ((JL_USB_EP0_TypeDef *)0x00fd2010u)
#define JL_USB_EP1 ((JL_USB_EP_TypeDef  *)0x00fd2110u)
#define JL_USB     ((JL_USB_TypeDef     *)0x00fd2500u)
#define JL_USB_IO  ((JL_USB_IO_TypeDef  *)0x00fd3d00u)

/* ---- I2C Touch Sensor (0x65, reg 0x81) on PB7 (SCL) / PB8 (SDA) ---- */
#define SCL_BIT BIT(7)
#define SDA_BIT BIT(8)
#define PLAY_BIT BIT(2)

static void i2c_delay(void) {
    for (volatile int i = 0; i < 24; i++) { }
}

static void scl_h(void) { JL_PORTB->DIR |= SCL_BIT; i2c_delay(); }
static void scl_l(void) { JL_PORTB->OUT &= ~SCL_BIT; JL_PORTB->DIR &= ~SCL_BIT; i2c_delay(); }
static void sda_h(void) { JL_PORTB->DIR |= SDA_BIT; i2c_delay(); }
static void sda_l(void) { JL_PORTB->OUT &= ~SDA_BIT; JL_PORTB->DIR &= ~SDA_BIT; i2c_delay(); }
static int  sda_r(void) { return (JL_PORTB->IN & SDA_BIT) ? 1 : 0; }

static void i2c_init(void) {
    JL_PORTB->DIE  |= (SCL_BIT | SDA_BIT);
    JL_PORTB->DIEH |= (SCL_BIT | SDA_BIT);
    JL_PORTB->PU0  |= (SCL_BIT | SDA_BIT);
    JL_PORTB->PD0  &= ~(SCL_BIT | SDA_BIT);
    JL_PORTB->DIR  |= (SCL_BIT | SDA_BIT);

    /* PLAY button PB2: input with pull-up */
    JL_PORTB->DIE  |= PLAY_BIT;
    JL_PORTB->PU0  |= PLAY_BIT;
    JL_PORTB->PD0  &= ~PLAY_BIT;
    JL_PORTB->DIR  |= PLAY_BIT;
}

static void i2c_start(void) { sda_h(); scl_h(); sda_l(); scl_l(); }
static void i2c_stop(void)  { sda_l(); scl_h(); sda_h(); }

static int i2c_write_byte(uint8_t b) {
    for (int i = 0; i < 8; i++) {
        if (b & 0x80) sda_h(); else sda_l();
        scl_h();
        scl_l();
        b <<= 1;
    }
    sda_h();
    scl_h();
    int ack = !sda_r();
    scl_l();
    return ack;
}

static uint8_t i2c_read_byte(int ack) {
    uint8_t b = 0;
    sda_h();
    for (int i = 0; i < 8; i++) {
        b <<= 1;
        scl_h();
        if (sda_r()) b |= 1;
        scl_l();
    }
    if (ack) sda_l(); else sda_h();
    scl_h();
    scl_l();
    sda_h();
    return b;
}

static int read_touch_mask(uint16_t *out_mask) {
    i2c_start();
    if (!i2c_write_byte(0xCA)) { i2c_stop(); return 0; }
    if (!i2c_write_byte(0x81)) { i2c_stop(); return 0; }
    i2c_stop();

    i2c_start();
    if (!i2c_write_byte(0xCB)) { i2c_stop(); return 0; }
    uint8_t b0 = i2c_read_byte(1);
    uint8_t b1 = i2c_read_byte(1);
    (void)i2c_read_byte(0);
    i2c_stop();

    *out_mask = ((uint16_t)b0 << 8) | b1;
    return 1;
}

/* ---- 28-Fingering Table (HORI NSX-261 0.77, matching Ocarina Hero) ---- */
/* Bits: 0=rs, 1=rm, 2=rr, 3=rp, 4=rt, 5=ri, 6=ls, 7=lt, 8=li, 9=lm, 10=lr, 11=lp */
typedef struct { uint16_t mask; uint8_t midi; } Fingering;
static const Fingering FINGERINGS[] = {
    { 0xFFF, 57 }, /* LowA */
    { 0xFFE, 58 }, /* LowA# */
    { 0xFBF, 59 }, /* LowB */
    { 0xFBE, 60 }, /* LowC */
    { 0xFB7, 61 }, /* LowC# */
    { 0xFB6, 62 }, /* LowD */
    { 0xFB3, 63 }, /* LowD# (new) */
    { 0xFBA, 63 }, /* LowD# (alt) */
    { 0xFB2, 64 }, /* LowE */
    { 0xFB0, 65 }, /* LowF (li lm lr lp ri lt rt -> 0xF00|0x020|0x080|0x010 = 0xFB0) */
    { 0xF94, 66 }, /* LowF# */
    { 0xF90, 67 }, /* LowG */
    { 0xB94, 68 }, /* LowG# */
    { 0xB90, 69 }, /* HighA */
    { 0x994, 70 }, /* HighA# */
    { 0x990, 71 }, /* HighB */
    { 0x890, 72 }, /* HighC */
    { 0x814, 73 }, /* HighC# */
    { 0x810, 74 }, /* HighD */
    { 0x804, 75 }, /* HighD# (new) */
    { 0x014, 75 }, /* HighD# (alt) */
    { 0x010, 75 }, /* HighD# (alt) */
    { 0x800, 76 }, /* HighE */
    { 0x000, 77 }, /* HighF */
    { 0x008, 78 }, /* HighF# */
    { 0x00E, 79 }, /* HighG */
    { 0x026, 80 }, /* HighG# */
    { 0x006, 81 }, /* High2A */
};

static int lookup_note(uint16_t mask) {
    mask &= 0x0FFFu;
    for (size_t i = 0; i < sizeof(FINGERINGS)/sizeof(FINGERINGS[0]); i++) {
        if (FINGERINGS[i].mask == mask) return FINGERINGS[i].midi;
    }
    return -1;
}

/* ---- USB-MIDI 1.0 Descriptors ---- */
static const uint8_t dev_desc[] = {
    18, 1, 0x00, 0x02, 0, 0, 0, 64,
    0x0D, 0x0F, /* VID: 0x0F0D (HORI) */
    0x03, 0x03, /* PID: 0x0303 */
    0x00, 0x01, /* bcdDevice: 1.00 */
    1, 2, 0, 1
};

static const uint8_t cfg_desc[] = {
    /* Config Descriptor (9) */
    9, 2, 101, 0, 2, 1, 0, 0x80, 50,
    /* Interface 0: Audio Control (9) */
    9, 4, 0, 0, 0, 1, 1, 0, 0,
    /* Class-specific AC Interface (9) */
    9, 0x24, 1, 0x00, 0x01, 9, 0, 1, 1,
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
};

static const uint8_t str0[] = { 4, 3, 0x09, 0x04 };
static const uint8_t str1[] = { 10, 3, 'H',0,'O',0,'R',0,'I',0 };
static const uint8_t str2[] = { 34, 3, 'O',0,'c',0,'a',0,'r',0,'i',0,'n',0,'a',0,' ',0,'U',0,'S',0,'B',0,'-',0,'M',0,'I',0,'D',0,'I',0 };

static uint8_t ep0_buf[68] __attribute__((aligned(4)));
static uint8_t ep1_tx_buf[68] __attribute__((aligned(4)));
static uint8_t ep1_rx_buf[68] __attribute__((aligned(4)));

static const uint8_t *ep0_tx_ptr = NULL;
static uint32_t ep0_tx_rem = 0;
static uint8_t pending_addr = 0;
static uint8_t set_addr_pending = 0;
static volatile uint8_t usb_configured = 0;

static void usb_init_hw(void) {
    JL_USB->CON0 &= ~BIT(0);
    JL_USB_IO->CON0 |= (BIT(12) | BIT(13));
    JL_USB_IO->CON0 |= (BIT(2) | BIT(3));
    JL_USB_IO->CON0 |= (BIT(8) | BIT(9));
    JL_USB_IO->CON0 |= (BIT(10) | BIT(11));
    JL_USB_IO->CON0 &= ~(BIT(4) | BIT(5) | BIT(6) | BIT(7));
    JL_USB_IO->CON0 |= BIT(4); /* DP pull-up */

    JL_USB->CON0 = BIT(0) | BIT(2) | BIT(3) | BIT(4) | BIT(5);
    JL_USB->EP0_ADR = (uint32_t)ep0_buf;
    JL_USB->EP1_TADR = (uint32_t)ep1_tx_buf;
    JL_USB->EP1_RADR = (uint32_t)ep1_rx_buf;

    JL_USB_SIE->INTRUSBE = BIT(2); /* RESET */
    JL_USB_SIE->INTRTX1E = BIT(0) | BIT(1);
    JL_USB_SIE->INTRRX1E = BIT(1);
}

static void ep0_send_next(void) {
    uint32_t n = ep0_tx_rem > 64 ? 64 : ep0_tx_rem;
    if (n > 0) {
        my_memcpy(ep0_buf, ep0_tx_ptr, n);
        ep0_tx_ptr += n;
        ep0_tx_rem -= n;
    }
    JL_USB->EP0_CNT = n;
    JL_USB_EP0->CSR0 = (ep0_tx_rem == 0) ? (BIT(1) | BIT(3)) : BIT(1); /* TxPktRdy | DataEnd */
}

static void handle_ep0(void) {
    uint32_t csr0 = JL_USB_EP0->CSR0;
    if (csr0 & BIT(2)) { /* SentStall */
        JL_USB_EP0->CSR0 = 0;
    }
    if (csr0 & BIT(4)) { /* SetupEnd */
        JL_USB_EP0->CSR0 = BIT(7); /* ServicedSetupEnd */
        ep0_tx_rem = 0;
    }
    if (set_addr_pending && !(csr0 & BIT(1))) {
        JL_USB_SIE->FADDR = pending_addr;
        set_addr_pending = 0;
    }
    if (csr0 & BIT(0)) { /* RxPktRdy */
        uint8_t bmReq = ep0_buf[0];
        uint8_t bReq  = ep0_buf[1];
        uint16_t wVal = ep0_buf[2] | ((uint16_t)ep0_buf[3] << 8);
        uint16_t wLen = ep0_buf[6] | ((uint16_t)ep0_buf[7] << 8);
        JL_USB_EP0->CSR0 = BIT(6); /* ServicedRxPktRdy */

        if (bmReq == 0x00 && bReq == 0x05) { /* SET_ADDRESS */
            pending_addr = (uint8_t)(wVal & 0x7f);
            set_addr_pending = 1;
            JL_USB_EP0->CSR0 = BIT(3); /* DataEnd */
        } else if (bmReq == 0x00 && bReq == 0x09) { /* SET_CONFIGURATION */
            JL_USB_EP1->TXMAXP = 64;
            JL_USB_EP1->RXMAXP = 64;
            JL_USB_EP1->TXCSR1 = BIT(6) | BIT(3); /* ClrDataTog | FlushFIFO */
            JL_USB_EP1->RXCSR1 = BIT(7) | BIT(4); /* ClrDataTog | FlushFIFO */
            usb_configured = (wVal != 0);
            JL_USB_EP0->CSR0 = BIT(3); /* DataEnd */
        } else if ((bmReq & 0x80) && bReq == 0x06) { /* GET_DESCRIPTOR */
            uint8_t dtype = wVal >> 8;
            uint8_t didx  = wVal & 0xff;
            const uint8_t *p = NULL;
            uint32_t len = 0;
            if (dtype == 1) { p = dev_desc; len = sizeof(dev_desc); }
            else if (dtype == 2) { p = cfg_desc; len = sizeof(cfg_desc); }
            else if (dtype == 3) {
                if (didx == 0) { p = str0; len = sizeof(str0); }
                else if (didx == 1) { p = str1; len = sizeof(str1); }
                else if (didx == 2) { p = str2; len = sizeof(str2); }
            }
            if (p) {
                ep0_tx_ptr = p;
                ep0_tx_rem = len < wLen ? len : wLen;
                ep0_send_next();
            } else {
                JL_USB_EP0->CSR0 = BIT(5) | BIT(3); /* SendStall */
            }
        } else if (bmReq == 0x80 && bReq == 0x00) { /* GET_STATUS */
            ep0_buf[0] = 0; ep0_buf[1] = 0;
            ep0_tx_ptr = ep0_buf; ep0_tx_rem = 2;
            ep0_send_next();
        } else {
            JL_USB_EP0->CSR0 = BIT(5) | BIT(3);
        }
    } else if (ep0_tx_rem > 0 && !(csr0 & BIT(1))) {
        ep0_send_next();
    }
}

static void usb_poll(void) {
    uint32_t intr_usb = JL_USB_SIE->INTRUSB;
    uint32_t intr_tx  = JL_USB_SIE->INTRTX1;
    uint32_t intr_rx  = JL_USB_SIE->INTRRX1;

    if (intr_usb & BIT(2)) { /* RESET */
        JL_USB_SIE->FADDR = 0;
        usb_configured = 0;
        ep0_tx_rem = 0;
    }
    if (intr_tx & BIT(0)) {
        handle_ep0();
    }
    if (intr_rx & BIT(1)) {
        JL_USB_EP1->RXCSR1 &= ~BIT(0); /* Drain/ignore incoming MIDI OUT */
    }
}

static void send_usb_midi(uint8_t cin, uint8_t status, uint8_t d1, uint8_t d2) {
    if (!usb_configured) return;
    while (JL_USB_EP1->TXCSR1 & BIT(0)) {
        wdt_clear();
        usb_poll();
    }
    ep1_tx_buf[0] = cin;
    ep1_tx_buf[1] = status;
    ep1_tx_buf[2] = d1;
    ep1_tx_buf[3] = d2;
    JL_USB->EP1_CNT = 4;
    JL_USB_EP1->TXCSR1 |= BIT(0); /* TxPktRdy */
}

static void check_play_bootloader(void) {
    JL_PORTB->DIE  |= PLAY_BIT;
    JL_PORTB->PU0  |= PLAY_BIT;
    JL_PORTB->PD0  &= ~PLAY_BIT;
    JL_PORTB->DIR  |= PLAY_BIT;
    delay(2000);
    if ((JL_PORTB->IN & PLAY_BIT) == 0) {
        nvram_set_boot_state(2);
        JL_CLOCK->PWR_CON |= BIT(4);
        while (1) { }
    }
}

static void clock_usb_init(void) {
    /* Route std48 (PLL 96M / 2) to USB */
    JL_CLOCK->CLK_CON0 &= ~(BIT(8) | BIT(9));
    JL_CLOCK->CLK_CON3 = (JL_CLOCK->CLK_CON3 & ~(3u << 6)) | (1u << 6);
}

int main(void) {
    check_play_bootloader();
    clock_usb_init();
    i2c_init();
    usb_init_hw();

    int active_note = -1;
    int pending_note = -1;
    uint32_t pending_since = 0;

    while (1) {
        wdt_clear();
        usb_poll();

        uint16_t mask = 0;
        if (read_touch_mask(&mask)) {
            int play = ((JL_PORTB->IN & PLAY_BIT) == 0);
            int note = play ? lookup_note(mask) : -1;
            uint32_t now = maskrom_get_jiffies();

            if (!play) {
                if (active_note >= 0) {
                    send_usb_midi(0x08, 0x80, (uint8_t)active_note, 0);
                    active_note = -1;
                }
                pending_note = -1;
            } else if (note >= 0) {
                if (note != pending_note) {
                    pending_note = note;
                    pending_since = now;
                } else if (note != active_note && (now - pending_since) >= 3) {
                    /* Legato: new note-on before old note-off */
                    int prev = active_note;
                    send_usb_midi(0x09, 0x90, (uint8_t)note, 100);
                    if (prev >= 0) send_usb_midi(0x08, 0x80, (uint8_t)prev, 0);
                    active_note = note;
                }
            }
        }
        delay(1000);
    }
    return 0;
}
