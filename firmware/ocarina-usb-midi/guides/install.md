# Install custom firmware on the HORI NSX-261

**Want to play in your browser?** [Connect with the original firmware](../../../README.md#connecting-the-ocarina). You can skip installation entirely.

Custom firmware gives you a direct USB MIDI input for a DAW and sound from the ocarina’s own speaker. It works over a USB data cable with the batteries removed. It changes the switch and replaces the normal HORI gamepad interface. Original game integration and battery-only use have not been verified with this build.

| Switch | Custom behaviour |
| --- | --- |
| **Auto** | Tap a pad to play a Zelda 5 note. Use the thumbs to shift pitch. |
| **Free** | Tap one pad to start a song. Press the mouthpiece button (PLAY) to stop. [See all twelve pads](../README.md#song-mode). |

## Can I install it today?

The custom firmware has been tested on one **HORI Electric Ocarina of Time NSX-261** with HORI 0.77 as the starting point.

- **Apple silicon, macOS 14 or later** — [Download Ocarina MIDI](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.2.1) and follow the [Mac guide](../macos/README.md). The app reads [HORI’s 0.77 updater](https://stores.horiusa.com/nsx-261/firmware/) locally. You can back up, try Song Mode until unplugged, install permanently or restore a compatible Mac installation.
- **Windows** — [Check the Windows prerequisites](windows.md) first. The vendor writer, device-specific files and key are separate. The tested workflow used a Mac for backup and temporary testing, then Windows in UTM for the write.
- **Building from source** — See the [Mac build inputs](mac.md#what-you-need). The repository alone does not contain the SDK objects or stock application.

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

1. [Back up and try Song Mode](../macos/README.md#try-it). Stop here if you want to keep the original firmware.
2. Choose [Mac installation](../macos/README.md#experimental-permanent-installation-and-restore) or [Windows installation](windows.md). Flashing replaces the installed application. A failed write can leave the instrument unable to start, even in update mode.
3. [Check both modes after reconnecting](recovery.md). Read the recovery options **before** flashing. A saved backup alone does not guarantee recovery.

Keep vendor files, backups, generated images and keys private. Only use the files for your own matching device.
