/* Host-side regression for the RAM capture queue. */
#include <assert.h>
#include <stdint.h>
#include <stddef.h>
#define SYNTH_TRIAL
typedef uint8_t u8;
typedef uint32_t u32;
static unsigned busy, packets;
#define usb_read_txcsr(dev,ep) busy
#define usb_g_iso_write(dev,ep,data,size) do { assert((size)==64); packets++; } while (0)
struct usb_device_t { u8 reply[2]; };
struct usb_ctrlrequest { int bRequestType,bRequest,wLength,wValue,wIndex; };
enum { USB_REQ_SET_INTERFACE=11, USB_REQ_GET_INTERFACE=10, USB_REQ_GET_STATUS=0 };
#define usb_get_setup_buffer(dev) ((dev)->reply)
#define usb_enable_ep(...) ((void)0)
#define usb_g_ep_config(...) ((void)0)
#define usb_set_setup_phase(...) ((void)0)
#define usb_set_data_payload(...) ((void)0)
#include "../sdk-midi/usb_capture.h"

int main(void) {
    struct usb_device_t dev={0};
    struct usb_ctrlrequest req={1,11,0,1,2};
    capture_request(&dev,&req);
    assert(packets==1);
    produced=consumed=UINT32_MAX-63;
    for (unsigned block=0;block<10000;block++) {
        int n=32;
        if (block%20==0) n+=block<5000 ? 1 : -1;
        for (int j=0;j<n;j++) capture_push(3000);
        busy=1;
        capture_service();
        assert(packets==block+1);
        busy=0;
        capture_service();
        assert(packets==block+2);
        for (int j=0;j<32;j++) assert(capture_dma[j]==(block>=2 ? 3000 : 0));
    }
    assert(!capture_faults && !capture_drops);
    /* A delayed DAC block can be followed by two consecutive fills. */
    for (int i=0;i<10000;i++) {
        int n=i%100==0 ? 0 : i%100==1 ? 64 : 32;
        for (int j=0;j<n;j++) capture_push(3000);
        capture_service();
    }
    assert(!capture_drops && !capture_faults);
    for (int i=0;i<10;i++) capture_service();
    assert(capture_drops && !capture_last && !primed);
    capture_reset();
    for (int i=0;i<=PCM_SIZE;i++) capture_push(32767);
    capture_service();
    assert(capture_drops==1 && capture_faults==32);
    req.wValue=0;
    capture_request(&dev,&req);
    assert(!capture_alt && !capture_remaining);
}
