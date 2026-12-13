/**
 * Headset browsers name themselves in the user agent: Meta Quest Browser
 * ("OculusBrowser", "Quest", and a "VR" token before "Safari"), Pico's
 * browser, and Wolvic. Phone browsers that can also run immersive AR
 * (Chrome with ARCore) don't, so this keeps the AR entry points off phones,
 * where the in-headset controls can't be tapped.
 */
const HEADSET_UA = /OculusBrowser|\bQuest\b|PicoBrowser|\bPico\b|Wolvic|\bVR Safari\b/i;

export function isHeadsetUserAgent(ua: string): boolean {
	return HEADSET_UA.test(ua);
}

/** True when this is an XR headset whose browser can start immersive AR. */
export async function headsetARSupported(nav: Navigator = globalThis.navigator): Promise<boolean> {
	if (!nav?.xr || !isHeadsetUserAgent(nav.userAgent ?? '')) return false;
	try {
		return await nav.xr.isSessionSupported('immersive-ar');
	} catch {
		return false;
	}
}
