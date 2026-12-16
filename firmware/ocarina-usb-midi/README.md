# HORI Electric Ocarina of Time (`NSX-261`) — Custom USB-MIDI Firmware

**Latest: [Ocarina Hero 0.4.5](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) with the 0.4.4 Patch Selector firmware.** The 0.4.5 Mac app and Qt source kit install the same firmware as 0.4.4.

**0.4.4 Patch Selector preview.** Use the thumb pads to cycle through the six factory sounds in Zelda Free Play. [Patch Selector controls](guides/synth.md#patch-selector)

**0.4.1 Octave Split preview.** The [Mac release](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.1) starts in Octave Split. In Zelda Free Play, the five left-hand note pads play an octave lower on USB MIDI, the speaker and headphones. Turn off **Octave Split** in **Synth** and choose **Save to Ocarina** to start in mirrored mode.

**0.4.0 USB Synth preview.** The [Mac app and Windows Qt source kit](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.0) support experimental USB audio. MIDI starts enabled. Open **USB**, enable **USB Audio**, then choose **Save USB** to keep the setting on the Ocarina. Select **Ocarina USB-MIDI** as a 32 kHz mono recording input. The speaker and headphones remain independent. Install the current firmware to get these defaults. [Settings and limitations](guides/usb-persistence.md)

Play the built-in speaker and send MIDI notes over one USB-C cable. In a DAW, choose **Ocarina USB-MIDI** as the track input. No browser or batteries are needed for this setup.

**[Ocarina Synth](guides/synth.md)** · Live SysEx editing with rotary controls, a preset library, Studio view and an interactive ADSR display in the Ocarina Hero 0.4.5 Mac preview. Qt builds from this repository without the USB profile still install the legacy 0.2.3 firmware.

> **Before you install**
>
> This is an unofficial source build tested on one NSX-261. It replaces HORI’s normal USB gamepad interface with MIDI. The [Mac preview 0.4.5](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) is available. The [Windows Qt app](guides/windows.md) can be built from public downloads. [Check what you need](guides/install.md) before changing the device.

| What you want to do | Guide |
| --- | --- |
| Use Ocarina Hero with the original firmware | [Connect over WebHID](../../README.md#connecting-the-ocarina) |
| Install or restore on Windows | [Windows Qt guide](guides/windows.md) |
| Build the Windows or Linux preview | [Qt desktop guide](desktop/README.md#build-from-source) |
| Try the native Mac preview | [Ocarina Hero for Apple silicon](macos/README.md) |
| Back up and try the new firmware until unplugged | [Mac setup and temporary test](guides/mac.md) |
| Install the USB Synth Preview or restore 0.77 on Apple silicon | [Mac installation and restore](macos/README.md#experimental-permanent-installation-and-restore) |
| Use the older Windows vendor kit | [Legacy vendor instructions](guides/windows-vendor-kit.md) |
| Check the result or return to HORI firmware | [First play and recovery](guides/recovery.md) |

## Features & Play Modes

The **ocarina** symbol selects free play (Zelda 5). The **music note** selects Song Mode. Both use the built-in speaker and send the same notes over USB MIDI. CC 102 and Program Change still select manual fingerings until the switch moves or the device restarts.

### Song Mode

Hold one pad and press PLAY to start its song. Release both and the song will finish on its own. Touching other pads during playback has no effect. Press PLAY again to stop.

The sequence follows the twelve masks at offset 0x2416a in HORI 0.77 and the [manual](https://hori.jp/manual/nsx-261/) on page 6. Pad names follow Ocarina Hero. The notes, rests and 90 bpm tempo come from [the songbook](../../src/lib/engine/hori-book.ts).

| Pad | Song | Pad | Song |
|---|---|---|---|
| Right index | Zelda’s Lullaby | Left index | Minuet of Forest |
| Right middle | Song of Time | Left middle | Bolero of Fire |
| Right ring | Sun’s Song | Left ring | Serenade of Water |
| Right pinky | Song of Storms | Left pinky | Requiem of Spirit |
| Small right | Epona’s Song | Left thumb | Nocturne of Shadow |
| Small left | Saria’s Song | Right thumb | Prelude of Light |

### Manual playing

1. **Zelda 5 + Tap-to-Play:**
   - Tapping any mirrored left/right pad sounds its note (`NoteOff` on release) without needing to press `PLAY`:
     - **Small Left / Right (`L`)** → `D4` (MIDI `62`)
     - **Left / Right Pinky (`R`)** → `F4` (MIDI `65`)
     - **Left / Right Ring (`A`)** → `A4` (MIDI `69`)
     - **Left / Right Index (`Y`)** → `B4` (MIDI `71`)
     - **Left / Right Middle (`X`)** → `D5` (MIDI `74`)
   - **Underside Thumb Pitch Bends:** Left Thumb = `-1` semitone, Right Thumb = `+1` semitone.
2. **Full 12-Hole Chromatic Ocarina Mode:**
   - The 28 HORI chromatic fingerings (`Low A3` = MIDI `57` through `High A5` = MIDI `81`), with three-sample transition settling and atomic legato transitions (`NoteOn` + previous `NoteOff`).
3. **Live Mode & Breath-Trigger Switching (no reflashing required):**
   - **Pictorial Web Companion:** Open [`tools/ocarina_midi_control.html`](./tools/ocarina_midi_control.html) in Chrome or Edge to view live pad/note lighting on the Ocarina diagram and toggle modes in one click.
   - **USB-MIDI Control Messages (Channel 1):**
     - `CC 102`: `0..63` = **Zelda 5**, `64..127` = **Full 12-Hole Ocarina**
     - `CC 103`: `0..63` = **Tap-to-Play (`PLAY` Breath OFF)**, `64..127` = **`PLAY` Breath Trigger ON**
     - `Program Change 0..3`: `0` = Zelda+Tap, `1` = Hori+Tap, `2` = Zelda+Breath, `3` = Hori+Breath
   - **On-Device Hardware Shortcut:** Hold **both underside thumb pads** (with all 10 top pads open, mask `0x090`) and click **`PLAY`** to toggle **`PLAY` Breath Trigger OFF ↔ ON**.

---

## Hardware Architecture & Root-Cause Findings (`AD16N` / `UC03`)

- **MCU:** Zhuhai Jieli `AD16N` (`UC03`, `pi32v2` **r1** core)
  - Generic `pi32v2-clang` emits `umin` instructions absent on `r1`; [`sdk-midi/build.py`](./sdk-midi/build.py) rewrites `@llvm.umin.i32` / `@llvm.umin.i16` in LLVM IR to branch helpers in [`sdk-midi/r1_compat.S`](./sdk-midi/r1_compat.S), verified by [`tools/check_r1.py`](./tools/check_r1.py).
  - `icfg` bit 9 (`0x200` / `512`) is the global interrupt-enable bit (`cli`/`sti`); keeping `cli` set in [`sdk-midi/startup.S`](./sdk-midi/startup.S) prevents the bootloader's IRQ 19 handler (`0x03ff84d8`) from stealing USB SIE interrupts during polled `usb_isr(0)`.
  - Vendor `usb_setup.o` sets `usb_device->bDeviceStates = 4` upon `SET_CONFIGURATION` (distinct from `ch9.h`'s `USB_STATE_CONFIGURED = 7`).
- **Capacitive Touch Sensor Rail & I2C (`0x65`, reg `0x81`):**
  - **`PA3` (Active-Low High-Drive Power Switch):** Must be driven **LOW (`0`)** with high drive strength (`JL_PORTA->HD0 |= BIT(3)`) and **`PA6` driven HIGH** (+ ~100 ms power-on settle) to power the touch IC and its I2C pull-up rail; otherwise `PB7`/`PB8` are clamped to `0V`.
  - **`PB7` (`SCL`) & `PB8` (`SDA`):** Requires **I2C Repeated Start** between writing register `0x81` (`0xCA 0x81`) and reading (`0xCB`), plus **clock-stretching** wait on `PB7` in `scl_h()`.
  - **12-Pad Bitmask (`((b0 & 0x0F) << 8) | b1`):**
    `0=rs`, `1=rm`, `2=rr`, `3=rp`, `4=rt`, `5=ri`, `6=ls`, `7=lt`, `8=li`, `9=lm`, `10=lr`, `11=lp`.
- **Buttons & Bootloader:**
  - `PA0` = mode switch (Free low, Auto high). Digital input with both pulls disabled. Changes settle over three consecutive polls. On 12 December 2026, a RAM probe confirmed four consecutive PA0 transitions on an NSX-261. The player verified both fingering modes in RAM and confirmed operation after permanent installation. The device enumerated as Ocarina USB-MIDI and sent notes after a normal USB reconnect.
  - `PB2` = `PLAY` (active-low). Holding `PLAY` on USB plug-in enters `UC03 UBOOT1.00` (`0x4c4a:0x3435`, `UACDemoV1.0`).

---

## Toolchain setup

Builds need these (not in git; the vendor SDK objects are proprietary). Put them in `firmware/ocarina-usb-midi/toolchain/` (symlink is fine) or point `OCARINA_SCRATCH` at the folder:

- `pi32v2-llvm/bin/` — community `pi32v2` clang/lld/objcopy
- `fw-AD16N/sdk/` — Jieli AD16N SDK headers/Makefile
- `ocarina_sdk_midi/*.o` — vendor USB/GPIO/OTP objects (`usb`, `usb_phy`, `usb_setup`, `gpio_hw`, `gpio`, `efuse_otp`, `otp`, `icache`)
- `pi32v2-isa/` — ISA table used by `tools/check_r1.py`

The music build also needs Node.js 24 and the private unpacked 0.77 application at `$OCARINA_SCRATCH/fw077_out_400/files/app.bin` or `$OCARINA_STOCK_APP`. The generator verifies its hash and reads the DAC filter coefficients and pad order locally. Keep generated files private. After a RAM build, run the sequence tests from this directory with `cc -Isdk-midi -Isdk-midi/build-ram tools/test_song_player.c -o sdk-midi/build-ram/test_player && sdk-midi/build-ram/test_player`.

## Layout

- `sdk-midi/` — firmware source and `build.py` (flash image; `--ram` for a RAM test image; `--trace-usb`/`--returning` bring-up modes)
- `tools/` — `mac_run_probe.py` (RAM loader), `mac_load_helper.py` (read-only flash identify/backup), `check_r1.py`, `jl_flash_inspect.py` (offline flash-dump checker), `flash-from-share.ps1`, `ocarina_midi_control.html`, `midi_pad_mapper.html`
- `tools/debug/` — bring-up/diagnostic scripts from the enumeration investigation

## Hardware test history

On 13 December 2026, the player tested both switch positions and PLAY in RAM on one NSX-261. The Mac installer verified the new firmware on flash and the instrument reconnected as Ocarina USB-MIDI. The Windows and Linux builds have not been tested on hardware with this revision.

The earlier MIDI-only switch build was installed successfully. The speaker and Song Mode build was tested in RAM on 12 December 2026. The player confirmed audible playback and the MIDI capture contained complete performances of Song of Storms and Zelda’s Lullaby from individual taps. The Song Mode flash image (SHA-256 prefix `2f8ad1d5`) was installed on the same device. After a normal USB reconnect it enumerated as Ocarina USB-MIDI and sent Serenade of Water with matching note releases. Recorded quarter-note intervals were about 0.83 seconds versus 0.67 seconds expected at 90 bpm. Moving the code to SRAM alone still gave 72.46 bpm. The revised build (`e7d8539a`) shortens the touch bus delay and services the DAC between bytes while SCL is low. After installation and a normal USB restart, Zelda’s Lullaby measured 90.38 bpm from first to last note onset. The player confirmed the speed correction.

To check timing, send CC 105 value 127 on channel 1. Channel 16 returns CC 106 and 107 (low and high seven bits of the cumulative 32-frame block count) and CC 108 (empty buffer observations modulo 128) about every 100 ms. Send CC 105 value 0 to stop. The stream defaults to off.
