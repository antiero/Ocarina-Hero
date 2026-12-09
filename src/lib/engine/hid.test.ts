import { describe, it, expect, vi } from 'vitest';
import { parseReport, createHidSource, type OcarinaFrame, type HidStatus } from './hid';

function report(b30: number, b31: number, b32: number, len = 33): DataView {
  const buf = new Uint8Array(len);
  if (len > 30) buf[30] = b30;
  if (len > 31) buf[31] = b31;
  if (len > 32) buf[32] = b32;
  return new DataView(buf.buffer);
}

describe('parseReport', () => {
  it('reads the pad mask and active-low PLAY', () => {
    expect(parseReport(1, report(0b1010_0000, 0x0f, 0x00), 5)).toEqual({ mask: 0x0fa0, play: true, t: 5 });
  });
  it('treats PLAY bit set as not playing', () => {
    expect(parseReport(1, report(0, 0, 0x04), 1)?.play).toBe(false);
  });
  it('ignores other report IDs and short data', () => {
    expect(parseReport(2, report(0, 0, 0), 1)).toBeNull();
    expect(parseReport(1, report(0, 0, 0, 32), 1)).toBeNull();
  });
});

class FakeDevice extends EventTarget {
  vendorId = 0x0f0d;
  productId = 0x0303;
  opened = false;
  openCalls = 0;
  async open() {
    this.opened = true;
    this.openCalls++;
  }
  emit(data: DataView, timeStamp = 123) {
    const e = new Event('inputreport');
    Object.defineProperties(e, {
      reportId: { value: 1 },
      data: { value: data },
      timeStamp: { value: timeStamp },
    });
    this.dispatchEvent(e);
  }
}

class FakeHid extends EventTarget {
  device = new FakeDevice();
  filters: unknown;
  paired = false;
  async requestDevice(opts: { filters: unknown }) {
    this.filters = opts.filters;
    return [this.device];
  }
  async getDevices() {
    return this.paired ? [this.device] : [];
  }
  replug() {
    const e = new Event('connect');
    Object.defineProperty(e, 'device', { value: this.device });
    this.dispatchEvent(e);
  }
  unplug() {
    const e = new Event('disconnect');
    Object.defineProperty(e, 'device', { value: this.device });
    this.dispatchEvent(e);
  }
}

const asHid = (h: FakeHid) => h as unknown as HID;

describe('createHidSource', () => {
  it('is unsupported without WebHID', () => {
    // jsdom has no navigator.hid
    expect(createHidSource().status).toBe('unsupported');
  });

  it('connects with the HORI filter, streams frames, and releases on disconnect', async () => {
    const hid = new FakeHid();
    const src = createHidSource(asHid(hid));
    expect(src.status).toBe('disconnected');
    const frames: OcarinaFrame[] = [];
    const statuses: HidStatus[] = [];
    const order: string[] = [];
    src.onFrame((f) => {
      frames.push(f);
      order.push('frame');
    });
    src.onStatus((s) => {
      statuses.push(s);
      order.push(s);
    });

    await src.connect();
    expect(hid.filters).toEqual([{ vendorId: 0x0f0d, productId: 0x0303 }]);
    expect(hid.device.opened).toBe(true);
    expect(src.status).toBe('connected');

    hid.device.emit(report(0b1010_0000, 0x0f, 0x00), 42);
    expect(frames).toEqual([{ mask: 0x0fa0, play: true, t: 42 }]);

    hid.unplug();
    expect(frames.length).toBe(2);
    expect(frames[1]).toMatchObject({ mask: 0, play: false });
    expect(src.status).toBe('disconnected');
    expect(order).toEqual(['connected', 'frame', 'frame', 'disconnected']);

    hid.device.emit(report(1, 0, 0));
    expect(frames.length).toBe(2);
  });

  it('does not reopen an already open device and does not double-subscribe', async () => {
    const hid = new FakeHid();
    hid.device.opened = true;
    const src = createHidSource(asHid(hid));
    const frames: OcarinaFrame[] = [];
    src.onFrame((f) => frames.push(f));
    await src.connect();
    await src.connect();
    expect(hid.device.openCalls).toBe(0);
    hid.device.emit(report(1, 0, 0));
    expect(frames.length).toBe(1);
  });

  it('reconnects without a picker only when a device is paired', async () => {
    const hid = new FakeHid();
    const src = createHidSource(asHid(hid));
    expect(await src.reconnect()).toBe(false);
    expect(src.status).toBe('disconnected');
    hid.paired = true;
    expect(await src.reconnect()).toBe(true);
    expect(src.status).toBe('connected');
  });

  it('supports unsubscribing', async () => {
    const hid = new FakeHid();
    const src = createHidSource(asHid(hid));
    const frames: OcarinaFrame[] = [];
    const off = src.onFrame((f) => frames.push(f));
    await src.connect();
    off();
    hid.device.emit(report(1, 0, 0));
    expect(frames).toEqual([]);
  });

  it('resumes after unplug then replug (connect event) with one listener', async () => {
    const hid = new FakeHid();
    const src = createHidSource(asHid(hid));
    const frames: OcarinaFrame[] = [];
    src.onFrame((f) => frames.push(f));
    await src.connect();
    hid.unplug();
    expect(src.status).toBe('disconnected');
    frames.length = 0;
    hid.replug();
    await vi.waitFor(() => expect(src.status).toBe('connected'));
    hid.device.emit(report(1, 0, 0), 7);
    expect(frames).toEqual([{ mask: 1, play: true, t: 7 }]);
  });

  it('reconnect() works after an unplug', async () => {
    const hid = new FakeHid();
    hid.paired = true;
    const src = createHidSource(asHid(hid));
    await src.connect();
    hid.unplug();
    const frames: OcarinaFrame[] = [];
    src.onFrame((f) => frames.push(f));
    expect(await src.reconnect()).toBe(true);
    expect(src.status).toBe('connected');
    hid.device.emit(report(1, 0, 0));
    expect(frames.length).toBe(1);
  });

  it('warns and stays disconnected when reopening after replug fails', async () => {
    const hid = new FakeHid();
    const src = createHidSource(asHid(hid));
    await src.connect();
    hid.unplug();
    const err = new Error('busy');
    hid.device.opened = false;
    hid.device.open = async () => {
      throw err;
    };
    const warn = vi.spyOn(console, 'warn').mockImplementation(() => {});
    hid.replug();
    await vi.waitFor(() => expect(warn).toHaveBeenCalledWith(expect.any(String), err));
    expect(src.status).toBe('disconnected');
    warn.mockRestore();
  });
});
