# Custom USB-MIDI Firmware (Experimental)

Experimental bare-metal USB-MIDI firmware for the **HORI Electric Ocarina of Time (NSX-261)**.

> **Warning:** Do not flash this without a hardware `0x16EF` (`USB_KEY`) recovery method ready (Jieli USB Upgrade Tool or Raspberry Pi Pico running `pico_0x16ef.py`). Stock `uboot.boot` does **not** check the `PLAY` button—only `app.bin` does.

## Hardware Findings (from `0.77` & `UC03` Bootloader)

- **MCU:** Zhuhai Jieli `AD16N` (`UC03`, `pi32v2` 32-bit core)
- **Internal Flash:** 512 KiB SPI NOR (`856013`), `chipkey = 0x1E81`
- **Bootloader USB ID:** `0x4c4a:0x3435` (`Jieli Technology UACDemoV1.0`, `UC03 UBOOT1.00`)
- **Capacitive Touch IC:** I2C address `0x65` (register `0x81`, 2 bytes = 12-pad bitmask)
  - `PB7` = I2C SCL
  - `PB8` = I2C SDA
- **Buttons:**
  - `PB2` = `PLAY` (active-low)
  - `PA0`, `PA5` = auxiliary switches

## Building

Requires `pi32v2-llvm` (`pi32v2-clang`, `pi32v2-ld.lld`, `pi32v2-objcopy`):

```bash
pi32v2-clang -target pi32v2 -mcpu=generic -c startup.S -o startup.o
pi32v2-clang -target pi32v2 -mcpu=generic -Oz -ffreestanding -fno-builtin -c main.c -o main.o
pi32v2-ld.lld -T linker.ld startup.o main.o -o ocarina_midi.elf
pi32v2-objcopy -O binary ocarina_midi.elf ocarina_midi.bin
```

## Recovery (`pico_0x16ef.py`)

If `app.bin` fails to boot or enter `PLAY` recovery, run `pico_0x16ef.py` on a Raspberry Pi Pico (`GP2 -> D+`, `GP3 -> D-`, shared `GND`) for 2 seconds while powering the Ocarina via USB `5V`/`GND`, then move `D+`/`D-` to the host USB port without cutting `5V`/`GND` to enter `UACDemoV1.0` and restore stock `0.77` using HORI's `NSX-261 update_V077.exe`.
