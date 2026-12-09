export type OcarinaFrame = { mask: number; play: boolean; t: number };

const VENDOR_ID = 0x0f0d;
const PRODUCT_ID = 0x0303;
const REPORT_ID = 1;
const PAD_LO = 30;
const PAD_HI = 31;
const PLAY_BYTE = 32;
const PLAY_MASK = 0x04;

export function parseReport(reportId: number, data: DataView, t: number): OcarinaFrame | null {
  if (reportId !== REPORT_ID || data.byteLength <= PLAY_BYTE) return null;
  const mask = data.getUint8(PAD_LO) | ((data.getUint8(PAD_HI) & 0x0f) << 8);
  const play = (data.getUint8(PLAY_BYTE) & PLAY_MASK) === 0;
  return { mask, play, t };
}

export type HidStatus = 'unsupported' | 'disconnected' | 'connected';

export interface OcarinaSource {
  status: HidStatus;
  onFrame(cb: (f: OcarinaFrame) => void): () => void;
  onStatus(cb: (s: HidStatus) => void): () => void;
  /** Shows the Chrome device picker. */
  connect(): Promise<void>;
  /** Uses navigator.hid.getDevices(); no picker. */
  reconnect(): Promise<boolean>;
}

export function createHidSource(hid: HID | undefined = typeof navigator !== 'undefined' ? navigator.hid : undefined): OcarinaSource {
  const frameCbs = new Set<(f: OcarinaFrame) => void>();
  const statusCbs = new Set<(s: HidStatus) => void>();
  let device: HIDDevice | null = null;

  const emitFrame = (f: OcarinaFrame) => frameCbs.forEach((cb) => cb(f));
  const setStatus = (s: HidStatus) => {
    if (source.status === s) return;
    source.status = s;
    statusCbs.forEach((cb) => cb(s));
  };

  const onReport = (e: HIDInputReportEvent) => {
    const f = parseReport(e.reportId, e.data, e.timeStamp || performance.now());
    if (f) emitFrame(f);
  };

  async function open(dev: HIDDevice) {
    if (!dev.opened) await dev.open();
    if (device && device !== dev) device.removeEventListener('inputreport', onReport);
    device = dev;
    // addEventListener ignores a duplicate (same listener), so reopening is safe.
    dev.addEventListener('inputreport', onReport);
    setStatus('connected');
  }

  const source: OcarinaSource = {
    status: hid ? 'disconnected' : 'unsupported',
    onFrame(cb) {
      frameCbs.add(cb);
      return () => void frameCbs.delete(cb);
    },
    onStatus(cb) {
      statusCbs.add(cb);
      return () => void statusCbs.delete(cb);
    },
    async connect() {
      if (!hid) return;
      const [dev] = await hid.requestDevice({ filters: [{ vendorId: VENDOR_ID, productId: PRODUCT_ID }] });
      if (dev) await open(dev);
    },
    async reconnect() {
      if (!hid) return false;
      const dev = (await hid.getDevices()).find((d) => d.vendorId === VENDOR_ID && d.productId === PRODUCT_ID);
      if (!dev) return false;
      await open(dev);
      return true;
    },
  };

  hid?.addEventListener('disconnect', (e) => {
    if ((e as HIDConnectionEvent).device !== device) return;
    device?.removeEventListener('inputreport', onReport);
    device = null;
    emitFrame({ mask: 0, play: false, t: e.timeStamp || performance.now() });
    setStatus('disconnected');
  });

  // Unplugged and replugged: the device is already permitted, so pick it up without a picker.
  hid?.addEventListener('connect', (e) => {
    const dev = (e as HIDConnectionEvent).device;
    if (dev.vendorId === VENDOR_ID && dev.productId === PRODUCT_ID) open(dev).catch((err) => console.warn('Could not reopen the ocarina after replug', err));
  });

  return source;
}
