import type { Page } from '@playwright/test';

export const HIGH_D = ['left_pinky', 'right_thumb'];
export const LOW_D = [
	'left_index',
	'left_middle',
	'left_ring',
	'left_pinky',
	'right_index',
	'right_middle',
	'right_ring',
	'left_thumb',
	'right_thumb'
];

export async function installOcarinaSim(page: Page): Promise<void> {
	await page.addInitScript(() => {
		if (!localStorage.getItem('oh.settings.v1')) {
			localStorage.setItem('oh.settings.v1', JSON.stringify({ fingering: 'hori', tapToPlay: false }));
		}
		const PAD_BITS: Record<string, number> = {
			small_right: 0,
			right_middle: 1,
			right_ring: 2,
			right_pinky: 3,
			right_thumb: 4,
			right_index: 5,
			small_left: 6,
			left_thumb: 7,
			left_index: 8,
			left_middle: 9,
			left_ring: 10,
			left_pinky: 11
		};

		const hidTarget = new EventTarget();
		const devTarget = new EventTarget();

		const device = Object.assign(devTarget, {
			vendorId: 0x0f0d,
			productId: 0x0303,
			productName: 'HORI Electric Ocarina',
			opened: false,
			collections: [],
			async open() {
				this.opened = true;
			},
			async close() {
				this.opened = false;
			},
			async forget() {},
			async sendReport() {},
			async sendFeatureReport() {},
			async receiveFeatureReport() {
				return new DataView(new ArrayBuffer(0));
			}
		});

		const fakeHid = Object.assign(hidTarget, {
			async getDevices() {
				return [device];
			},
			async requestDevice() {
				return [device];
			}
		});

		Object.defineProperty(navigator, 'hid', {
			value: fakeHid,
			configurable: true
		});

		const sent: number[][] = [];
		const midiOutput = new EventTarget() as EventTarget & {
			id: string;
			name: string;
			type: string;
			state: string;
			connection: string;
			send(data: number[] | Uint8Array): void;
			open(): Promise<void>;
			close(): Promise<void>;
		};
		midiOutput.id = 'iac-1';
		midiOutput.name = 'IAC Bus 1';
		midiOutput.type = 'output';
		midiOutput.state = 'connected';
		midiOutput.connection = 'open';
		midiOutput.send = (data: number[] | Uint8Array) => {
			sent.push(Array.from(data));
		};
		midiOutput.open = async () => {};
		midiOutput.close = async () => {};

		const midiInput = Object.assign(new EventTarget(), {
			id: 'ocarina-midi-in-1',
			name: 'HORI Electric Ocarina MIDI',
			type: 'input',
			state: 'connected',
			connection: 'open',
			open: async () => {},
			close: async () => {}
		});

		const outputs = new Map([[midiOutput.id, midiOutput]]);
		const inputs = new Map([[midiInput.id, midiInput]]);
		const midiAccess = Object.assign(new EventTarget(), {
			inputs,
			outputs,
			sysexEnabled: false
		});

		Object.defineProperty(navigator, 'requestMIDIAccess', {
			value: async () => midiAccess,
			configurable: true
		});

		let ts = 100;
		(window as unknown as Record<string, unknown>).__sim = {
			sent,
			frame(pads: string[], play: boolean) {
				let mask = 0;
				for (const p of pads) {
					const bit = PAD_BITS[p];
					if (bit !== undefined) mask |= 1 << bit;
				}
				const buf = new Uint8Array(63);
				buf[30] = mask & 0xff;
				buf[31] = (mask >> 8) & 0x0f;
				buf[32] = play ? 0x00 : 0x04;
				const ev = new Event('inputreport') as Event & {
					reportId: number;
					data: DataView;
					device: typeof device;
					timeStamp: number;
				};
				Object.defineProperty(ev, 'reportId', { value: 1 });
				Object.defineProperty(ev, 'data', { value: new DataView(buf.buffer) });
				Object.defineProperty(ev, 'device', { value: device });
				Object.defineProperty(ev, 'timeStamp', { value: ts });
				ts += 10;
				device.dispatchEvent(ev);
			},
			disconnect() {
				const ev = new Event('disconnect') as Event & { device: typeof device; timeStamp: number };
				Object.defineProperty(ev, 'device', { value: device });
				Object.defineProperty(ev, 'timeStamp', { value: ts });
				ts += 10;
				fakeHid.dispatchEvent(ev);
			},
			midiIn(data: number[]) {
				const ev = new Event('midimessage') as Event & { data: Uint8Array; timeStamp: number };
				Object.defineProperty(ev, 'data', { value: new Uint8Array(data) });
				Object.defineProperty(ev, 'timeStamp', { value: ts });
				ts += 10;
				midiInput.dispatchEvent(ev);
			}
		};
	});
}
