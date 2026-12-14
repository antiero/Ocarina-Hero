# USB capture trial

Build from sdk-midi using the private toolchain and stock tables described
in the firmware README. The audio target requires RAM and Synth.

```sh
python3 build.py --ram --synth --audio
python3 ../tools/test_usb_capture.py
```

The local Mac runner in tools/mac_audio_trial.py accepts only the reviewed
image hash. Stage the tools and macos/usb_session.py with the same relative
paths as the checkout, sdk-midi/build-ram/audio/probe.bin and the private
isd/uc03loader.bin for the existing RAM helper check. Use the Mac trial
connection procedure and run the staged runner with administrator privileges.
Its success message checks MIDI enumeration only.

Choose Ocarina USB-MIDI as a mono input at 32 kHz. Start at low monitoring
volume. The host opens interface 2 alternate 1 for capture. Closing it returns
to alternate 0. MIDI uses EP1 in both directions. The speaker remains active.
Preset storage is disabled. Disconnect to end the trial.

## Physical test on one NSX-261

Build 96fed930285c, 16,396 bytes, uploaded and read back in RAM.
macOS enumerated AudioControl, AudioStreaming and MIDIStreaming. Core Audio
reported one input at 32 kHz. A 35-second input test received audio and MIDI
notes together and a SysEx query returned the default sound. No host input
overflow was reported. One second peaked at ±32764 against typical peaks
around ±3023. This exceeds the expected default waveform. The test logged
per-second extrema only. Capture a sample trace and compare against the
device-side PCM before drawing conclusions about the cause. DAW recording,
long sessions and other hosts remain unverified.

## Spike investigation

The diagnostic RAM build 3fa12f11c2b9 injected a 500 Hz sine with a
peak of 3,000 into USB only. A spike means a sample outside ±3,200.
Both tests used the original polling schedule. The Mac reported no input
overflow. The device reported no out-of-range outgoing PCM and its queue
loss counter saturated at 127 in the first second of each test.

| Payload | Seconds | Spikes | Peak magnitude |
| --- | ---: | ---: | ---: |
| Variable 62/64/66 bytes | 40 | 155 | 32,248 |
| Fixed 64 bytes | 60 | 168 | 32,763 |

The revised trial services EP3 between touch-controller bytes and sends
32 samples per USB frame with a synchronous endpoint. It interpolates
across each block when queue depth requires a one-sample clock correction.
The diagnostic tone is opt-in via channel 16 CC109 value 1. Value 0,
closing the stream, or a two-minute timeout stops the tone. Leave output
monitoring muted for the test. CC110 counts invalid pre-DMA samples and
CC111 counts queue losses, both saturating at 127.

Run these from sdk-midi with the audio image built. The Python hardware
test requires sounddevice, numpy and python-rtmidi. The live test assumes
the default sound and requires someone to play the instrument.

```sh
cc -fsanitize=address,undefined ../tools/test_usb_queue.c -o build-ram/audio/test_queue
build-ram/audio/test_queue
python3 ../tools/check_audio_spikes.py fixed 90
python3 ../tools/check_audio_spikes.py live 30
```

Build 30abda26a05e ran for 90 seconds with no spikes, a peak of 3,000,
no host overflow and zero invalid samples before DMA. There were 26 jumps
larger than 600 between adjacent samples and 26 reported queue losses.
The following build 5c83251c1e09 increases queue capacity from 128 to
256 samples and primes 96 samples instead of 64, adding 1 ms at startup.

Build 5c83251c1e09 passed the same 90-second 500 Hz test on the NSX-261
with 2,880,000 samples, peak 3,000, no spikes, no jumps above 600,
no host overflow, no firmware queue losses and no invalid outgoing PCM.
The test measures end-to-end behaviour. It does not identify which USB
packet or host conversion generated the original corrupt samples.

## USB output switches and MIDI timing

Build `2931ad8ad6c3` adds independent USB MIDI and USB Audio switches.
Build the Mac app with `bash macos/trial/build.sh --usb` using the SDK
environment described in the firmware README. With the instrument in update
mode, choose the original HORI 0.77 updater and select Try synth. Both
outputs start enabled. The app reads the device when it connects.
Unplugging ends the trial. Neither the settings nor the trial are flashed.

MIDI off releases the last note and suppresses musical notes. The MIDI
ports stay present for editing. Audio off stops the PCM feed and returns
silence if the host keeps recording. Close the recording input to release
the stream. Neither switch mutes the built-in speaker.

The trial replies with status 10 and an output mask in place of save slots.
Bit 0 enables notes and bit 1 enables audio. SysEx command 7 sets one bit
by index and returns the current state. Command 8 with index 0 schedules
a MIDI test note (60–71, or 0 to release) at the next scan. It times out
after ten scans and never triggers the internal speaker.

### Physical benchmark on one NSX-261 and Mac

With monitoring muted, DAW tracks disarmed, pads clear and no other
recording clients, run `python3 tools/benchmark_usb_midi.py` from the
firmware directory. It uses the same Python packages as the spike test.
The script verifies all four switch combinations, held-note release,
editing while muted and silence while an audio stream remains open.
It then sends 500 alternating press and release requests per block,
with seeded 1–11 ms delays, in the order off, recording, idle, idle,
recording, off. Recording captures the USB-only 500 Hz test signal at
32 kHz. The MIDI port remains enabled throughout the timing runs.

| Audio | Events | Median ms | p95 ms | p99 ms | Std. dev. ms | Max ms |
| --- | ---: | ---: | ---: | ---: | ---: | ---: |
| Off, input closed | 1,000 | 9.09 | 14.46 | 15.03 | 2.88 | 17.77 |
| On, input closed | 1,000 | 9.23 | 14.75 | 15.05 | 2.86 | 15.39 |
| On, recording | 1,000 | 9.17 | 14.69 | 15.04 | 2.89 | 15.25 |

Every expected event returned in order. Both recording blocks peaked at
3,000 with zero reported input overflow, DAC starvation, invalid PCM or
queue loss. Raw samples are written to `sdk-midi/build-ram/audio/midi.csv`.
Timing starts immediately before sending the SysEx request and ends at
the Python CoreMIDI callback. It includes host scheduling, both USB
directions, the wait for the next scan, a real sensor read and the normal
MIDI transmit path. Injection bypasses finger recognition and debounce.
These figures do not establish touch-to-sound latency or DAW timing.
