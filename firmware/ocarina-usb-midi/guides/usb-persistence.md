# USB Synth Preview

**USB audio is experimental and off by default.** Sustained tones can exhibit pitch flutter. The RAM trial cannot save settings. [Audio quality issue](https://github.com/antiero/Ocarina-Hero/issues/14)

Open **USB** in the Mac synth header. On a fresh install or with an unmarked legacy preset, MIDI starts on and USB audio starts off. Explicit USB settings saved by this release survive reconnects. Toggle either output to audition it.
**Save USB** commits both switches together, keeping the previous startup
sound. **Save to Ocarina** commits the sound and keeps the previous USB
settings. Resetting the live sound leaves the switches alone.

The USB interfaces remain enumerated. MIDI off sends a final note-off and
keeps editor SysEx available. Audio off sends silence to an open recording
stream. The built-in speaker remains independent. Save between takes as
the flash operation runs synchronously and can interrupt streaming.

## Storage

The existing sector at 0x36000 has 16 append-only pages shared by sound
and USB. A new device has 16 commits. Existing records count against that
limit. Device saves never erase or recycle pages. Toggling, startup and
saving an unchanged value consume no pages. The USB save tooltip shows
the remaining count. When full, live controls continue to work.

OHs2 byte 5 is the disabled-output mask and byte 6 marks an explicit mask in the new format. Both are protected by the record CRC.
Bit 0 disables notes and bit 1 disables audio. Earlier records with both bytes zero use the MIDI-only default. The device checks all 16 pages at startup. Only a completely blank
sector or a valid contiguous record chain is eligible for a save.
A damaged record locks writes and retains the last valid startup values.
An older firmware may reject records containing disabled outputs.

The v3 SysEx command 7 edits a live switch. Command 9 takes the expected
enabled-output mask and remaining page count. Stale saves only return
state. Status is 32 + 8 × live mask + sound storage state, plus 32 for
unsaved USB changes. Byte 19 carries the available page count, 0–16.
RAM trial status 10 still uses byte 19 for the live mask and rejects saves.

## Offline build and checks

Use the local toolchain and original 0.77 updater from the firmware README.
From the firmware directory with OCARINA_SCRATCH and HORI_UPDATER set,
run the following to build and verify without opening a USB device.

```sh
python3 sdk-midi/build.py --ram --synth --audio
python3 sdk-midi/build.py --synth --persistent-usb
python3 tools/check_r1.py sdk-midi/build/persistent-usb/probe.elf
cc -Isdk-midi -Isdk-midi/build/persistent-usb -fsanitize=address,undefined \
  tools/test_persistent_usb.c -o sdk-midi/build/persistent-usb/test_persistent_usb
sdk-midi/build/persistent-usb/test_persistent_usb
cd macos
swiftc trial/Synth.swift tests/USBSettings.swift -o build/test-usb-settings
build/test-usb-settings
export OCARINA_PERSISTENT_USB=1
xcodebuild -project "Ocarina Hero.xcodeproj" -scheme "Ocarina Hero" \
  -configuration Release -derivedDataPath "$PWD/build/USBPreview" \
  OCARINA_PERSISTENT_USB=1 OCARINA_SCRATCH="$OCARINA_SCRATCH" \
  HORI_UPDATER="$HORI_UPDATER" OCARINA_SIGN_ID=- build
export PACKAGED_HELPER="$PWD/build/USBPreview/Build/Products/Release/Ocarina Hero.app/Contents/Helpers/device"
PYTHONPATH=.:../tools python3 -m unittest discover -s tests
```

The candidate uses separate resources and pinned template hashes. Default
packaging retains the existing Synth 0.3.0 profile. See the hardware results below.

## Physical acceptance · 14 December 2026

**Local preview only. Publication blocked by intermittent USB audio spikes.**
The permanent USB Synth image fc3af3cdd779 was installed on one NSX-261
from Synth 0.3.0 with the signed Mac helper. The new application prefix
was 48e9d4a0b86b. Two backup reads matched. The installer compared two
additional reads and verified each application sector and the whole chip.
The original saved sound remained unchanged.

| Normal startup after USB power loss | Reply status | Output mask | Slots left |
| --- | ---: | ---: | ---: |
| Upgrade from legacy preset | 57 | 3 | 15 |
| After saving MIDI off | 49 | 2 | 14 |
| After saving both outputs on | 57 | 3 | 13 |

Each startup yielded three matching SysEx replies with all 12 original
sound values and one 32 kHz mono Core Audio input. Live notes and audio
arrived together. The first capture reached 32,001 and the second reached
32,507 with the saved sound. No host input overflow was reported before
disconnection. The second capture was interrupted before a waveform was
saved. The peaks are unexpected and their origin is unresolved. Earlier
500 Hz RAM results are insufficient for live acceptance. Keep USB
monitoring muted and repeat with a rolling capture and device-side
counters before distribution.

The local Mac preview is ad hoc signed. The Qt USB profile passed simulated
upgrade, restoration, output control and transport checks on macOS. Its
simulated upgrade using the same private pre-install backup reproduced
the full post-install digest. Windows packaging and Windows hardware
acceptance remain outstanding. No public release was changed.

### RAM investigation follow-up

RAM diagnostic 1fc5e16602ad was uploaded and read back. With the saved
Glass Bell synth values, the standard scheduling mode passed 50 seconds
of live capture with 109 note-ons and the revised mode passed 60 seconds
with 100 note-ons. Both peaked at 2,783 with zero out-of-range samples
and zero reported queue losses, USB underruns or host overflows. The
revised mode services USB more often and alternates aligned DMA buffers.
Both modes also passed 25 seconds of automated synth notes.

A read-only 75-second control capture after normal boot of the installed
image reproduced two bursts, with 54 out-of-range samples and peak
32,254. The first burst spans exactly 32 samples. Reinterpreting its
interior bytes at a one-byte offset reduces the peak from 31,996 to
1,549. This narrows the issue to byte alignment in the USB capture path.
The trace alone cannot locate the shift within the device or the host.
The clean standard RAM run prevents attributing the improvement to
either of the two changes alone. The release remains on hold pending
a longer comparison covering the installed startup conditions.

The revised RAM mode subsequently passed a 300-second automated Glass
Bell performance. It captured 9,600,000 samples and 2,930 MIDI note-ons.
Peak magnitude was 2,783. No spikes, queue losses, USB underruns,
timing gaps or host overflows were reported. Together with the earlier
live pad test, this supports the RAM candidate. The longer run used
scripted note changes through the synth and MIDI paths.

The revised permanent candidate e38587179368 was installed after a fresh
two-pass backup. Full-chip readback matched the expected image. After a
USB power cycle with batteries removed, both USB outputs were on, the
saved sound matched, and 13 slots remained. A 180-second capture had
37.2 seconds of active audio, 65 MIDI note-ons, a peak of 2,782, zero
spikes and zero host overflows. The remainder was idle audio. This is
shorter active playback than the five-minute RAM validation. Both
release channels remain on hold.
