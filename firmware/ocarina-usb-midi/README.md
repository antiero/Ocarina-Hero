# HORI Electric Ocarina of Time (`NSX-261`) — Custom USB-MIDI Firmware

Class-compliant **USB-MIDI 1.0** firmware and native macOS RAM loader/tools for the **HORI Electric Ocarina of Time (`NSX-261`)**, converting the instrument into a plug-and-play USB-MIDI controller (`Ocarina USB-MIDI`, VID `0x0F0D` / PID `0x0303`).

## Features & Play Modes

**Auto** plays Zelda 5. **Free** selects Song Mode. Both use the built-in speaker and send the same notes over USB MIDI. CC 102 and Program Change still select manual fingerings until the switch moves or the device restarts.

### Song Mode

Lift all fingers, including thumbs, and tap one pad. Release it to let the song finish. Tap another pad to replace the song or tap the same one again to restart it. Press PLAY to stop. Holding a pad does not loop the song.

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

## Native macOS build and RAM test

1. **Build the RAM image (`0x101600`):**
   ```bash
   python3 firmware/ocarina-usb-midi/sdk-midi/build.py --ram
   python3 firmware/ocarina-usb-midi/tools/check_r1.py firmware/ocarina-usb-midi/sdk-midi/build-ram/probe.elf
   ```
2. **Enter `UC03 UBOOT1.00` bootloader:**
   Unplug USB, hold `PLAY`, plug USB in, then release `PLAY` (keep fingers off the 12 touch pads while launching so the touch IC calibrates cleanly).
3. **Upload & run directly in RAM (no flash writes):**
   ```bash
   sudo python3 firmware/ocarina-usb-midi/tools/mac_run_probe.py --run
   ```
4. **Control & visualize in Chrome:**
   Open [`firmware/ocarina-usb-midi/tools/ocarina_midi_control.html`](./tools/ocarina_midi_control.html) and click **Connect Ocarina**.

---

## Permanent install (SPI flash)

The earlier MIDI-only switch build was installed successfully. The speaker and Song Mode build was tested in RAM on 12 December 2026. The player confirmed audible playback and the MIDI capture contained complete performances of Song of Storms and Zelda’s Lullaby from individual taps. The Song Mode flash image (SHA-256 prefix `2f8ad1d5`) was installed on the same device. After a normal USB reconnect it enumerated as Ocarina USB-MIDI and sent Serenade of Water with matching note releases. Recorded quarter-note intervals were about 0.83 seconds versus 0.67 seconds expected at 90 bpm. Moving the code to SRAM alone still gave 72.46 bpm. The revised build (`e7d8539a`) shortens the touch bus delay and services the DAC between bytes while SCL is low. After installation and a normal USB restart, Zelda’s Lullaby measured 90.38 bpm from first to last note onset. The player confirmed the speed correction.

To check timing, send CC 105 value 127 on channel 1. Channel 16 returns CC 106 and 107 (low and high seven bits of the cumulative 32-frame block count) and CC 108 (empty buffer observations modulo 128) about every 100 ms. Send CC 105 value 0 to stop. The stream defaults to off.

The flash image enumerates as `Ocarina USB-MIDI` on a normal plug-in (no RAM loader needed) and keeps **hold PLAY while plugging in** as the bootloader/recovery path (`check_play_bootloader()` on `PB2`).

1. **Build** (no `--ram`): `python3 firmware/ocarina-usb-midi/sdk-midi/build.py` → `sdk-midi/build/probe.bin` (a raw image linked at `0x04000100`, same format as the stock `app.bin`). Run `tools/check_r1.py sdk-midi/build/probe.elf`.
2. **Back up first** (read-only): `sudo python3 tools/mac_load_helper.py --load-helper --backup-flash`. Keep the 512 KiB dump private; do not commit it.
3. **Enter the bootloader:** unplug, hold `PLAY`, plug in, release (`UACDemoV1.0`). Attach it to a Windows VM.
4. **Flash with the vendor tool** (Windows, from a local copy, not a network share), with `app.bin` = the built `probe.bin`:
   `isd_download.exe -tonorflash -dev uc03 -boot 0x101600 -div8 -wait 300 -otp usbboot.bin -uboot uboot.boot -app app.bin -res dir_eq -key chipkey.key`
   Success prints `Online flash id: 856013` … `Download completed.` ([`tools/flash-from-share.ps1`](./tools/flash-from-share.ps1) automates the copy and SHA-256 check.)
5. **Unplug and replug without PLAY.** `Ocarina USB-MIDI` should appear.

**Recovery:** hold `PLAY` while plugging in → `UACDemoV1.0`, then restore stock with the vendor 0.77 updater.

Native macOS flash programming is **not** implemented; macOS tools are RAM-load and read-only.
