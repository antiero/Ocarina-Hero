/* Fixed 256-byte mailbox. No flash writes, allocation or extra IRQ reads. */
#include "usb/device/usb_stack.h"
#include "usb/usb_config.h"
#include "cpu.h"
#include "usb_trace.h"
extern void wdt_clear(void);
extern void delay(uint32_t);
extern void ocarina_boot_return(void) __attribute__((noreturn));
#define REG(a) (*(volatile uint32_t *)(a))

void ocarina_trace_begin(void) {
    volatile uint32_t *m=TRACE_WORDS;
    for (uint32_t i=0;i<64;++i) m[i]=0;
    m[0]=0x4f435554; m[1]=1; m[2]=!USB_TRACE_RECOVERY_ONLY; m[3]=1;
#if USB_TRACE_STOP_AFTER
    m[2]=100+USB_TRACE_STOP_AFTER;
#endif
    m[20]=REG(0xfd3d00); m[21]=REG(0xfd2500);
}

void ocarina_trace_interrupt(uint8_t id, uint32_t bus, uint32_t tx, uint32_t rx,
                            uint32_t be, uint32_t te, uint32_t re) {
    volatile uint32_t *m=TRACE_WORDS;
    m[8]|=bus; m[9]|=tx; m[10]|=rx;
    m[11]|=bus&be; m[12]|=tx&te; m[13]|=rx&re;
    if (bus&be&INTRUSB_RESET_BABBLE) ++m[5];
    if (tx&te&1) {
        uint32_t slot=m[6]&7;
        ++m[6];
        m[14]=usb_read_csr0(id); m[15]=usb_read_count0(id);
        volatile uint32_t *event=m+32+slot*4;
        event[0]=m[14]; event[1]=m[15];
        volatile uint32_t *dma=usb_get_ep_buffer(id,0);
        event[2]=dma[0]; event[3]=dma[1];
    }
}
void ocarina_trace_ep0_return(void) { ++TRACE_WORDS[7]; }

void ocarina_trace_finish(void) {
    volatile uint32_t *m=TRACE_WORDS;
    m[22]=REG(0xfd3d00); m[23]=REG(0xfd2500);
    if (!USB_TRACE_RECOVERY_ONLY) {
        m[24]=usb_read_power(0);
        usb_read_intre(0,(uint32_t *)(m+26),(uint32_t *)(m+27),(uint32_t *)(m+28));
    }
    /* Let the host see a disconnect before re-entering the existing image.
       RAM mailbox is outside its statically initialized low RAM sections. */
    REG(0xfd3d00)&=~(1u<<4);
    for (uint32_t i=0;i<1000;++i) { wdt_clear(); delay(20000); }
    m[19]=0xb007b007; m[3]=8;
    __asm__ volatile("ssync" ::: "memory");
    ocarina_boot_return();
}
