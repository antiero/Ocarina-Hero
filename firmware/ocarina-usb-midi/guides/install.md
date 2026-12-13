# Install custom firmware on the HORI NSX-261

**Want to play in your browser?** [Connect with the original firmware](../../../README.md#connecting-the-ocarina). You can skip installation entirely.

Custom firmware gives you a direct USB MIDI input for a DAW and sound from the ocarina’s own speaker. It works over a USB data cable with the batteries removed. It changes the switch and replaces the normal HORI gamepad interface. Original game integration and battery-only use have not been verified with this build.

| Switch | Custom behaviour |
| --- | --- |
| **Auto** | Tap a pad to play a Zelda 5 note. Use the thumbs to shift pitch. |
| **Free** | Tap one pad to start a song. Press the mouthpiece button (PLAY) to stop. [See all twelve pads](../README.md#song-mode). |

## Can I install it today?

The source is available. There is no public download containing everything needed to install it. The tested setup used one **HORI Electric Ocarina of Time NSX-261**, HORI firmware 0.77 as the reference, an Apple silicon Mac and Windows in UTM.

- **With a local [Mac preview](../macos/README.md)**, use the official 0.77 updater to try Song Mode until unplugged. The experimental Mac writer supports only the verified 0.77 layout and its matching Mac installation. See [Mac installation and restore](../macos/README.md#experimental-permanent-installation-and-restore).
- **For a temporary test from Terminal**, you need the [Mac build inputs](mac.md#what-you-need) or a matching RAM build and manifest from a trusted builder. Turning off USB power ends the test.
- **For a Windows install**, you also need the [Windows vendor kit](windows.md#prepare-the-files), the separate flash build and a verified backup. A Windows-only backup workflow has not been tested here.
- **If you only have this repository**, stop here. It omits proprietary SDK objects, the unpacked stock application, device keys and the Windows flashing tools. HORI’s [official updater](https://stores.horiusa.com/nsx-261/firmware/) installs HORI firmware. It cannot install the custom image.

## Find the port

Remove the batteries. The USB-C port sits inside the battery compartment at the pointed end. Use a cable that transfers data. Leave headphones unplugged for the first sound check.

| Port location | Connected |
| --- | --- |
| ![USB-C socket beside the battery springs](../../../docs/hardware/usb-c-port-closeup.webp) | ![USB-C cable plugged into the open battery compartment](../../../docs/hardware/usb-c-cable-connected.webp) |

## Choose the right USB mode

| When connecting USB | What the computer should see |
| --- | --- |
| Hold the **PLAY button on the mouthpiece** while connecting, then release | **UACDemoV1.0** in update mode. The tools identify it as UC03 UBOOT1.00. |
| Connect normally with HORI 0.77 | A USB gamepad for WebHID |
| Connect normally after custom installation | **Ocarina USB-MIDI** |

Keep fingers off the touch pads during startup. If the computer offers to initialise or format a disk, cancel. The update interface is for the loader.

## Installation order

1. [Back up the device and try a temporary build on the Mac](mac.md). Stop here if you want to keep the original firmware.
2. [Install from Windows](windows.md). Flashing replaces the installed application. A failed write can leave the instrument unable to start, even in update mode.
3. [Check both modes after reconnecting](recovery.md). Read the recovery options **before** flashing. A saved backup alone does not guarantee recovery.

Keep vendor files, backups, generated images and keys private. Only use the files for your own matching device.
