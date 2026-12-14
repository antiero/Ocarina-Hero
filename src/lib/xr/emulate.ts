/**
 * Meta's Immersive Web Emulation Runtime (IWER), set up as a Quest 3 with a
 * synthetic passthrough room. Loaded only for `/xr?emulate`, so desktop
 * browsers can enter the AR scene without a headset.
 */
export async function installQuest3Emulator(room = 'music_studio') {
	const [{ XRDevice, metaQuest3 }, { SyntheticEnvironmentModule }] = await Promise.all([
		import('iwer'),
		import('@iwer/sem')
	]);
	const device = new XRDevice(metaQuest3, { stereoEnabled: false });
	device.installRuntime({ forceInstall: true });
	device.installSEM(SyntheticEnvironmentModule);
	try {
		await device.sem?.loadDefaultEnvironment(room);
	} catch (err) {
		console.warn('IWER: could not load the synthetic room', err);
	}
	(globalThis as Record<string, unknown>).__xrDevice = device;
	return {
		device,
		/**
		 * Put back the browser's own navigator.xr and user agent. Leaving /xr
		 * is an in-app navigation, so without this the rest of the site would
		 * still think it is running on a Quest 3.
		 */
		uninstall() {
			device.uninstallRuntime();
			delete (globalThis as Record<string, unknown>).__xrDevice;
		}
	};
}
