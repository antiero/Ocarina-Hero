# First play and recovery

[Installation overview](install.md) · [Mac test](mac.md) · [Windows installation](windows.md)

## Check playback

After a **temporary test**, leave USB connected. After a **permanent install**, unplug once the installer confirms completion, then reconnect without holding the **PLAY button on the mouthpiece**. Keep the pads clear for a few seconds while the sensor settles.

1. Look for **Ocarina USB-MIDI** in your DAW or MIDI monitor. For Ocarina Hero, open **Settings → MIDI → Input** and select **Ocarina USB-MIDI**. Allow MIDI access in the browser. The normal WebHID picker is for HORI firmware.
2. Set the switch to **Auto**. Tap and release one of the two small pads. You should hear D4 from the instrument and see MIDI note 62 start and stop. If your computer also plays a software instrument, mute that track while checking the speaker.
3. Set the switch to **Free**. Lift your thumbs and all fingers. Tap and release one pad. The song should continue after release. Press PLAY to stop it. [Find a song by pad](../README.md#song-mode).
4. To confirm a permanent install, repeat these checks after a normal reconnect with no loader running. A temporary build disappears when USB power is removed.

## Troubleshooting

| What happened | What to check |
| --- | --- |
| No USB device appears | Try another data cable and a direct USB port. Check the [port photos](install.md#find-the-port). |
| The Mac says access denied or finds zero bootloaders | Let any running operation finish. Keep UACDemo on macOS for backup and RAM tests. Use the documented `sudo` command with the virtual environment’s Python. |
| The device returned to MIDI before the tool started | If no write began, prepare the command first and reconnect holding PLAY. Release it and run the command promptly. |
| Backup reports a helper or flash ID mismatch | Stop. Check the model and original helper. Keep the validation checks intact. |
| Windows reports a missing file such as `ota.bin` | Check the [vendor folder](windows.md#prepare-the-files). If the error occurred before writing, correct the missing input before retrying. |
| The writer reports an error or never confirms completion | If still running, leave the cable connected. Once it exits, retain the log. If sector writing started, treat the device state as unknown. Avoid repeated blind writes. |
| The Mac sees only UACDemo after a successful write | Release PLAY and reconnect normally. Check whether the VM still owns the USB device. |
| MIDI appears but songs do not start | Select Free with all pads open, then tap just one pad. A connected app may have overridden the mode. Move the switch to Auto and back to Free. |
| The original gamepad appears after reconnecting | This is expected after a RAM test. For a permanent install, check the Windows completion log. |

## Return to HORI firmware

If you installed Song Mode using the Mac app on a supported 0.77 device, follow [Restore HORI 0.77](../macos/README.md#experimental-permanent-installation-and-restore). For an earlier Windows installation or an unsupported layout, use the official Windows procedure below.

**After a RAM test**, unplug and reconnect normally. This restores whatever was installed before the test.

**After a permanent installation**, the project has no one-click undo or raw backup restore command. If the device still enters update mode, HORI’s Windows updater is the recovery option to try. HORI documents the stock update procedure. Recovery from every custom or interrupted installation has not been verified.

1. On Windows 10 or 11, get the official updater from [HORI’s NSX-261 update page](https://stores.horiusa.com/nsx-261/firmware/). Read the current instructions and confirm the model before continuing.
2. Close the custom tools. Open the official updater, hold PLAY while connecting USB, then release it. Give Windows access to **UACDemoV1.0**.
3. If the updater recognises the instrument, follow HORI’s **DOWNLOAD** procedure. Keep USB connected throughout. For the 0.77 updater, HORI specifies **100%** and **Device Ver 0.77** as the completion checks.
4. Once finished, reconnect normally and check for the original gamepad in Ocarina Hero.

If update mode is unavailable or the official updater rejects the device, stop. Keep your backup and logs private. Contact [HORI support](https://hori.jp/support/nsx-261/) or a qualified repair service. Do not write a raw dump from another device.
