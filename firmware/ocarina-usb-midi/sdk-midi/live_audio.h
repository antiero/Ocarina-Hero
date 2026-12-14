#pragma once
#if !defined(RAM_PROBE) || defined(PERSISTENT_USB) || defined(SRAM_PLAYBACK)
#error Live audio diagnostics require the write-free USB RAM build
#endif

/* Channel 16. CC112 starts/stops a bounded silent-speaker performance.
 * CC113 chooses scheduling bit 0 and alternating DMA buffers bit 1.
 * These controls and the statistics below exist only in this RAM image. */
static u8 live_mode=3, live_half, live_late, live_underrun, live_invalid;
static u32 live_until, live_frame;
static volatile short live_dma[2][32] __attribute__((aligned(64)));
#define capture_dma live_dma[live_half]

static void live_counters_reset(void) {
    live_frame=0xffffffffu;
    live_late=live_underrun=live_invalid=0;
}

static void live_packet(u32 csr) {
    u32 frame=usb_read_sofframe(0)&2047;
    if (live_frame!=0xffffffffu && ((frame-live_frame)&2047)>1 && live_late<127)
        live_late++;
    live_frame=frame;
    if ((csr & TXCSRP_UnderRun) && live_underrun<127) live_underrun++;
    /* Check the previous DMA buffer before reuse. */
    for (unsigned i=0;i<32;i++) {
        int v=capture_dma[i];
        if ((v>6000 || v< -6000) && live_invalid<127) live_invalid++;
    }
    if (live_mode&2) live_half^=1;
}

static void live_report(unsigned faults,unsigned drops,unsigned dac) {
    u8 pkt[]={11,191,110,faults,11,191,111,drops,11,191,114,live_late,
              11,191,115,live_underrun,11,191,116,live_invalid,11,191,108,dac&127,
              11,191,113,live_mode};
    usb_g_bulk_write(0,1,pkt,sizeof(pkt));
}
