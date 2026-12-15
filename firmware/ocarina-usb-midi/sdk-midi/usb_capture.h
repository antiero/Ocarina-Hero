/* UAC1 source. All callbacks and the DAC producer run synchronously
 * in the polled main loop. EP3 follows the SDK microphone assignment. */
#if !defined(SYNTH_TRIAL) || defined(SRAM_PLAYBACK) != defined(PERSISTENT_USB)
#error USB capture requires the RAM synth or the persistent SRAM playback build
#endif
#if defined(PERSISTENT_USB) && defined(RAM_PROBE)
#error RAM trials must never enable persistent USB storage
#endif
static u8 capture_alt;
enum { OUTPUT_MIDI=1, OUTPUT_AUDIO=2 };
static u8 usb_outputs=OUTPUT_MIDI|OUTPUT_AUDIO;
static u32 produced, consumed;
enum { PCM_SIZE=256, PCM_MASK=PCM_SIZE-1 };
static short pcm[PCM_SIZE];
#ifdef LIVE_AUDIO
#include "live_audio.h"
#elif defined(PERSISTENT_USB)
static unsigned capture_half;
static volatile short capture_buffers[2][32] __attribute__((aligned(64)));
#define capture_dma capture_buffers[capture_half]
#else
static volatile short capture_dma[32] __attribute__((aligned(16)));
#endif
static u8 primed, capture_test, capture_faults, capture_drops;
static u32 capture_remaining;
static int capture_last;

static void capture_reset(void) {
#ifdef LIVE_AUDIO
    live_until=0;
    live_counters_reset();
#endif
    primed=0;
    produced=consumed=0;
    capture_last=0;
    capture_test=0;
    capture_remaining=0;
    capture_faults=capture_drops=0;
}

static void capture_push(int sample) {
    if (!capture_alt || !(usb_outputs & OUTPUT_AUDIO)) return;
    pcm[produced++ & PCM_MASK] = (short)sample;
    if (produced - consumed > PCM_SIZE) {
        consumed++;
        if (capture_drops<127) capture_drops++;
    }
}

static void capture_service(void) {
#ifdef LIVE_AUDIO
    if (!capture_alt) return;
    u32 csr=usb_read_txcsr(0,3);
    if (csr & 1) return;
    live_packet(csr);
    if (live_mode&2) usb_set_dma_taddr(0,3,(const void *)capture_dma);
#else
    if (!capture_alt || (usb_read_txcsr(0,3) & 1)) return;
#ifdef PERSISTENT_USB
    capture_half ^= 1;
    usb_set_dma_taddr(0,3,(const void *)capture_dma);
#endif
#endif
    /* The host owns the alternate setting. Supply silence to an open
     * stream while muted, without touching the synth queue. */
    if (!(usb_outputs & OUTPUT_AUDIO)) {
        for (unsigned i=0;i<32;i++) capture_dma[i]=0;
        usb_g_iso_write(0,3,NULL,sizeof(capture_dma));
        return;
    }
    /* Prime three blocks to tolerate DAC block jitter. Correct clock drift by consuming
     * one extra/fewer sample across a block, preserving both ends. */
    u32 ready = produced - consumed;
    u32 take = ready > 128 ? 33 : ready < 80 ? 31 : 32;
    if (!primed && ready < 96) {
        for (unsigned i=0;i<32;i++) capture_dma[i]=0;
    } else if (ready < 31) {
        primed=0;
        if (produced && capture_drops<127) capture_drops++;
        for (unsigned i=0;i<32;i++)
            capture_dma[i]=(capture_last*(31-(int)i))>>5;
        capture_last=0;
    } else {
        primed=1;
        for (unsigned i=0; i<32; ++i) {
            int v=pcm[(consumed+i)&PCM_MASK];
            if (take!=32) {
                int next=pcm[(consumed+i+(take==33 ? 1 : -1))&PCM_MASK];
                v+=((next-v)*(int)i)>>5;
            }
            if (v < -6000 || v > 6000) {
                if (capture_faults<127) capture_faults++;
                v=capture_last;
            }
            capture_dma[i]=v;
            capture_last=v;
        }
        consumed+=take;
    }
    __asm__ volatile ("" ::: "memory");
    usb_g_iso_write(0,3,NULL,sizeof(capture_dma));
}

static u32 capture_request(struct usb_device_t *dev, struct usb_ctrlrequest *req) {
    u8 *reply = usb_get_setup_buffer(dev);
    if (req->bRequestType==1 && req->bRequest==USB_REQ_SET_INTERFACE &&
        !req->wLength && req->wValue <= (req->wIndex==2)) {
        if (req->wIndex==2) {
            capture_alt=req->wValue;
            capture_reset();
            if (capture_alt) {
                usb_enable_ep(0,3);
                usb_g_ep_config(0,0x83,USB_ENDPOINT_XFER_ISOC,0,
                                (u8 *)capture_dma,sizeof(capture_dma));
                capture_service();
            }
        }
        usb_set_setup_phase(dev,USB_EP0_STAGE_SETUP);
    } else if (req->bRequestType==0x81 && req->bRequest==USB_REQ_GET_INTERFACE &&
               req->wLength==1) {
        reply[0]=req->wIndex==2 ? capture_alt : 0;
        usb_set_data_payload(dev,req,reply,1);
    } else if (req->bRequestType==0x81 && req->bRequest==USB_REQ_GET_STATUS &&
               req->wLength==2) {
        reply[0]=reply[1]=0;
        usb_set_data_payload(dev,req,reply,2);
    } else usb_set_setup_phase(dev,USB_EP0_SET_STALL);
    return 0;
}
