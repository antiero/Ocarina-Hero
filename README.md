# Ocarina Hero

**[▶ Play it now at ocarinahero.cc](https://ocarinahero.cc/)**

A browser-based practice guide, songbook and live performance tool for the **HORI Electric Ocarina of Time (NSX-261)**. Plug the ocarina into your computer over USB-C and Ocarina Hero reads it directly with **WebHID**, plays it through built-in Web Audio voices, and sends **Web MIDI** to your DAW or synths.

![Ocarina Hero playing D5 on the 12-hole fingering](docs/screenshots/play.jpg)

**[Ocarina Hero 0.4.5](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5)** · Mac preview and Qt source kit with the 0.4.4 Patch Selector firmware. Edit the [on-device synth](firmware/ocarina-usb-midi/guides/synth.md) live with rotary controls, a preset library and thumb-pad modes. Qt builds from this repository without the USB profile still install the legacy 0.2.3 firmware.

> Requires a **Chromium-based desktop browser** (Chrome, Edge, Opera, Brave) with **WebHID + Web MIDI** support.

## Features

- **Play:** a live ocarina that lights up the pads you're covering and names the note, with `Zelda 5` and `12-Hole` fingerings, optional Tap-to-play, and four built-in voices.
- **Songbook:** the 12 songs from HORI's songbook, plus your own songs, which you can record by playing or type in as text.
- **Practice:** step through a song note by note, with the next fingering shown on the ocarina.
- **Stage:** a setlist for live gigs. Each song gets its own MIDI channel and program, and finishing a motif can fire a MIDI trigger.
- **Mixed reality (Meta Quest 3):** plug the ocarina into the headset and see your notes in the room around you. See [Mixed reality on Meta Quest 3](#mixed-reality-on-meta-quest-3).
- **MIDI out:** route notes to Ableton, Logic, GarageBand or hardware synths. It keeps playing when the browser is in the background.
- **Offline-friendly:** fonts, sounds and saved songs all live in your browser. Nothing is sent anywhere.

## Optional custom firmware

**You can play Ocarina Hero with the original HORI firmware.** Keep it if you want the browser to read individual pads over WebHID.

The [custom USB-MIDI firmware](firmware/ocarina-usb-midi/README.md) lets the NSX-261 play through its own speaker on USB power and send notes directly to a DAW. The ocarina icon selects free play (Zelda 5). With the music note selected, hold one pad and press PLAY to start one of twelve songs.

[Windows Qt setup](firmware/ocarina-usb-midi/guides/windows.md) · [Mac preview 0.4.5](https://github.com/antiero/Ocarina-Hero/releases/tag/mac-v0.4.5) · [Linux build](firmware/ocarina-usb-midi/desktop/README.md#linux-build) · [Recovery](firmware/ocarina-usb-midi/guides/recovery.md)

Windows users can build the Qt app from public downloads. The Windows EXE is unsigned and has not been published yet. The Mac and Windows apps were tested on one NSX-261. Linux USB access still needs hardware testing.

## Connecting the Ocarina

The USB-C port is hidden **inside the battery compartment** on the back of the ocarina. Remove the battery cover and you'll find the port at the pointed end, next to the battery springs. Plug a data-capable USB-C cable into it, then click **Connect** in Ocarina Hero. You don't need batteries in it to use Ocarina Hero; USB powers the controls.

| USB-C port in the battery compartment | Cable connected |
| --- | --- |
| ![USB-C port at the pointed end of the open battery compartment](docs/hardware/usb-c-port-closeup.webp) | ![Ocarina from the back with a USB-C cable plugged into the battery compartment](docs/hardware/usb-c-cable-connected.webp) |

## Mixed reality on Meta Quest 3

With the [custom USB-MIDI firmware](firmware/ocarina-usb-midi/README.md), the ocarina works when it's plugged straight into a Quest 3's USB-C port: the headset powers it and reads its notes over Web MIDI. Ocarina Hero's AR mode then shows what you play around you, over passthrough.

- **Free Play:** each note rises from a golden ring as a glowing glyph, the Zelda button letter in its colour or the note name. It settles in an arc by pitch, low notes to the left and high notes to the right and higher, and stays lit while you hold it. A fading ribbon joins each note to the one before, so a melody leaves its shape in the air.
- **Stage:** a floating golden staff shows the current song from your Stage setlist. Notes fill in as you play them, and a wrong note slips off the staff. When you finish the song, the staff flashes, the notes light up again in the song's rhythm, then dissolve into rising light as the title appears.

| Free Play | Stage |
| --- | --- |
| ![Glowing note glyphs arcing over a music room in Free Play](docs/screenshots/ar-free-play.jpg) | ![A floating golden staff replaying a finished song, each note lighting up in turn](docs/screenshots/ar-stage.jpg) |

*Captured in Meta's Quest 3 emulator with a simulated room.*

To use it:

1. On the Quest 3, open **ocarinahero.cc** in the Meta Quest Browser and choose **AR**. The AR button only appears on XR headsets. From **Stage**, the **AR** button opens your setlist in AR.
2. Plug the ocarina into the headset's USB-C port and tap **Enable MIDI**.
3. Tap **Enter AR**. A panel below the scene switches between Free Play and Stage, changes song, toggles the pad guide, recentres the scene and exits. Point a controller at it and pull the trigger, or pinch with hand tracking.

**Guide** shows a small ocarina beside the scene with each pad labelled X, Y, A, L or R in its colour, since the real pads are unmarked. The pads for the note you're playing light up. Turn it off with the Guide button on the panel or the page.

**Demo** plays a song as simulated MIDI, so you can see the visuals without the ocarina. To try AR without a headset, open [`/xr?emulate`](https://ocarinahero.cc/xr?emulate) in a desktop Chromium browser. It runs Meta's [Immersive Web Emulation Runtime](https://github.com/meta-quest/immersive-web-emulation-runtime) as a Quest 3 in a simulated room.

## Screenshots

| Home | Songbook |
| --- | --- |
| ![Home screen](docs/screenshots/home.jpg) | ![Songbook](docs/screenshots/songbook.jpg) |
| **Practice** | **Stage** |
| ![Practice mode showing the next fingering](docs/screenshots/practice.jpg) | ![Stage mode with a setlist](docs/screenshots/stage.jpg) |
| **Settings** | |
| ![Settings for MIDI, sound and feel](docs/screenshots/settings.jpg) | |

### Mac synth

![Mac synth with factory patches, envelope graph and rotary controls](docs/screenshots/synth-mac.jpg)

[Mac setup and compact window](firmware/ocarina-usb-midi/macos/README.md#synth-controls)

---

## The original HORI firmware as a USB HID device

### What is HID?
**HID (Human Interface Device)** is a standard USB device class used by keyboards, mice, and game controllers. Instead of acting as a USB MIDI class device, the HORI NSX-261 enumerates over USB-C as a **PS4-style HID gamepad**:

- **USB Vendor ID:** `0x0f0d` (HORI)
- **USB Product ID:** `0x0303`
- **Firmware:** `0.77` (`bcdDevice 0x0077`)
- **Report rate:** ~100 input reports/second

### What is WebHID?
**WebHID** (`navigator.hid`) is a browser API in Chromium-based desktop browsers that lets a web page request permission to open a USB HID device and listen to its raw `inputreport` packets directly—no native drivers, background daemons, or bridge apps required.

### Input Report Layout (WebHID)
WebHID strips the report ID (`1`) from `event.data`, leaving a **63-byte** `DataView`:

| Signal | Byte(s) | Bits / Mask | Polarity |
| --- | --- | --- | --- |
| Pad bitmask (low 8 bits) | `30` | bits `0–7` | `1` = covered |
| Pad bitmask (high 4 bits) | `31` | low nibble (`0x0f`, bits `8–11`) | `1` = covered |
| `PLAY` button (mouthpiece) | `32` | `0x04` | **Active-low** (`0` = pressed) |

#### 12-Pad Bit Mapping

| Bit | Pad | Bit | Pad |
| --- | --- | --- | --- |
| `0` | `small_right` | `6` | `small_left` |
| `1` | `right_middle` | `7` | `left_thumb` |
| `2` | `right_ring` | `8` | `left_index` |
| `3` | `right_pinky` | `9` | `left_middle` |
| `4` | `right_thumb` | `10` | `left_ring` |
| `5` | `right_index` | `11` | `left_pinky` |

*(Note: in native `hidapi` tools that include the leading report ID byte, those offsets shift by `+1` to bytes `31`, `32`, and `33`.)*

---

## How We Tested the Ocarina

1. **Raw USB HID Inspection (`ocarina2midi/tools/`):**
   - Dumped the HID descriptor (`hid_desc.py`), diffed idle vs. pressed reports (`hid_diff.py`, `hid_peek.py`), recorded report timelines (`hid_record.py`, `hid_timeline.py`), and interactively mapped every pad bit (`map_pads.py` → `pad_map.json`).
2. **Browser Prototype (`docs/reference/prototype-webhid-midi.html`):**
   - Verified live WebHID parsing, all 28 fingerings from HORI's fingering chart, a configurable settle filter (`30 ms` default to suppress transient finger shapes between notes), and Web MIDI output to macOS IAC Driver.
3. **Automated Unit & End-to-End Suites:**
   - **Vitest (`npm test`):** 17 test files (125 tests) verifying the fingering tables, `Performer` state machine (legato, settle filter, momentary `−`/`+` pitch bends, and note-off guarantees on disconnect/channel/mode changes), `MotifWatcher`, `StageFollower`, `PracticeRun`, song/settings storage, and the AR mode's MIDI simulator, note colours and headset detection.
   - **Playwright (`npm run e2e`):** 7 browser specs using a simulated WebHID + Web MIDI ocarina (`tests/e2e/sim-ocarina.ts`), including tests that verify MIDI continues flowing when `document.visibilityState === 'hidden'` and `requestAnimationFrame` is paused.

---

## FAQ

### If I connect the HORI Ocarina via USB, can I still make sound with it?
With HORI 0.77, you can use USB to play through the browser or a MIDI instrument. The [custom firmware](firmware/ocarina-usb-midi/guides/install.md) also plays through the built-in speaker on USB power alone.

### Which browsers are supported?
Desktop **Chrome, Edge, Opera, and Brave** (Chromium-based browsers that support WebHID and Web MIDI). Safari and Firefox do not support WebHID, though you can still browse the Songbook there.

### Does it keep playing if my DAW covers the browser window?
Yes. Note detection is driven directly by incoming HID `inputreport` events and their timestamps—not `requestAnimationFrame`—so Web Audio and Web MIDI continue running even when the browser window is hidden or in the background.

### What is the difference between `Zelda 5` and `12-Hole` modes?
- **`Zelda 5`** maps the 5 classic *Ocarina of Time* notes (`D4, F4, A4, B4, D5`) to mirrored `L, R, A, Y, X` pads across both hands, with `−` / `+` thumb pads for momentary ±1 semitone pitch bends.
- **`12-Hole`** uses HORI's full 28-fingering chart (`A3`–`A5`).
- Enabling **Tap** lets any covered note pad sound immediately without holding the mouthpiece `PLAY` button.

### My ocarina doesn't show up in Chrome's device picker—what should I check?
- With custom firmware, choose **Settings → MIDI → Input → Ocarina USB-MIDI** instead of the HID picker.
- Check the cable is in the USB-C port inside the battery compartment (see [Connecting the Ocarina](#connecting-the-ocarina)).
- Use a **data-capable USB-C cable** (some charging cables are power-only).
- Plug the ocarina in normally without holding `PLAY`.
- Close any other app or script (`hidapi` / Python tools) that may have claimed the HID interface.
- On Linux, you may need a `udev` rule granting user access to USB VID/PID `0f0d:0303`.

### Can I use it to control Ableton Live, Logic Pro, GarageBand, or hardware synths?
Yes. Enable MIDI via the top-right dot (or `/settings`) and route it through a virtual MIDI bus (**IAC Driver** on macOS, **loopMIDI** on Windows) into any DAW or synth.

### Does it work on iPhone, iPad, or Android?
Not on phones or tablets: mobile browsers don't support WebHID, so a desktop Chromium browser (macOS, Windows, or Linux) is required. The exception is the Meta Quest 3: with the custom USB-MIDI firmware, the ocarina plugs into the headset and works in the [AR mode](#mixed-reality-on-meta-quest-3).

### Why do low notes in `12-Hole` mode require so many fingers?
Just like a real 12-hole transverse ocarina, lower notes (`C4`, `D4`) cover 9–10 holes while higher notes (`F5`) leave holes open. If you want an easier layout, use **`Zelda 5`** (5 mirrored buttons + `−`/`+` pitch bends) with **`Tap`** enabled.

### Does anything leave my computer or require internet at a gig?
No. All fonts, Web Audio voices/samples, and saved songs (`localStorage`) run 100% locally in your browser with zero external network requests.

---

## Local Setup

```bash
npm install
npm run dev
```

Run checks and tests:

```bash
npm run check
npm test
npm run e2e
```

### macOS MIDI Routing (IAC Driver)

1. Open **Audio MIDI Setup** → **Window** → **Show MIDI Studio**.
2. Double-click **IAC Driver** and check **Device is online**.
3. In Ocarina Hero, click the top-right MIDI dot (or pick the output in `/settings`).

## GitHub Pages Deployment

The repo includes [`.github/workflows/deploy.yml`](.github/workflows/deploy.yml), configured with `fallback: '404.html'` for static SvelteKit hosting on GitHub Pages. The site is served from the custom domain [ocarinahero.cc](https://ocarinahero.cc/), so it builds at the root path. To host a fork under `username.github.io/<repo>/` instead, build with `BASE_PATH="/<repo>"`.

In your GitHub repository: **Settings → Pages → Source: GitHub Actions**.

---

## Disclaimer

Ocarina Hero is an unofficial fan project. It is not affiliated with, endorsed by, or sponsored by Nintendo or HORI. *The Legend of Zelda* and *Ocarina of Time* are trademarks of Nintendo. The Electric Ocarina of Time is a product of HORI. Find out more about what inspired this project:

- [The Legend of Zelda: Ocarina of Time](https://www.nintendo.com/en-gb/Games/Nintendo-Switch-2-games/The-Legend-of-Zelda-Ocarina-of-Time-3115664.html) (Nintendo)
- [Electric Ocarina of Time, NSX-261](https://horieurope.com/products/nsx-261) (HORI Europe). HORI's fingering chart and songbook are available from HORI.

## Licence

The code is released under the [MIT Licence](LICENSE). The ocarina sample in `static/samples/` belongs to its original author and is not covered by this licence; see [`static/samples/CREDITS.md`](static/samples/CREDITS.md).
