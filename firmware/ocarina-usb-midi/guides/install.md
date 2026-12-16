# Install custom firmware on the HORI NSX-261

**Want to play in your browser?** [Connect with the original firmware](../../../README.md#connecting-the-ocarina). You can skip installation entirely.

Custom firmware gives you a direct USB MIDI input for a DAW and sound from the ocarina’s own speaker. It works over a USB data cable with the batteries removed. It changes the switch and replaces the normal HORI gamepad interface. Original game integration and battery-only use have not been verified with this build.

| Switch | Custom behaviour |
| --- | --- |
| **Ocarina** | Tap a pad to play a Zelda 5 note. Use the thumbs to shift pitch. |
| **Music note** | Hold one pad and press PLAY to start a song. Press PLAY again to stop. [See all twelve pads](../README.md#song-mode). |

## Can I install it today?

Use the guide for your computer. The hardware tests used one NSX-261 running HORI 0.77.

| Platform | How to start |
| --- | --- |
| Windows 11 | [Build and use Ocarina Hero for Windows](windows.md). The Qt app handles backup, trial, installation and restore without a separate vendor kit. |
| Apple silicon, macOS 14 or later | [Download the 0.4.5 Mac preview](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) and follow the [Mac app guide](../macos/README.md). |
| Linux | [Build the Qt preview](../desktop/README.md#linux-build). Startup was tested on x86-64 and ARM64. Physical USB operations remain untested. |

Both desktop apps read the [official HORI 0.77 updater](https://stores.horiusa.com/nsx-261/firmware/) locally. Select it in the app and keep it for future restores.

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

1. Back up the instrument and try Song Mode temporarily. Unplug to end the trial.
2. Before a permanent change, read the [recovery guide](recovery.md#return-to-hori-firmware). A failed write can prevent startup. A backup alone does not guarantee recovery.
3. Follow the [Windows Qt](windows.md#install-permanently) or [Mac](../macos/README.md#experimental-permanent-installation-and-restore) instructions and [check both modes after reconnecting](recovery.md#check-playback).

Keep backups and generated firmware images private.

## Updating to the latest firmware on Mac

Use the [Mac app](../macos/README.md) to back up and upgrade directly to the 0.4.4 Patch Selector firmware from HORI 0.77, Song Mode 0.2.3, Synth 0.3.0 or an earlier USB Synth preview. The 0.4.5 Qt source kit installs the same firmware. A Qt build without the USB profile still targets 0.2.3. See the [synth guide](synth.md) for preset storage limits.

## Updating from 0.2.1

Use the [0.2.3 release](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.2.3) to back up the installed firmware. If the app offers **Restore HORI 0.77**, restore it first and wait for verification. Reconnect in update mode and make a fresh backup of 0.77 before installing 0.2.3. Keep both backups private. For older vendor-kit installations, follow the [recovery guide](recovery.md).
