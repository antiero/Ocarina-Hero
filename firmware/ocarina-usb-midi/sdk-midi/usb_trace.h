#ifndef OCARINA_USB_TRACE_H
#define OCARINA_USB_TRACE_H
#include <stdint.h>
#ifndef USB_TRACE_STOP_AFTER
#define USB_TRACE_STOP_AFTER 0
#endif
#define TRACE_WORDS ((volatile uint32_t *)0x108800)
void ocarina_trace_begin(void);
void ocarina_trace_finish(void) __attribute__((noreturn));
void ocarina_trace_interrupt(uint8_t id, uint32_t bus, uint32_t tx, uint32_t rx,
                            uint32_t bus_enable, uint32_t tx_enable, uint32_t rx_enable);
void ocarina_trace_ep0_return(void);
#endif
