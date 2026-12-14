import { describe, expect, it, vi } from 'vitest';
import { headsetARSupported, isHeadsetUserAgent } from './support';

const QUEST_3 =
	'Mozilla/5.0 (X11; Linux x86_64; Quest 3) AppleWebKit/537.36 (KHTML, like Gecko) OculusBrowser/33.0.0.x.x.x Chrome/126.0.6478.122 VR Safari/537.36';
const PICO =
	'Mozilla/5.0 (Linux; Android 10; A8150 Build/QKQ1.200810.001) AppleWebKit/537.36 (KHTML, like Gecko) PicoBrowser/3.3.38 Chrome/105.0.5195.68 VR Safari/537.36';
const PIXEL =
	'Mozilla/5.0 (Linux; Android 14; Pixel 8) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Mobile Safari/537.36';
const MAC =
	'Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 (KHTML, like Gecko) Chrome/126.0.0.0 Safari/537.36';
const IPHONE =
	'Mozilla/5.0 (iPhone; CPU iPhone OS 17_5 like Mac OS X) AppleWebKit/605.1.15 (KHTML, like Gecko) Version/17.5 Mobile/15E148 Safari/604.1';

describe('isHeadsetUserAgent', () => {
	it('recognises headset browsers', () => {
		expect(isHeadsetUserAgent(QUEST_3)).toBe(true);
		expect(isHeadsetUserAgent(PICO)).toBe(true);
	});

	it('rejects phones and desktops', () => {
		expect(isHeadsetUserAgent(PIXEL)).toBe(false);
		expect(isHeadsetUserAgent(MAC)).toBe(false);
		expect(isHeadsetUserAgent(IPHONE)).toBe(false);
	});
});

describe('headsetARSupported', () => {
	const nav = (userAgent: string, ar: boolean | Error, hasXR = true) =>
		({
			userAgent,
			xr: hasXR
				? {
						isSessionSupported: vi.fn(async () => {
							if (ar instanceof Error) throw ar;
							return ar;
						})
					}
				: undefined
		}) as unknown as Navigator;

	it('is true only for a headset that supports immersive AR', async () => {
		expect(await headsetARSupported(nav(QUEST_3, true))).toBe(true);
		expect(await headsetARSupported(nav(QUEST_3, false))).toBe(false);
	});

	it('is false on an AR-capable phone', async () => {
		const phone = nav(PIXEL, true);
		expect(await headsetARSupported(phone)).toBe(false);
		expect(phone.xr!.isSessionSupported).not.toHaveBeenCalled();
	});

	it('is false without WebXR or when the check throws', async () => {
		expect(await headsetARSupported(nav(QUEST_3, true, false))).toBe(false);
		expect(await headsetARSupported(nav(QUEST_3, new Error('blocked')))).toBe(false);
	});
});
